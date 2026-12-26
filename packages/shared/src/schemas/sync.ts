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

export const RulesetInputSchema = z.union([
  RulesetSlugSchema,
  z.enum(["Normal", "PvP", "RP", "RP-PvP", "Hardcore"]),
]);

/**
 * Normalizes any ruleset display name, alias, or slug into a canonical WoW: Forever RulesetSlug.
 * Checks both "roleplay" + "pvp" before either alone so "Roleplay PvP" maps to "rp-pvp".
 */
export function normalizeRulesetSlug(
  raw: string | null | undefined,
  isHardcore = false,
): z.infer<typeof RulesetSlugSchema> {
  if (isHardcore) return "hardcore";
  const lower = (raw ?? "normal").trim().toLowerCase();
  if (lower.includes("hardcore")) return "hardcore";
  if (
    (lower.includes("roleplay") && lower.includes("pvp")) ||
    lower === "rp-pvp" ||
    lower === "rppvp" ||
    lower === "rp pvp"
  ) {
    return "rp-pvp";
  }
  if (lower.includes("pvp")) return "pvp";
  if (lower.includes("roleplay") || lower === "rp") return "rp";
  return "normal";
}

export const PartyMemberSchema = z.object({
  name: z.string().min(1),
  class: z.string().min(1).optional(),
  guild: z.string().min(1).optional(),
});

export const EventTypeSchema = z.enum([
  "LEVEL_UP",
  "BOSS_KILL",
  "BOSS_WIPE",
  "INSTANCE_SPLIT",
  "CRAFT_MASTERWORK",
  "REPUTATION_RANK_UP",
  "RARE_DROP",
  "DEATH",
  "CLOSE_CALL",
  "ZONE_FIRST",
  "PVP_KILL",
  "QUEST_MILESTONE",
  "ZONE_CHANGE",
  "QUEST_TURN_IN",
  "LOOT",
  "MONEY_DELTA",
  "AH_TRANSACTION",
  "CONSUMABLE_SPEND",
  "HEARTH_BIND_CHANGE",
  "FLIGHT_PATH",
  "MILESTONE_SKILL",
  "CORPSE_RUN",
  "DUEL_RESULT",
  "COLLECTION_EARNED",
  "LOGIN",
  "LOGOUT",
]);

export const MoneyCategorySchema = z.enum([
  "vendor",
  "repair",
  "auction_sale",
  "auction_buy",
  "mail",
  "trade",
  "trainer",
  "quest",
  "loot",
  "other",
]);

export const BreadcrumbPointSchema = z.object({
  mapId: z.number().int().nonnegative(),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  ts: z.number().int().nonnegative(),
  level: z.number().int().min(1).default(1),
});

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
  trackBreadcrumbs: z.boolean().optional(),
  trackCloseCalls: z.boolean().optional(),
  autoScreenshotOnHardcoreCloseCall: z.boolean().optional(),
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

export const VaultCollectionItemSchema = z.object({
  id: z.number().int().nonnegative(),
  name: z.string().min(1),
  iconFileId: z.number().int().positive().optional(),
});

export const VaultCollectionsSchema = z.object({
  mountsCount: z.number().int().nonnegative().optional(),
  petsCount: z.number().int().nonnegative().optional(),
  titlesCount: z.number().int().nonnegative().optional(),
  mounts: z.array(VaultCollectionItemSchema).max(300).optional(),
  pets: z.array(VaultCollectionItemSchema).max(300).optional(),
  titles: z.array(VaultCollectionItemSchema).max(150).optional(),
});

export const VaultRecipeSchema = z.object({
  recipeId: z.number().int().positive(),
  itemId: z.number().int().positive().optional(),
  name: z.string().min(1),
  profession: z.string().min(1),
  category: z.string().min(1).optional(),
  quality: z.number().int().min(0).max(7).optional(),
});

export const VaultAttunementSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  completed: z.boolean(),
  source: z.string().min(1).optional(),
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
  recipes: z.array(VaultRecipeSchema).max(1000).optional(),
  attunements: z.array(VaultAttunementSchema).max(50).optional(),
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
  ruleset: RulesetInputSchema,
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
  breadcrumbs: z.array(BreadcrumbPointSchema).optional(),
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
  breadcrumbs: z.array(BreadcrumbPointSchema).max(1000).optional(),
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
export type MoneyCategory = z.infer<typeof MoneyCategorySchema>;
export type BreadcrumbPoint = z.infer<typeof BreadcrumbPointSchema>;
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
export type VaultCollectionItem = z.infer<typeof VaultCollectionItemSchema>;
export type VaultCollections = z.infer<typeof VaultCollectionsSchema>;
export type VaultRecipe = z.infer<typeof VaultRecipeSchema>;
export type VaultAttunement = z.infer<typeof VaultAttunementSchema>;
export type CharacterVaultSnapshot = z.infer<typeof CharacterVaultSnapshotSchema>;
export type AccountVaultBatch = z.infer<typeof AccountVaultBatchSchema>;
export type HashedJourneyEvent = z.infer<typeof HashedJourneyEventSchema>;
export type HashedCharacterSnapshot = z.infer<typeof HashedCharacterSnapshotSchema>;

export interface SyncedEventRef {
  eventId: string;
  eventHash: string;
  type: string;
  ts: number;
  screenshotRequestedAt?: number;
  level: number;
  zone?: string;
}

export interface SyncEventsResponse {
  status: "success" | "warning";
  preservedCloudData: boolean;
  syncRunId: string;
  character: {
    id: string;
    firstName: string;
    surname: string;
    currentLevel: number;
    hcStatus: "alive" | "fallen";
  } | null;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  snapshotsSkipped: number;
  breadcrumbsInserted?: number;
  breadcrumbsSkipped?: number;
  warnings: string[];
  eventRefs: SyncedEventRef[];
  hcTransitionedToFallen: boolean;
}

export type WatcherLifecycleState = "running" | "stopped" | "error";

export type WatcherSyncOutcome =
  | "success"
  | "no_changes"
  | "warning"
  | "error"
  | "offline_queued";

export interface WatcherAccountStatus {
  accountName: string;
  charactersParsed: number;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  screenshotsUploaded: number;
  retainedBackupsCount: number;
  lastBackupSkippedReason?: "empty_file" | "unchanged";
  warnings: string[];
}

export interface WatcherStatusSnapshot {
  schemaVersion: number;
  watcherVersion: string;
  state: WatcherLifecycleState;
  mode: "continuous" | "once" | "dry_run";
  updatedAt: string;
  lastSyncAt?: string;
  lastOutcome?: WatcherSyncOutcome;
  lastHttpStatus?: number;
  lastError?: string;
  pendingQueueCount: number;
  retainedBackupsCount: number;
  accounts: WatcherAccountStatus[];
}
