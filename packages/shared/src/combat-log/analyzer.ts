import { parseCombatLogLine } from "./parser";
import type {
  AbilitySummary,
  CombatLogAnalysisResult,
  CombatantSummary,
  DeathRecap,
  DeathRecapEvent,
  EncounterSummary,
  EncounterTimelineBucket,
  ParsedCombatLogEvent,
} from "./types";

const COMBAT_GAP_MS = 15_000;
const DEATH_RECAP_WINDOW_MS = 10_000;
const DEATH_RECAP_MAX_EVENTS = 8;
const TIMELINE_BUCKET_MS = 5_000;

const FLAG_TYPE_PLAYER = 0x00000400;
const FLAG_CONTROL_PLAYER = 0x00000100;
const FLAG_AFFILIATION_PARTY_OR_SELF = 0x00000007;

function isPlayerUnit(guid: string, flags: number): boolean {
  if (guid.startsWith("Player-")) {
    return true;
  }
  if (guid.startsWith("Creature-") || guid.startsWith("Vehicle-") || guid.startsWith("Pet-")) {
    return false;
  }
  if ((flags & FLAG_TYPE_PLAYER) !== 0) {
    return true;
  }
  // Safe fallback for logs using 0x511 / 0x512 / 0x514 masks
  return (
    (flags & FLAG_CONTROL_PLAYER) !== 0 &&
    (flags & FLAG_AFFILIATION_PARTY_OR_SELF) !== 0
  );
}

function isEnvironmentOrUnknownGuid(guid: string): boolean {
  return !guid || guid === "0000000000000000" || guid === "nil";
}

interface AbilityAccumulator {
  name: string;
  total: number;
  hits: number;
  crits: number;
}

interface CombatantAccumulator {
  guid: string;
  name: string;
  isPlayer: boolean;
  damageDone: number;
  healingDone: number;
  damageTaken: number;
  overhealing: number;
  deaths: number;
  abilities: Map<string, AbilityAccumulator>;
}

interface BufferedRecapEntry {
  timestampMs: number;
  event: DeathRecapEvent;
}

interface ActiveEncounter {
  id: string;
  isExplicit: boolean;
  title: string | null;
  startedAt: string;
  startedAtMs: number;
  lastEventAt: string;
  lastEventMs: number;
  combatants: Map<string, CombatantAccumulator>;
  npcDamageTaken: Map<string, { name: string; total: number }>;
  playerEvents: Array<{
    timestampMs: number;
    damage: number;
    healing: number;
  }>;
  recentIncoming: Map<string, BufferedRecapEntry[]>;
  deathRecaps: DeathRecap[];
}

/**
 * Streaming, zero-Node-dependency WoW Classic / Forever Combat Log analyzer.
 * Segments encounters and aggregates combatant metrics, 5s timelines, and
 * bounded 10s/8-event death recaps without retaining raw log lines.
 */
const ROLLOVER_BACKWARD_THRESHOLD_MS = 180 * 86_400_000;
const LINE_EXPLICIT_YEAR_RE = /^\d{1,2}\/\d{1,2}\/\d{2,4}\s/;

export class CombatLogAnalyzer {
  private referenceYear: number;
  private readonly utcOffsetMinutes?: number;
  private lastObservedTimestampMs: number | null = null;
  private trailingLine = "";
  private linesParsed = 0;
  private eventsRecognized = 0;
  private encounterCounter = 0;
  private activeEncounter: ActiveEncounter | null = null;
  private readonly completedEncounters: EncounterSummary[] = [];

  constructor(options?: { referenceYear?: number; utcOffsetMinutes?: number }) {
    this.referenceYear = options?.referenceYear ?? new Date().getFullYear();
    this.utcOffsetMinutes = options?.utcOffsetMinutes;
  }

  getLinesParsed(): number {
    return this.linesParsed;
  }

