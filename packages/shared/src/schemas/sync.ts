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

export const PartyMemberSchema = z.object({
  name: z.string().min(1),
  class: z.string().min(1).optional(),
  guild: z.string().min(1).optional(),
});

export const EventTypeSchema = z.enum([
  "LEVEL_UP",
  "BOSS_KILL",
  "RARE_DROP",
  "DEATH",
  "ZONE_FIRST",
  "PVP_KILL",
  "QUEST_MILESTONE",
  "ZONE_CHANGE",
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
  name: z.string().min(1).optional(),
  quality: z.union([z.string().min(1), z.number().int().min(0).max(5)]).optional(),
  itemLevel: z.number().int().positive().optional(),
});

export const TalentSummarySchema = z.object({
  summary: z.string().min(1),
  points: z.array(z.number().int().nonnegative()).optional(),
  specName: z.string().min(1).optional(),
  specId: z.number().int().positive().optional(),
});

export const JourneyEventInputSchema = z.object({
  id: z.number().int().nonnegative().optional(),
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
  targetId: z.number().int().nonnegative().optional(),
  itemId: z.number().int().positive().optional(),
  note: z.string().optional(),
  party: z.array(PartyMemberSchema).max(40).optional(),
  screenshotRequestedAt: z.number().int().nonnegative().optional(),
  screenshotHint: z.string().optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export const AddonSettingsSchema = z.object({
  autoScreenshotOnLevelUp: z.boolean().default(true),
  autoScreenshotOnHardcoreDeath: z.boolean().default(true),
  autoScreenshotOnBossKill: z.boolean().optional(),
  autoScreenshotOnEpicDrop: z.boolean().optional(),
  cleanHudScreenshot: z.boolean().optional(),
  minLootQuality: z.number().int().min(0).max(5).default(2),
  suppressAutoPlayedChat: z.boolean().default(true),
});

export const CharacterSnapshotInputSchema = z.object({
  seq: z.number().int().nonnegative(),
  ts: z.number().int().nonnegative(),
  reason: SnapshotReasonSchema,
  level: z.number().int().min(1),
  played: z.number().int().nonnegative().optional(),
  money: z.number().int().nonnegative().optional(),
  mapId: z.number().int().nonnegative().optional(),
  x: z.number().min(0).max(100).optional(),
  y: z.number().min(0).max(100).optional(),
  zone: z.string().optional(),
  instanceId: z.number().int().nonnegative().optional(),
  instanceName: z.string().optional(),
  talents: TalentSummarySchema.optional(),
  equipment: z.record(z.string(), EquipmentSlotSchema).default({}),
});

export const LastPlayedSyncSchema = z.object({
  totalSeconds: z.number().int().nonnegative(),
  uptimeAtSample: z.number().nonnegative(),
});

// ============================================================================
// Account Vault Schemas (v0.7.0 — Owner-Only Telemetry)
// ============================================================================

export const VaultContainerSchema = z.object({
  scope: z.enum(["bags", "bank"]),
  bagId: z.number().int(),
  name: z.string().min(1),
  totalSlots: z.number().int().nonnegative(),
  usedSlots: z.number().int().nonnegative(),
  bagItemId: z.number().int().positive().optional(),
});

export const VaultItemSchema = z.object({
  container: z.enum(["bags", "bank"]),
  bagId: z.number().int(),
  slotId: z.number().int().positive(),
  itemId: z.number().int().positive(),
  count: z.number().int().positive().default(1),
  name: z.string().min(1).optional(),
  quality: z.union([z.string().min(1), z.number().int().min(0).max(7)]).optional(),
  itemLevel: z.number().int().positive().optional(),
  isBound: z.boolean().optional(),
});

export const VaultCurrencySchema = z.object({
  currencyId: z.number().int().positive(),
  name: z.string().min(1),
  quantity: z.number().int().nonnegative(),
  maxQuantity: z.number().int().nonnegative().optional(),
  iconFileId: z.number().int().positive().optional(),
});

export const VaultProfessionSchema = z.object({
  name: z.string().min(1),
  category: z.enum(["primary", "secondary"]),
  skillPoints: z.number().int().nonnegative(),
  maxSkillPoints: z.number().int().nonnegative(),
  tierName: z.string().min(1).optional(),
});

export const VaultReputationSchema = z.object({
  factionId: z.number().int().positive().optional(),
  factionKey: z.string().min(1).optional(),
  name: z.string().min(1),
  standingId: z.number().int().min(1).max(8),
  standingName: z.string().min(1),
  currentValue: z.number().int(),
  maxValue: z.number().int().nonnegative(),
});

export const VaultLockoutSchema = z.object({
  instanceName: z.string().min(1),
  instanceId: z.number().int().nonnegative().optional(),
  difficultyName: z.string().min(1).default("Normal"),
  lockoutId: z.number().int().nonnegative().optional(),
  resetAt: z.number().int().positive(),
  locked: z.boolean().default(true),
  extended: z.boolean().default(false),
  encounterProgress: z.number().int().nonnegative().optional(),
  totalEncounters: z.number().int().nonnegative().optional(),
});

export const VaultCollectionsSchema = z.object({
  mountsCount: z.number().int().nonnegative().optional(),
  petsCount: z.number().int().nonnegative().optional(),
});

export const CharacterVaultSnapshotSchema = z.object({
  schemaVersion: z.number().int().positive().default(1),
  capturedAt: z.number().int().nonnegative(),
  reason: z.string().min(1).optional(),
  bagsTotalSlots: z.number().int().nonnegative().default(0),
  bagsUsedSlots: z.number().int().nonnegative().default(0),
  bankTotalSlots: z.number().int().nonnegative().default(0),
  bankUsedSlots: z.number().int().nonnegative().default(0),
  bankCapturedAt: z.number().int().nonnegative().optional(),
  containers: z.array(VaultContainerSchema).default([]),
  items: z.array(VaultItemSchema).default([]),
  currencies: z.array(VaultCurrencySchema).default([]),
  professions: z.array(VaultProfessionSchema).default([]),
  reputations: z.array(VaultReputationSchema).default([]),
  lockouts: z.array(VaultLockoutSchema).default([]),
  collections: VaultCollectionsSchema.optional(),
});

export const CharacterMetaSchema = z.object({
  schemaVersion: z.number().int().positive().optional(),
  addonVersion: z.string().min(1).optional(),
  region: RegionSchema,
  realm: z.string().min(1).optional(),
  name: z.string().min(1).optional(),
  firstName: z.string().min(1),
  surname: z.string().min(1),
  slug: z.string().min(1),
  classFile: z.string().min(1),
  class: z.string().min(1).optional(),
  raceFile: z.string().min(1),
  race: z.string().min(1).optional(),
  faction: z.string().min(1),
  guild: z.string().trim().min(1).max(100).optional(),
  guildName: z.string().trim().min(1).max(100).optional(),
  guildRank: z.string().trim().min(1).max(80).optional(),
  ruleset: z.union([
    RulesetSlugSchema,
    z.enum(["Normal", "PvP", "RP", "RP-PvP", "Hardcore"]),
  ]),
  isHardcore: z.boolean(),
  rulesetOverride: z.boolean().optional(),
  lastKnownPlayedSeconds: z.number().int().nonnegative().optional(),
  lastPlayedSync: LastPlayedSyncSchema.optional(),
  lastSavedAt: z.number().int().nonnegative().optional(),
  lastPrunedAt: z.number().int().nonnegative().optional(),
});

export const CharacterEntrySchema = z.object({
  meta: CharacterMetaSchema,
  events: z.array(JourneyEventInputSchema).default([]),
  snapshots: z.array(CharacterSnapshotInputSchema).default([]),
  vault: CharacterVaultSnapshotSchema.optional(),
  nextEventSeq: z.number().int().nonnegative().optional(),
  nextSnapshotSeq: z.number().int().nonnegative().optional(),
});

export const HearthAndTrailDbSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2)]),
  settings: AddonSettingsSchema.optional(),
  lastSavedAt: z.number().int().nonnegative().optional(),
  characters: z.record(z.string(), CharacterEntrySchema),
});

