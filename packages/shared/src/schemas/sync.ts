import { z } from "zod";

export const RegionSchema = z.enum(["us", "eu", "kr", "tw"]);

export const RulesetSlugSchema = z.enum([
  "normal",
  "pvp",
  "rp",
  "rp-pvp",
  "hardcore",
]);

export const HardcoreStatusSchema = z.enum(["alive", "fallen"]);

export const EventTypeSchema = z.enum([
  "LEVEL_UP",
  "ZONE_CHANGE",
  "DEATH",
  "QUEST_TURN_IN",
  "LOOT",
  "MONEY_DELTA",
  "LOGIN",
  "LOGOUT",
]);

export const SnapshotReasonSchema = z.enum([
  "LEVEL_UP",
  "GEAR_CHANGE",
  "DEATH",
  "LOGOUT",
]);

export const EquipmentSlotSchema = z.object({
  itemId: z.number().int().positive(),
  enchantId: z.number().int().nonnegative().optional(),
});

export const TalentSummarySchema = z.object({
  summary: z.string().min(1),
  points: z.array(z.number().int().nonnegative()).optional(),
});

export const JourneyEventInputSchema = z.object({
  seq: z.number().int().nonnegative(),
  type: EventTypeSchema,
  ts: z.number().int().nonnegative(),
  level: z.number().int().min(1),
  played: z.number().int().nonnegative().optional(),
  money: z.number().int().nonnegative().optional(),
  mapId: z.number().int().nonnegative().optional(),
  x: z.number().min(0).max(100).optional(),
  y: z.number().min(0).max(100).optional(),
  zone: z.string().optional(),
  subzone: z.string().optional(),
  instanceId: z.number().int().nonnegative().optional(),
  instanceName: z.string().optional(),
  screenshotRequestedAt: z.number().int().nonnegative().optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export const CharacterSnapshotInputSchema = z.object({
  seq: z.number().int().nonnegative(),
  ts: z.number().int().nonnegative(),
  reason: SnapshotReasonSchema,
  level: z.number().int().min(1),
  played: z.number().int().nonnegative().optional(),
  money: z.number().int().nonnegative().optional(),
  mapId: z.number().int().nonnegative().optional(),
  zone: z.string().optional(),
  talents: TalentSummarySchema.optional(),
  equipment: z.record(z.string(), EquipmentSlotSchema).default({}),
});

export const LastPlayedSyncSchema = z.object({
  totalSeconds: z.number().int().nonnegative(),
  uptimeAtSample: z.number().nonnegative(),
});

export const CharacterMetaSchema = z.object({
  region: RegionSchema,
  firstName: z.string().min(1),
  surname: z.string().min(1),
  slug: z.string().min(1),
  classFile: z.string().min(1),
  raceFile: z.string().min(1),
  faction: z.string().min(1),
  ruleset: z.union([
    RulesetSlugSchema,
    z.enum(["Normal", "PvP", "RP", "RP-PvP", "Hardcore"]),
  ]),
  isHardcore: z.boolean(),
  lastPlayedSync: LastPlayedSyncSchema.optional(),
});

export const CharacterEntrySchema = z.object({
  meta: CharacterMetaSchema,
  events: z.array(JourneyEventInputSchema).default([]),
  snapshots: z.array(CharacterSnapshotInputSchema).default([]),
});

export const HearthAndTrailDbSchema = z.object({
  schemaVersion: z.literal(1),
  characters: z.record(z.string(), CharacterEntrySchema),
});

export const SyncBatchSchema = z.object({
  source: z.enum(["browser_fsa", "drag_drop", "node_watcher"]),
  characterKey: z.string().min(1),
  meta: CharacterMetaSchema,
  events: z.array(JourneyEventInputSchema).max(500),
  snapshots: z.array(CharacterSnapshotInputSchema).max(200),
});

export type EquipmentSlot = z.infer<typeof EquipmentSlotSchema>;
export type TalentSummary = z.infer<typeof TalentSummarySchema>;
export type JourneyEventInput = z.infer<typeof JourneyEventInputSchema>;
export type CharacterSnapshotInput = z.infer<typeof CharacterSnapshotInputSchema>;
export type LastPlayedSync = z.infer<typeof LastPlayedSyncSchema>;
export type CharacterMeta = z.infer<typeof CharacterMetaSchema>;
export type CharacterEntry = z.infer<typeof CharacterEntrySchema>;
export type HearthAndTrailDb = z.infer<typeof HearthAndTrailDbSchema>;
export type SyncBatch = z.infer<typeof SyncBatchSchema>;