  getEncounterCount(): number {
    return this.completedEncounters.length + (this.activeEncounter ? 1 : 0);
  }

  feedChunk(text: string): void {
    if (!text) {
      return;
    }

    const combined = this.trailingLine + text;
    let start = 0;

    for (let i = 0; i < combined.length; i += 1) {
      if (combined[i] === "\n") {
        const rawLine = combined.slice(start, i).replace(/\r$/, "");
        start = i + 1;
        this.processLine(rawLine);
      }
    }

    this.trailingLine = combined.slice(start);
  }

  finalize(): CombatLogAnalysisResult {
    if (this.trailingLine.trim().length > 0) {
      const remaining = this.trailingLine.replace(/\r$/, "");
      this.trailingLine = "";
      this.processLine(remaining);
    }

    if (this.activeEncounter) {
      this.closeActiveEncounter(
        "combat",
        this.activeEncounter.lastEventAt,
        this.activeEncounter.lastEventMs,
      );
    }

    return {
      linesParsed: this.linesParsed,
      eventsRecognized: this.eventsRecognized,
      encounters: this.completedEncounters,
    };
  }

  private processLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) {
      return;
    }

    this.linesParsed += 1;
    let parsed = parseCombatLogLine(trimmed, {
      referenceYear: this.referenceYear,
      utcOffsetMinutes: this.utcOffsetMinutes,
    });
    if (!parsed) {
      return;
    }

    // Handle Dec 31 -> Jan 1 year rollover when lines omit explicit year.
    if (
      !LINE_EXPLICIT_YEAR_RE.test(trimmed) &&
      this.lastObservedTimestampMs !== null &&
      parsed.timestampMs < this.lastObservedTimestampMs - ROLLOVER_BACKWARD_THRESHOLD_MS
    ) {
      this.referenceYear += 1;
      parsed =
        parseCombatLogLine(trimmed, {
          referenceYear: this.referenceYear,
          utcOffsetMinutes: this.utcOffsetMinutes,
        }) ?? parsed;
    }

    this.lastObservedTimestampMs = parsed.timestampMs;
    this.eventsRecognized += 1;
    this.handleEvent(parsed);
  }

  private openEncounter(
    isExplicit: boolean,
    title: string | null,
    startedAt: string,
    startedAtMs: number,
  ): ActiveEncounter {
    this.encounterCounter += 1;
    const encounter: ActiveEncounter = {
      id: `enc-${this.encounterCounter}`,
      isExplicit,
      title,
      startedAt,
      startedAtMs,
      lastEventAt: startedAt,
      lastEventMs: startedAtMs,
      combatants: new Map(),
      npcDamageTaken: new Map(),
      playerEvents: [],
      recentIncoming: new Map(),
      deathRecaps: [],
    };
    this.activeEncounter = encounter;
    return encounter;
  }

  private getOrCreateCombatant(
    encounter: ActiveEncounter,
    guid: string,
    name: string,
    flags: number,
  ): CombatantAccumulator {
    let acc = encounter.combatants.get(guid);
    if (!acc) {
      acc = {
        guid,
        name,
        isPlayer: isPlayerUnit(guid, flags),
        damageDone: 0,
        healingDone: 0,
        damageTaken: 0,
        overhealing: 0,
        deaths: 0,
        abilities: new Map(),
      };
      encounter.combatants.set(guid, acc);
    }
    return acc;
  }

  private recordAbility(
    combatant: CombatantAccumulator,
    abilityName: string,
    total: number,
    critical: boolean,
  ): void {
    let ab = combatant.abilities.get(abilityName);
    if (!ab) {
      ab = { name: abilityName, total: 0, hits: 0, crits: 0 };
      combatant.abilities.set(abilityName, ab);
    }
    ab.total += total;
    ab.hits += 1;
    if (critical) {
      ab.crits += 1;
    }
  }

  private recordIncomingRecapEvent(
    encounter: ActiveEncounter,
    destGuid: string,
    entryMs: number,
    recapEvent: DeathRecapEvent,
  ): void {
    let buffer = encounter.recentIncoming.get(destGuid);
    if (!buffer) {
      buffer = [];
      encounter.recentIncoming.set(destGuid, buffer);
    }

    buffer.push({ timestampMs: entryMs, event: recapEvent });

    const cutoffMs = entryMs - DEATH_RECAP_WINDOW_MS;
    while (buffer.length > 0 && buffer[0]!.timestampMs < cutoffMs) {
      buffer.shift();
    }
    while (buffer.length > DEATH_RECAP_MAX_EVENTS) {
      buffer.shift();
    }
  }

  private handleEvent(event: ParsedCombatLogEvent): void {
    if (event.kind === "encounter_start") {
      if (this.activeEncounter) {
        this.closeActiveEncounter(
          "combat",
          this.activeEncounter.lastEventAt,
          this.activeEncounter.lastEventMs,
        );
      }
      this.openEncounter(
        true,
        event.encounterName,
        event.timestampStr,
        event.timestampMs,
      );
      return;
    }

    if (event.kind === "encounter_end") {
      if (!this.activeEncounter) {
        return;
      }
      if (!this.activeEncounter.title) {
        this.activeEncounter.title = event.encounterName;
      }
      this.closeActiveEncounter(
        event.success ? "kill" : "wipe",
        event.timestampStr,
        event.timestampMs,
      );
      return;
    }

    if (
      this.activeEncounter &&
      !this.activeEncounter.isExplicit &&
      event.timestampMs - this.activeEncounter.lastEventMs > COMBAT_GAP_MS
    ) {
      this.closeActiveEncounter(
        "combat",
        this.activeEncounter.lastEventAt,
        this.activeEncounter.lastEventMs,
      );
    }

    const encounter =
      this.activeEncounter ??
      this.openEncounter(false, null, event.timestampStr, event.timestampMs);

    encounter.lastEventAt = event.timestampStr;
    encounter.lastEventMs = Math.max(encounter.lastEventMs, event.timestampMs);

    const elapsedSeconds = Math.max(
      0,
      Number(((event.timestampMs - encounter.startedAtMs) / 1000).toFixed(1)),
    );

    if (event.kind === "damage") {
      const destIsPlayer = isPlayerUnit(event.destGuid, event.destFlags);

      if (!isEnvironmentOrUnknownGuid(event.sourceGuid)) {
        const sourceAcc = this.getOrCreateCombatant(
          encounter,
          event.sourceGuid,
          event.sourceName,
          event.sourceFlags,
        );
        sourceAcc.damageDone += event.amount;
        this.recordAbility(
          sourceAcc,
          event.spellName,
          event.amount,
          event.critical,
        );
        if (sourceAcc.isPlayer) {
          encounter.playerEvents.push({
            timestampMs: event.timestampMs,
            damage: event.amount,
            healing: 0,
          });
        }
      }

      if (!isEnvironmentOrUnknownGuid(event.destGuid)) {
        const destAcc = this.getOrCreateCombatant(
          encounter,
          event.destGuid,
          event.destName,
          event.destFlags,
        );
        destAcc.damageTaken += event.amount;

        if (!destIsPlayer) {
          const prev = encounter.npcDamageTaken.get(event.destGuid);
          encounter.npcDamageTaken.set(event.destGuid, {
            name: event.destName,
            total: (prev?.total ?? 0) + event.amount,
          });
        } else {
          this.recordIncomingRecapEvent(
            encounter,
            event.destGuid,
            event.timestampMs,
            {
              kind: "damage",
              occurredAt: event.timestampStr,
              elapsedSeconds,
              sourceName: isEnvironmentOrUnknownGuid(event.sourceGuid)
                ? "Environment"
                : event.sourceName,
              abilityName: event.spellName,
              amount: event.amount,
              overkill: event.overkill,
              critical: event.critical,
            },
          );
        }
      }
      return;
    }

    if (event.kind === "heal") {
      const destIsPlayer = isPlayerUnit(event.destGuid, event.destFlags);

      if (!isEnvironmentOrUnknownGuid(event.sourceGuid)) {
        const sourceAcc = this.getOrCreateCombatant(
          encounter,
          event.sourceGuid,
          event.sourceName,
          event.sourceFlags,
        );
        sourceAcc.healingDone += event.effectiveHealing;
        sourceAcc.overhealing += event.overhealing;
        this.recordAbility(
          sourceAcc,
          event.spellName,
          event.effectiveHealing,
          event.critical,
        );
        if (sourceAcc.isPlayer) {
          encounter.playerEvents.push({
            timestampMs: event.timestampMs,
            damage: 0,
            healing: event.effectiveHealing,
          });
        }
      }

      if (destIsPlayer && !isEnvironmentOrUnknownGuid(event.destGuid)) {
        this.recordIncomingRecapEvent(
          encounter,
          event.destGuid,
          event.timestampMs,
          {
            kind: "heal",
            occurredAt: event.timestampStr,
            elapsedSeconds,
            sourceName: event.sourceName,
            abilityName: event.spellName,
            amount: event.effectiveHealing,
            overkill: 0,
            critical: event.critical,
          },
        );
      }
      return;
    }

    // UNIT_DIED
    if (!isEnvironmentOrUnknownGuid(event.destGuid)) {
      const destAcc = this.getOrCreateCombatant(
        encounter,
        event.destGuid,
        event.destName,
        event.destFlags,
      );
      destAcc.deaths += 1;

      if (destAcc.isPlayer) {
        const buffer = encounter.recentIncoming.get(event.destGuid) ?? [];
        const cutoffMs = event.timestampMs - DEATH_RECAP_WINDOW_MS;
        const recentEvents = buffer
          .filter((entry) => entry.timestampMs >= cutoffMs)
          .slice(-DEATH_RECAP_MAX_EVENTS)
          .map((entry) => entry.event);

        const killingBlow = [...recentEvents]
          .reverse()
          .find((entry) => entry.kind === "damage");

        encounter.deathRecaps.push({
          victimName: event.destName,
          victimGuid: event.destGuid,
          occurredAt: event.timestampStr,
          elapsedSeconds,
          killerName: killingBlow?.sourceName ?? "Unknown",
          killingAbility: killingBlow?.abilityName ?? "Unknown",
          killingAmount: killingBlow?.amount ?? 0,
          events: recentEvents,
        });

        encounter.recentIncoming.delete(event.destGuid);
      }
    }
  }

  private closeActiveEncounter(
    outcome: "kill" | "wipe" | "combat",
    endedAt: string,
    endedAtMs: number,
  ): void {
    const encounter = this.activeEncounter;
    this.activeEncounter = null;
    if (!encounter) {
      return;
    }

    const safeEndedAtMs = Math.max(encounter.startedAtMs, endedAtMs);
    const durationSeconds = Math.max(
      1,
      Number(((safeEndedAtMs - encounter.startedAtMs) / 1000).toFixed(1)),
    );

    const allCombatants = Array.from(encounter.combatants.values());
    const hasActivity = allCombatants.some(
      (c) =>
        c.damageDone > 0 ||
        c.healingDone > 0 ||
        c.damageTaken > 0 ||
        c.deaths > 0,
    );

    if (!encounter.isExplicit && !hasActivity) {
      return;
    }

    const playerCombatants = allCombatants.filter((c) => c.isPlayer);
    const metricSource =
      playerCombatants.length > 0 ? playerCombatants : allCombatants;

    const totalDamage = metricSource.reduce((sum, c) => sum + c.damageDone, 0);
    const totalHealing = metricSource.reduce(
      (sum, c) => sum + c.healingDone,
      0,
    );

    const combatants: CombatantSummary[] = allCombatants
      .map((c) => {
        const topAbilities: AbilitySummary[] = Array.from(
          c.abilities.values(),
        )
          .sort((a, b) => b.total - a.total || b.hits - a.hits)
          .slice(0, 5);

        return {
          guid: c.guid,
          name: c.name,
          isPlayer: c.isPlayer,
          damageDone: c.damageDone,
          dps: Math.round(c.damageDone / durationSeconds),
          healingDone: c.healingDone,
          hps: Math.round(c.healingDone / durationSeconds),
          damageTaken: c.damageTaken,
          overhealing: c.overhealing,
          deaths: c.deaths,
          topAbilities,
        };
      })
      .sort(
        (a, b) =>
          b.damageDone +
            b.healingDone -
            (a.damageDone + a.healingDone) || b.damageTaken - a.damageTaken,
      );

    let title = encounter.title;
    if (!title) {
      const topNpc = Array.from(encounter.npcDamageTaken.values()).sort(
        (a, b) => b.total - a.total,
      )[0];
      title = topNpc?.name ?? "Combat Skirmish";
    }

    const bucketCount = Math.max(
      1,
      Math.ceil((safeEndedAtMs - encounter.startedAtMs) / TIMELINE_BUCKET_MS),
    );
    const bucketSums = Array.from({ length: bucketCount }, () => ({
      damage: 0,
      healing: 0,
    }));

    for (const ev of encounter.playerEvents) {
      const idx = Math.min(
        bucketCount - 1,
        Math.max(
          0,
          Math.floor((ev.timestampMs - encounter.startedAtMs) / TIMELINE_BUCKET_MS),
        ),
      );
      bucketSums[idx]!.damage += ev.damage;
      bucketSums[idx]!.healing += ev.healing;
    }

    const timeline: EncounterTimelineBucket[] = bucketSums.map(
      (bucket, idx) => ({
        elapsedSeconds: idx * 5,
        dps: Math.round(bucket.damage / 5),
        hps: Math.round(bucket.healing / 5),
      }),
    );

    this.completedEncounters.push({
      id: encounter.id,
      title,
      startedAt: encounter.startedAt,
      startedAtMs: encounter.startedAtMs,
      endedAt,
      endedAtMs: safeEndedAtMs,
      durationSeconds,
      outcome,
      totalDamage,
      totalHealing,
      raidDps: Math.round(totalDamage / durationSeconds),
      raidHps: Math.round(totalHealing / durationSeconds),
      combatants,
      timeline,
      deathRecaps: encounter.deathRecaps,
    });
  }
}

