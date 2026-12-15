export type CombatLogSubevent =
  | "SWING_DAMAGE"
  | "RANGE_DAMAGE"
  | "SPELL_DAMAGE"
  | "SPELL_PERIODIC_DAMAGE"
  | "SPELL_HEAL"
  | "SPELL_PERIODIC_HEAL"
  | "ENVIRONMENTAL_DAMAGE"
  | "UNIT_DIED"
  | "ENCOUNTER_START"
  | "ENCOUNTER_END";

export interface ParsedCombatLogBase {
  timestampStr: string;
  timestampMs: number;
  subevent: CombatLogSubevent;
}

export interface ParsedUnitHeader {
  sourceGuid: string;
  sourceName: string;
  sourceFlags: number;
  sourceRaidFlags: number;
  destGuid: string;
  destName: string;
  destFlags: number;
  destRaidFlags: number;
}

export interface ParsedDamageEvent
  extends ParsedCombatLogBase,
    ParsedUnitHeader {
  kind: "damage";
  spellId: number | null;
  spellName: string;
  amount: number;
  overkill: number;
  critical: boolean;
}

export interface ParsedHealEvent
  extends ParsedCombatLogBase,
    ParsedUnitHeader {
  kind: "heal";
  spellId: number;
  spellName: string;
  amount: number;
  overhealing: number;
  effectiveHealing: number;
  critical: boolean;
}

export interface ParsedUnitDiedEvent
  extends ParsedCombatLogBase,
    ParsedUnitHeader {
  kind: "unit_died";
}

export interface ParsedEncounterStartEvent extends ParsedCombatLogBase {
  kind: "encounter_start";
  encounterId: number;
  encounterName: string;
  difficultyId: number;
  groupSize: number;
}

export interface ParsedEncounterEndEvent extends ParsedCombatLogBase {
  kind: "encounter_end";
  encounterId: number;
  encounterName: string;
  difficultyId: number;
  groupSize: number;
  success: boolean;
}

export type ParsedCombatLogEvent =
  | ParsedDamageEvent
  | ParsedHealEvent
  | ParsedUnitDiedEvent
  | ParsedEncounterStartEvent
  | ParsedEncounterEndEvent;

export interface AbilitySummary {
  name: string;
  total: number;
  hits: number;
  crits: number;
}

export interface CombatantSummary {
  guid: string;
  name: string;
  isPlayer: boolean;
  damageDone: number;
  dps: number;
  healingDone: number;
  hps: number;
  damageTaken: number;
  overhealing: number;
  deaths: number;
  topAbilities: AbilitySummary[];
}

export interface EncounterTimelineBucket {
  elapsedSeconds: number;
  dps: number;
  hps: number;
}

export interface DeathRecapEvent {
  kind: "damage" | "heal";
  occurredAt: string;
  elapsedSeconds: number;
  sourceName: string;
  abilityName: string;
  amount: number;
  overkill: number;
  critical: boolean;
}

export interface DeathRecap {
  victimName: string;
  victimGuid: string;
  occurredAt: string;
  elapsedSeconds: number;
  killerName: string;
  killingAbility: string;
  killingAmount: number;
  events: DeathRecapEvent[];
}

export interface EncounterSummary {
  id: string;
  title: string;
  startedAt: string;
  startedAtMs: number;
  endedAt: string;
  endedAtMs: number;
  durationSeconds: number;
  outcome: "kill" | "wipe" | "combat";
  totalDamage: number;
  totalHealing: number;
  raidDps: number;
  raidHps: number;
  combatants: CombatantSummary[];
  timeline: EncounterTimelineBucket[];
  deathRecaps: DeathRecap[];
}

export interface CombatLogAnalysisResult {
  linesParsed: number;
  eventsRecognized: number;
  encounters: EncounterSummary[];
}