export const SyncBatchSchema = z.object({
  source: z.enum(["browser_fsa", "drag_drop", "node_watcher"]),
  characterKey: z.string().min(1),
  meta: CharacterMetaSchema,
  events: z.array(JourneyEventInputSchema).max(500),
  snapshots: z.array(CharacterSnapshotInputSchema).max(200),
});

export const AccountVaultBatchSchema = z.object({
  source: z.enum(["browser_fsa", "drag_drop", "node_watcher"]),
  characterKey: z.string().min(1),
  meta: CharacterMetaSchema,
  vault: CharacterVaultSnapshotSchema,
});

export const HashedJourneyEventSchema = JourneyEventInputSchema.extend({
  eventHash: z.string().regex(/^[a-f0-9]{64}$/),
});

export const HashedCharacterSnapshotSchema = CharacterSnapshotInputSchema.extend({
  snapshotHash: z.string().regex(/^[a-f0-9]{64}$/),
});

export type AddonSettings = z.infer<typeof AddonSettingsSchema>;
export type PartyMember = z.infer<typeof PartyMemberSchema>;
export type EquipmentSlot = z.infer<typeof EquipmentSlotSchema>;
export type TalentSummary = z.infer<typeof TalentSummarySchema>;
export type JourneyEventInput = z.infer<typeof JourneyEventInputSchema>;
export type CharacterSnapshotInput = z.infer<typeof CharacterSnapshotInputSchema>;
export type LastPlayedSync = z.infer<typeof LastPlayedSyncSchema>;
export type CharacterMeta = z.infer<typeof CharacterMetaSchema>;
export type CharacterEntry = z.infer<typeof CharacterEntrySchema>;
export type HearthAndTrailDb = z.infer<typeof HearthAndTrailDbSchema>;
export type SyncBatch = z.infer<typeof SyncBatchSchema>;
export type VaultContainer = z.infer<typeof VaultContainerSchema>;
export type VaultItem = z.infer<typeof VaultItemSchema>;
export type VaultCurrency = z.infer<typeof VaultCurrencySchema>;
export type VaultProfession = z.infer<typeof VaultProfessionSchema>;
export type VaultReputation = z.infer<typeof VaultReputationSchema>;
export type VaultLockout = z.infer<typeof VaultLockoutSchema>;
export type VaultCollections = z.infer<typeof VaultCollectionsSchema>;
export type CharacterVaultSnapshot = z.infer<typeof CharacterVaultSnapshotSchema>;
export type AccountVaultBatch = z.infer<typeof AccountVaultBatchSchema>;
export type HashedJourneyEvent = z.infer<typeof HashedJourneyEventSchema>;
export type HashedCharacterSnapshot = z.infer<typeof HashedCharacterSnapshotSchema>;