/**
 * Generates a realistic WoW Classic / Forever 5-man boss log featuring a
 * Princess Theradras wipe (with player death recap) followed by a clean kill.
 */
export function generateSampleCombatLog(): string {
  return [
    '12/14 19:40:00.000  ENCOUNTER_START,429,"Princess Theradras",1,5',
    '12/14 19:40:02.150  SPELL_DAMAGE,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,Creature-0-429-1,"Princess Theradras",0x10a48,0x0,20271,"Judgement of Righteousness",0x2,215,-1,2,0,0,0,1,nil,nil,nil',
    '12/14 19:40:03.400  SPELL_DAMAGE,Player-5827-01A02,"Kaelen-Duskwood",0x512,0x0,Creature-0-429-1,"Princess Theradras",0x10a48,0x0,10181,"Frostbolt",0x10,485,-1,16,0,0,0,1,nil,nil,nil',
    '12/14 19:40:05.000  SWING_DAMAGE,Creature-0-429-1,"Princess Theradras",0x10a48,0x0,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,460,-1,1,0,0,0,nil,nil,nil,nil',
    '12/14 19:40:06.200  SPELL_HEAL,Player-5827-01A03,"Lyra-Silvermoon",0x512,0x0,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,10917,"Flash Heal",0x2,540,120,0,nil',
    '12/14 19:40:08.000  SPELL_DAMAGE,Creature-0-429-1,"Princess Theradras",0x10a48,0x0,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,21832,"Boulder",0x1,680,-1,1,0,0,0,nil,nil,nil,nil',
    '12/14 19:40:09.500  SPELL_DAMAGE,Creature-0-429-1,"Princess Theradras",0x10a48,0x0,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,21909,"Dust Field",0x8,790,-1,8,0,0,0,1,nil,nil,nil',
    '12/14 19:40:11.100  SWING_DAMAGE,Creature-0-429-1,"Princess Theradras",0x10a48,0x0,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,910,245,1,0,0,0,1,nil,nil,nil',
    '12/14 19:40:11.350  UNIT_DIED,0000000000000000,nil,0x80000000,0x80000000,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0',
    '12/14 19:40:15.000  ENCOUNTER_END,429,"Princess Theradras",1,5,0',
    '12/14 19:43:00.000  ENCOUNTER_START,429,"Princess Theradras",1,5',
    '12/14 19:43:02.000  SWING_DAMAGE,Player-5827-01A04,"Bram-Ironforge",0x512,0x0,Creature-0-429-2,"Princess Theradras",0x10a48,0x0,310,-1,1,0,0,0,nil,nil,nil,nil',
    '12/14 19:43:03.200  SPELL_DAMAGE,Player-5827-01A02,"Kaelen-Duskwood",0x512,0x0,Creature-0-429-2,"Princess Theradras",0x10a48,0x0,10181,"Frostbolt",0x10,612,-1,16,0,0,0,1,nil,nil,nil',
    '12/14 19:43:05.500  RANGE_DAMAGE,Player-5827-01A05,"Seraphina-Stormwind",0x512,0x0,Creature-0-429-2,"Princess Theradras",0x10a48,0x0,25294,"Aimed Shot",0x1,920,-1,1,0,0,0,1,nil,nil,nil',
    '12/14 19:43:07.000  SPELL_DAMAGE,Creature-0-429-2,"Princess Theradras",0x10a48,0x0,Player-5827-01A04,"Bram-Ironforge",0x512,0x0,21832,"Boulder",0x1,520,-1,1,0,0,0,nil,nil,nil,nil',
    '12/14 19:43:08.100  SPELL_HEAL,Player-5827-01A03,"Lyra-Silvermoon",0x512,0x0,Player-5827-01A04,"Bram-Ironforge",0x512,0x0,10961,"Greater Heal",0x2,1280,240,0,1',
    '12/14 19:43:11.000  SPELL_DAMAGE,Player-5827-01A01,"Aldric-Stormwind",0x511,0x0,Creature-0-429-2,"Princess Theradras",0x10a48,0x0,20928,"Holy Shield",0x2,410,-1,2,0,0,0,nil,nil,nil,nil',
    '12/14 19:43:14.000  SPELL_DAMAGE,Player-5827-01A02,"Kaelen-Duskwood",0x512,0x0,Creature-0-429-2,"Princess Theradras",0x10a48,0x0,10181,"Frostbolt",0x10,640,-1,16,0,0,0,1,nil,nil,nil',
    '12/14 19:43:17.200  SPELL_DAMAGE,Player-5827-01A05,"Seraphina-Stormwind",0x512,0x0,Creature-0-429-2,"Princess Theradras",0x10a48,0x0,14290,"Multi-Shot",0x1,530,-1,1,0,0,0,nil,nil,nil,nil',
    '12/14 19:43:20.000  UNIT_DIED,0000000000000000,nil,0x80000000,0x80000000,Creature-0-429-2,"Princess Theradras",0x10a48,0x0',
    '12/14 19:43:20.500  ENCOUNTER_END,429,"Princess Theradras",1,5,1',
  ].join("\n");
}
