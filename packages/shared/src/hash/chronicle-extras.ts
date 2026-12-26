/**
 * Wave 4D pure, browser-safe helpers for Hearthstone chapters, flight paths,
 * iconic spell/weapon milestones, corpse-run/nemesis rollups, and 1v1 duels.
 */

export interface GenericChronicleEventLike {
  eventType: string;
  occurredAt: string | number | Date;
  level: number;
  zoneName?: string | null;
  mapId?: number | null;
  coordX?: number | null;
  coordY?: number | null;
  note?: string | null;
  payload?: Record<string, unknown> | null;
}

export interface ParsedDuelMessage {
  outcome: "win" | "loss";
  opponentName: string;
  reason: "knockout" | "flee";
}

function stripRealmSuffix(name: string): string {
  const firstPart = name.split("-")[0] ?? name;
  return firstPart.trim();
}

function toIsoString(raw: string | number | Date): string {
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === "number") return new Date(raw > 1e12 ? raw : raw * 1000).toISOString();
  return raw;
}

function toTimeMs(raw: string | number | Date): number {
  if (raw instanceof Date) return raw.getTime();
  if (typeof raw === "number") return raw > 1e12 ? raw : raw * 1000;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Parses English duel system messages (knockout & retreat) safely, ignoring
 * 3rd-party duels that do not involve `playerName`.
 */
export function parseDuelSystemMessage(
  msg: string | null | undefined,
  playerName: string | null | undefined,
): ParsedDuelMessage | null {
  if (!msg || !playerName) return null;
  const trimmedMsg = msg.trim();
  const me = stripRealmSuffix(playerName).toLowerCase();
  if (!trimmedMsg || !me) return null;

  const knockoutMatch = trimmedMsg.match(/^(.+?) has defeated (.+?) in a duel\.?$/i);
  if (knockoutMatch) {
    const winner = stripRealmSuffix(knockoutMatch[1]!);
    const loser = stripRealmSuffix(knockoutMatch[2]!);
    if (!winner || !loser) return null;
    if (winner.toLowerCase() === me) {
      return { outcome: "win", opponentName: loser, reason: "knockout" };
    }
    if (loser.toLowerCase() === me) {
      return { outcome: "loss", opponentName: winner, reason: "knockout" };
    }
    return null;
  }

  const retreatMatch = trimmedMsg.match(/^(.+?) has fled from (.+?) in a duel\.?$/i);
  if (retreatMatch) {
    const fleer = stripRealmSuffix(retreatMatch[1]!);
    const winner = stripRealmSuffix(retreatMatch[2]!);
    if (!fleer || !winner) return null;
    if (winner.toLowerCase() === me) {
      return { outcome: "win", opponentName: fleer, reason: "flee" };
    }
    if (fleer.toLowerCase() === me) {
      return { outcome: "loss", opponentName: winner, reason: "flee" };
    }
    return null;
  }

  return null;
}

/**
 * Computes straight-line corpse-run distance in estimated WoW yards from
 * normalized zone coordinates (`0..100` scale, `25 yd` per map unit).
 */
export function computeCorpseRunYards(
  start: { mapId?: number | null; x?: number | null; y?: number | null },
  end: { mapId?: number | null; x?: number | null; y?: number | null },
): number {
  if (
    typeof start.mapId !== "number" ||
    typeof end.mapId !== "number" ||
    start.mapId !== end.mapId
  ) {
    return 0;
  }
  if (
    typeof start.x !== "number" ||
    typeof start.y !== "number" ||
    typeof end.x !== "number" ||
    typeof end.y !== "number" ||
    !Number.isFinite(start.x) ||
    !Number.isFinite(start.y) ||
    !Number.isFinite(end.x) ||
    !Number.isFinite(end.y)
  ) {
    return 0;
  }
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return Math.round(Math.sqrt(dx * dx + dy * dy) * 25);
}

export interface NemesisKillerEntry {
  name: string;
  kills: number;
  lastZone: string | null;
  lastAt: string;
}

export interface NemesisLedgerRollup {
  totalDeaths: number;
  totalGhostSeconds: number;
  totalCorpseRunYards: number;
  longestGhostSeconds: number;
  topNemesis: NemesisKillerEntry | null;
  killers: NemesisKillerEntry[];
}

export function rollupNemesisLedger(events: readonly GenericChronicleEventLike[]): NemesisLedgerRollup {
  let totalDeaths = 0;
  let totalGhostSeconds = 0;
  let totalCorpseRunYards = 0;
  let longestGhostSeconds = 0;

  const killerMap = new Map<string, { kills: number; lastZone: string | null; lastAtMs: number; lastAtIso: string }>();

  for (const ev of events) {
    const p = ev.payload ?? {};
    if (ev.eventType === "DEATH") {
      totalDeaths += 1;
      const rawKiller = typeof p.killerName === "string" ? p.killerName.trim() : "";
      if (rawKiller && rawKiller.toLowerCase() !== "unknown") {
        const tsMs = toTimeMs(ev.occurredAt);
        const tsIso = toIsoString(ev.occurredAt);
        const existing = killerMap.get(rawKiller);
        if (existing) {
          existing.kills += 1;
          if (tsMs >= existing.lastAtMs) {
            existing.lastAtMs = tsMs;
            existing.lastAtIso = tsIso;
            existing.lastZone = ev.zoneName ?? existing.lastZone;
          }
        } else {
          killerMap.set(rawKiller, {
            kills: 1,
            lastZone: ev.zoneName ?? null,
            lastAtMs: tsMs,
            lastAtIso: tsIso,
          });
        }
      }
    } else if (ev.eventType === "CORPSE_RUN") {
      const ghost = typeof p.ghostSeconds === "number" && Number.isFinite(p.ghostSeconds)
        ? Math.max(0, Math.round(p.ghostSeconds))
        : 0;
      const yards = typeof p.corpseRunYards === "number" && Number.isFinite(p.corpseRunYards)
        ? Math.max(0, Math.round(p.corpseRunYards))
        : 0;
      totalGhostSeconds += ghost;
      totalCorpseRunYards += yards;
      if (ghost > longestGhostSeconds) longestGhostSeconds = ghost;
    }
  }

  const killers: NemesisKillerEntry[] = Array.from(killerMap.entries())
    .map(([name, rec]) => ({
      name,
      kills: rec.kills,
      lastZone: rec.lastZone,
      lastAt: rec.lastAtIso,
    }))
    .sort((a, b) => b.kills - a.kills || a.name.localeCompare(b.name));

  return {
    totalDeaths,
    totalGhostSeconds,
    totalCorpseRunYards,
    longestGhostSeconds,
    topNemesis: killers[0] ?? null,
    killers,
  };
}

export interface DuelRecordLike {
  outcome: "win" | "loss";
  opponentName: string;
  opponentClass?: string | null;
  opponentLevel?: number | null;
  reason?: string | null;
  zoneName?: string | null;
  occurredAt: string | number | Date;
}

export interface DuelClassMatchup {
  classFile: string;
  wins: number;
  losses: number;
  total: number;
  winRatePct: number;
}

export interface DuelStatsRollup {
  wins: number;
  losses: number;
  total: number;
  winRatePct: number;
  currentStreak: number;
  bestWinStreak: number;
  nemesisRival: { name: string; losses: number; wins: number } | null;
  classMatchups: DuelClassMatchup[];
}

export function rollupDuelStats(duels: readonly DuelRecordLike[]): DuelStatsRollup {
  const sorted = [...duels].sort((a, b) => toTimeMs(a.occurredAt) - toTimeMs(b.occurredAt));

  let wins = 0;
  let losses = 0;
  let runningWinStreak = 0;
  let bestWinStreak = 0;
  let currentStreak = 0;

  const byClass = new Map<string, { wins: number; losses: number }>();
  const byOpponent = new Map<string, { wins: number; losses: number }>();

  for (const d of sorted) {
    const isWin = d.outcome === "win";
    if (isWin) {
      wins += 1;
      runningWinStreak += 1;
      if (runningWinStreak > bestWinStreak) bestWinStreak = runningWinStreak;
      currentStreak = currentStreak >= 0 ? currentStreak + 1 : 1;
    } else {
      losses += 1;
      runningWinStreak = 0;
      currentStreak = currentStreak <= 0 ? currentStreak - 1 : -1;
    }

    const oppName = d.opponentName.trim();
    if (oppName) {
      const rec = byOpponent.get(oppName) ?? { wins: 0, losses: 0 };
      if (isWin) rec.wins += 1;
      else rec.losses += 1;
      byOpponent.set(oppName, rec);
    }

    const cls = (d.opponentClass ?? "UNKNOWN").trim().toUpperCase() || "UNKNOWN";
    const cRec = byClass.get(cls) ?? { wins: 0, losses: 0 };
    if (isWin) cRec.wins += 1;
    else cRec.losses += 1;
    byClass.set(cls, cRec);
  }

  const total = wins + losses;
  const winRatePct = total > 0 ? Math.round((wins / total) * 100) : 0;

  let nemesisRival: { name: string; losses: number; wins: number } | null = null;
  for (const [name, rec] of byOpponent.entries()) {
    if (rec.losses === 0) continue;
    if (
      !nemesisRival ||
      rec.losses > nemesisRival.losses ||
      (rec.losses === nemesisRival.losses && name.localeCompare(nemesisRival.name) < 0)
    ) {
      nemesisRival = { name, losses: rec.losses, wins: rec.wins };
    }
  }

  const classMatchups: DuelClassMatchup[] = Array.from(byClass.entries())
    .map(([classFile, rec]) => {
      const cTotal = rec.wins + rec.losses;
      return {
        classFile,
        wins: rec.wins,
        losses: rec.losses,
        total: cTotal,
        winRatePct: cTotal > 0 ? Math.round((rec.wins / cTotal) * 100) : 0,
      };
    })
    .sort((a, b) => b.total - a.total || b.winRatePct - a.winRatePct);

  return {
    wins,
    losses,
    total,
    winRatePct,
    currentStreak,
    bestWinStreak,
    nemesisRival,
    classMatchups,
  };
}

export interface HearthChapterEntry {
  bindLocation: string;
  previousLocation: string | null;
  level: number;
  occurredAt: string;
  initial: boolean;
}

export function extractHearthChapters(
  events: readonly GenericChronicleEventLike[],
): HearthChapterEntry[] {
  return events
    .filter((ev) => ev.eventType === "HEARTH_BIND_CHANGE")
    .sort((a, b) => toTimeMs(a.occurredAt) - toTimeMs(b.occurredAt))
    .map((ev) => {
      const p = ev.payload ?? {};
      const bindLocation =
        (typeof p.bindLocation === "string" && p.bindLocation.trim()) ||
        ev.zoneName ||
        "Unknown Inn";
      const previousLocation =
        typeof p.previousLocation === "string" && p.previousLocation.trim()
          ? p.previousLocation.trim()
          : null;
      return {
        bindLocation,
        previousLocation,
        level: ev.level,
        occurredAt: toIsoString(ev.occurredAt),
        initial: p.initial === true,
      };
    });
}

export interface FlightPathEntry {
  startMapId: number | null;
  startX: number | null;
  startY: number | null;
  startZone: string | null;
  endMapId: number | null;
  endX: number | null;
  endY: number | null;
  endZone: string | null;
  durationSeconds: number;
  occurredAt: string;
}

export interface FlightPathSummary {
  totalFlights: number;
  totalFlightSeconds: number;
  estimatedAirMiles: number;
  flights: FlightPathEntry[];
}

export function extractFlightPaths(
  events: readonly GenericChronicleEventLike[],
): FlightPathSummary {
  const flights: FlightPathEntry[] = [];
  let totalFlightSeconds = 0;

  for (const ev of events) {
    if (ev.eventType !== "FLIGHT_PATH") continue;
    const p = ev.payload ?? {};
    const dur =
      typeof p.durationSeconds === "number" && Number.isFinite(p.durationSeconds)
        ? Math.max(0, Math.round(p.durationSeconds))
        : 0;
    totalFlightSeconds += dur;
    flights.push({
      startMapId: typeof p.startMapId === "number" ? p.startMapId : null,
      startX: typeof p.startX === "number" ? p.startX : null,
      startY: typeof p.startY === "number" ? p.startY : null,
      startZone: typeof p.startZone === "string" ? p.startZone : null,
      endMapId: typeof p.endMapId === "number" ? p.endMapId : ev.mapId ?? null,
      endX: typeof p.endX === "number" ? p.endX : ev.coordX ?? null,
      endY: typeof p.endY === "number" ? p.endY : ev.coordY ?? null,
      endZone: typeof p.endZone === "string" ? p.endZone : ev.zoneName ?? null,
      durationSeconds: dur,
      occurredAt: toIsoString(ev.occurredAt),
    });
  }

  flights.sort((a, b) => toTimeMs(a.occurredAt) - toTimeMs(b.occurredAt));

  return {
    totalFlights: flights.length,
    totalFlightSeconds,
    // Rough fantasy air-speed heuristic: ~0.04 miles per second (~144 mph gryphon/wyvern)
    estimatedAirMiles: Number((totalFlightSeconds * 0.04).toFixed(1)),
    flights,
  };
}

export interface SkillMilestoneEntry {
  kind: "riding" | "spell" | "weapon_skill";
  label: string;
  threshold: number | null;
  level: number;
  zoneName: string | null;
  occurredAt: string;
}

export function extractSkillMilestones(
  events: readonly GenericChronicleEventLike[],
): SkillMilestoneEntry[] {
  return events
    .filter((ev) => ev.eventType === "MILESTONE_SKILL")
    .sort((a, b) => toTimeMs(a.occurredAt) - toTimeMs(b.occurredAt))
    .map((ev) => {
      const p = ev.payload ?? {};
      const rawKind = typeof p.kind === "string" ? p.kind : "spell";
      const kind: SkillMilestoneEntry["kind"] =
        rawKind === "riding" || rawKind === "weapon_skill" ? rawKind : "spell";
      const label =
        kind === "weapon_skill"
          ? `${typeof p.skillName === "string" ? p.skillName : "Weapon"} ${typeof p.threshold === "number" ? p.threshold : ""}`.trim()
          : (typeof p.name === "string" && p.name.trim()) || ev.note || "Milestone";
      return {
        kind,
        label,
        threshold: typeof p.threshold === "number" ? p.threshold : null,
        level: ev.level,
        zoneName: ev.zoneName ?? null,
        occurredAt: toIsoString(ev.occurredAt),
      };
    });
}
