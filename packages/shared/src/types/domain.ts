export type Region = "us" | "eu" | "kr" | "tw";

export type RulesetSlug = "normal" | "pvp" | "rp" | "rp-pvp" | "hardcore";

export type HardcoreStatus = "alive" | "fallen";

export type EventType =
  | "LEVEL_UP"
  | "ZONE_CHANGE"
  | "DEATH"
  | "QUEST_TURN_IN"
  | "LOOT"
  | "MONEY_DELTA"
  | "LOGIN"
  | "LOGOUT";

export type SnapshotSource = "addon" | "blizzard_api";

export type SnapshotReason = "LEVEL_UP" | "GEAR_CHANGE" | "DEATH" | "LOGOUT";

export interface CharacterIdentity {
  region: Region;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: RulesetSlug;
  isHardcore: boolean;
  classFile: string;
  raceFile: string;
  faction: string;
}
