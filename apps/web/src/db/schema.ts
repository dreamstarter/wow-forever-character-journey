import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Full Drizzle schema for Hearth and Trail (Phase 2).
 * Mirrors `apps/web/src/db/migrations/0001_phase2_schema_and_rls.sql`.
 */
export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").primaryKey(),
    displayName: text("display_name"),
    publicHandle: text("public_handle"),
    publicRosterEnabled: boolean("public_roster_enabled").default(false).notNull(),
    publicBio: text("public_bio"),
    bnetAccountId: text("bnet_account_id"),
    bnetBattletag: text("bnet_battletag"),
    bnetTokenEncrypted: text("bnet_token_encrypted"),
    planTier: text("plan_tier").default("free").notNull(),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    subscriptionStatus: text("subscription_status"),
    subscriptionCurrentPeriodEnd: timestamp("subscription_current_period_end", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("profiles_bnet_account_id_uidx")
      .on(table.bnetAccountId)
      .where(sql`${table.bnetAccountId} IS NOT NULL`),
    uniqueIndex("profiles_public_handle_uidx")
      .on(table.publicHandle)
      .where(sql`${table.publicHandle} IS NOT NULL`),
    uniqueIndex("profiles_stripe_customer_id_uidx")
      .on(table.stripeCustomerId)
      .where(sql`${table.stripeCustomerId} IS NOT NULL`),
  ],
);

export const syncTokens = pgTable(
  "sync_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("sync_tokens_user_id_idx").on(table.userId)],
);

export const characters = pgTable(
  "characters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    shareId: uuid("share_id").defaultRandom().notNull().unique(),
    region: text("region").notNull(),
    firstName: text("first_name").notNull(),
    surname: text("surname").notNull(),
    slug: text("slug").notNull(),
    rulesetSlug: text("ruleset_slug").default("normal").notNull(),
    isHardcore: boolean("is_hardcore").default(false).notNull(),
    hcStatus: text("hc_status").default("alive").notNull(),
    fallenAt: timestamp("fallen_at", { withTimezone: true }),
    fallenEventId: uuid("fallen_event_id"),
    fallenLevel: integer("fallen_level"),
    fallenZone: text("fallen_zone"),
    fallenKiller: text("fallen_killer"),
    fallenEpitaph: text("fallen_epitaph"),
    classFile: text("class_file").notNull(),
    raceFile: text("race_file").notNull(),
    faction: text("faction").notNull(),
    currentLevel: integer("current_level").default(1).notNull(),
    currentMoneyCopper: bigint("current_money_copper", { mode: "number" }).default(0).notNull(),
    totalPlayedSeconds: integer("total_played_seconds").default(0).notNull(),
    isPublic: boolean("is_public").default(false).notNull(),
    allowDirectoryListing: boolean("allow_directory_listing").default(false).notNull(),
    guildOptIn: boolean("guild_opt_in").default(false).notNull(),
    leaderboardOptIn: boolean("leaderboard_opt_in").default(false).notNull(),
    guildName: text("guild_name"),
    guildSlug: text("guild_slug"),
    guildRank: text("guild_rank"),
    moderationStatus: text("moderation_status").default("active").notNull(),
    moderationNote: text("moderation_note"),
    bnetVerifiedOwner: boolean("bnet_verified_owner").default(false).notNull(),
    avatarUrl: text("avatar_url"),
    renderUrl: text("render_url"),
    bnetSyncStatus: text("bnet_sync_status").default("pending").notNull(),
    profileTheme: text("profile_theme").default("standard").notNull(),
    lastAddonSyncAt: timestamp("last_addon_sync_at", { withTimezone: true }),
    lastBnetSyncAt: timestamp("last_bnet_sync_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("characters_user_region_slug_uidx").on(table.userId, table.region, table.slug),
    uniqueIndex("characters_public_canonical_slug_uidx")
      .on(table.region, table.slug)
      .where(sql`${table.isPublic} = true AND ${table.bnetVerifiedOwner} = true`),
    index("characters_user_id_idx").on(table.userId),
    index("characters_public_lookup_idx")
      .on(table.region, table.slug)
      .where(sql`${table.isPublic} = true`),
    index("characters_hardcore_fallen_idx")
      .on(table.fallenAt)
      .where(sql`${table.isHardcore} = true AND ${table.hcStatus} = 'fallen'`),
    index("characters_public_cohort_idx")
      .on(table.rulesetSlug, table.classFile, table.currentLevel)
      .where(sql`${table.isPublic} = true`),
    index("characters_public_hc_cohort_idx")
      .on(table.currentLevel, table.totalPlayedSeconds, table.hcStatus)
      .where(sql`${table.isPublic} = true AND ${table.isHardcore} = true`),
    index("characters_directory_idx")
      .on(table.currentLevel, table.lastAddonSyncAt)
      .where(sql`${table.isPublic} = true AND ${table.allowDirectoryListing} = true`),
    index("characters_guild_discovery_idx")
      .on(table.region, table.faction, table.guildSlug, table.currentLevel)
      .where(sql`${table.isPublic} = true AND ${table.guildOptIn} = true AND ${table.guildSlug} IS NOT NULL`),
    index("characters_leaderboard_idx")
      .on(table.rulesetSlug, table.classFile, table.currentLevel, table.totalPlayedSeconds)
      .where(
        sql`${table.isPublic} = true AND ${table.bnetVerifiedOwner} = true AND ${table.leaderboardOptIn} = true AND ${table.moderationStatus} = 'active'`,
      ),
  ],
);

export const journeyEvents = pgTable(
  "journey_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    eventHash: text("event_hash").notNull(),
    eventType: text("event_type").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    level: integer("level").notNull(),
    playedSeconds: integer("played_seconds"),
    moneyCopper: bigint("money_copper", { mode: "number" }),
    mapId: integer("map_id"),
    coordX: numeric("coord_x", { precision: 5, scale: 2 }),
    coordY: numeric("coord_y", { precision: 5, scale: 2 }),
    zoneName: text("zone_name"),
    subzoneName: text("subzone_name"),
    instanceId: integer("instance_id"),
    instanceName: text("instance_name"),
    ghostSeconds: integer("ghost_seconds"),
    corpseRunYards: integer("corpse_run_yards"),
    screenshotRequestedAt: timestamp("screenshot_requested_at", { withTimezone: true }),
    payload: jsonb("payload").$type<Record<string, unknown>>().default({}).notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("journey_events_char_hash_uidx").on(table.characterId, table.eventHash),
    index("journey_events_char_time_idx").on(table.characterId, table.occurredAt),
    index("journey_events_char_type_time_idx").on(
      table.characterId,
      table.eventType,
      table.occurredAt,
    ),
    index("journey_events_char_level_idx").on(table.characterId, table.level, table.occurredAt),
  ],
);

export const characterBreadcrumbs = pgTable(
  "character_breadcrumbs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    mapId: integer("map_id").notNull(),
    coordX: numeric("coord_x", { precision: 5, scale: 2 }).notNull(),
    coordY: numeric("coord_y", { precision: 5, scale: 2 }).notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
    level: integer("level").default(1).notNull(),
  },
  (table) => [
    uniqueIndex("character_breadcrumbs_char_time_map_uidx").on(
      table.characterId,
      table.recordedAt,
      table.mapId,
    ),
    index("character_breadcrumbs_char_map_time_idx").on(
      table.characterId,
      table.mapId,
      table.recordedAt,
    ),
  ],
);

export const characterSnapshots = pgTable(
  "character_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    snapshotHash: text("snapshot_hash").notNull(),
    source: text("source").notNull(),
    reason: text("reason"),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    level: integer("level").notNull(),
    playedSeconds: integer("played_seconds"),
    moneyCopper: bigint("money_copper", { mode: "number" }),
    mapId: integer("map_id"),
    coordX: numeric("coord_x", { precision: 5, scale: 2 }),
    coordY: numeric("coord_y", { precision: 5, scale: 2 }),
    zoneName: text("zone_name"),
    instanceId: integer("instance_id"),
    instanceName: text("instance_name"),
    equipment: jsonb("equipment").$type<Record<string, unknown>>().default({}).notNull(),
    talents: jsonb("talents").$type<Record<string, unknown>>().default({}).notNull(),
    stats: jsonb("stats").$type<Record<string, unknown>>().default({}).notNull(),
    bnetExtras: jsonb("bnet_extras").$type<Record<string, unknown>>().default({}).notNull(),
  },
  (table) => [
    uniqueIndex("character_snapshots_char_hash_uidx").on(table.characterId, table.snapshotHash),
    index("snapshots_char_time_idx").on(table.characterId, table.capturedAt),
    index("snapshots_char_level_idx").on(table.characterId, table.level, table.capturedAt),
  ],
);

export const screenshots = pgTable(
  "screenshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    eventId: uuid("event_id").references(() => journeyEvents.id, { onDelete: "set null" }),
    storagePath: text("storage_path").notNull().unique(),
    originalFilename: text("original_filename").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    width: integer("width"),
    height: integer("height"),
    caption: text("caption"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("screenshots_char_time_idx").on(table.characterId, table.capturedAt),
    index("screenshots_event_id_idx")
      .on(table.eventId)
      .where(sql`${table.eventId} IS NOT NULL`),
  ],
);

export const syncRuns = pgTable(
  "sync_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    status: text("status").default("success").notNull(),
    eventsInserted: integer("events_inserted").default(0).notNull(),
    eventsSkipped: integer("events_skipped").default(0).notNull(),
    snapshotsInserted: integer("snapshots_inserted").default(0).notNull(),
    snapshotsSkipped: integer("snapshots_skipped").default(0).notNull(),
    screenshotsUploaded: integer("screenshots_uploaded").default(0).notNull(),
    warnings: jsonb("warnings").$type<string[]>().default([]).notNull(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("sync_runs_user_created_idx").on(table.userId, table.createdAt)],
);

export const staticItems = pgTable("static_items", {
  itemId: integer("item_id").primaryKey(),
  region: text("region").notNull(),
  namespace: text("namespace").notNull(),
  name: text("name").notNull(),
  quality: text("quality").notNull(),
  itemLevel: integer("item_level"),
  inventoryType: text("inventory_type"),
  iconUrl: text("icon_url"),
  tooltipData: jsonb("tooltip_data").$type<Record<string, unknown>>().default({}).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const staticMaps = pgTable("static_maps", {
  mapId: integer("map_id").primaryKey(),
  continent: text("continent").notNull(),
  name: text("name").notNull(),
  bounds: jsonb("bounds").$type<Record<string, unknown>>().default({}).notNull(),
  entranceCoords: jsonb("entrance_coords").$type<Record<string, unknown> | null>(),
});

export const staticRulesets = pgTable("static_rulesets", {
  rulesetId: integer("ruleset_id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  isHardcore: boolean("is_hardcore").default(false).notNull(),
});

// ============================================================================
// Account Vault (v0.7.0) — Strictly Owner-Only Tables (zero anon access)
// ============================================================================

export const characterInventorySnapshots = pgTable(
  "character_inventory_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    snapshotHash: text("snapshot_hash").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    bagsTotalSlots: integer("bags_total_slots").default(0).notNull(),
    bagsUsedSlots: integer("bags_used_slots").default(0).notNull(),
    bankTotalSlots: integer("bank_total_slots").default(0).notNull(),
    bankUsedSlots: integer("bank_used_slots").default(0).notNull(),
    bankCapturedAt: timestamp("bank_captured_at", { withTimezone: true }),
    containers: jsonb("containers").$type<Array<Record<string, unknown>>>().default([]).notNull(),
    items: jsonb("items").$type<Array<Record<string, unknown>>>().default([]).notNull(),
    collections: jsonb("collections").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("character_inventory_snapshots_char_hash_uidx").on(
      table.characterId,
      table.snapshotHash,
    ),
    index("character_inventory_snapshots_user_char_time_idx").on(
      table.userId,
      table.characterId,
      table.capturedAt,
    ),
  ],
);

export const characterCurrencies = pgTable(
  "character_currencies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    currencyId: integer("currency_id").notNull(),
    name: text("name").notNull(),
    quantity: integer("quantity").default(0).notNull(),
    maxQuantity: integer("max_quantity"),
    iconFileId: integer("icon_file_id"),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("character_currencies_char_curr_time_uidx").on(
      table.characterId,
      table.currencyId,
      table.capturedAt,
    ),
    index("character_currencies_user_char_time_idx").on(
      table.userId,
      table.characterId,
      table.capturedAt,
    ),
    index("character_currencies_user_curr_time_idx").on(
      table.userId,
      table.currencyId,
      table.capturedAt,
    ),
  ],
);

export const characterLockouts = pgTable(
  "character_lockouts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    instanceName: text("instance_name").notNull(),
    instanceId: integer("instance_id"),
    difficultyName: text("difficulty_name").default("Normal").notNull(),
    lockoutId: integer("lockout_id"),
    resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
    locked: boolean("locked").default(true).notNull(),
    extended: boolean("extended").default(false).notNull(),
    encounterProgress: integer("encounter_progress"),
    totalEncounters: integer("total_encounters"),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("character_lockouts_char_inst_diff_reset_uidx").on(
      table.characterId,
      table.instanceName,
      table.difficultyName,
      table.resetAt,
    ),
    index("character_lockouts_user_reset_idx").on(table.userId, table.resetAt),
    index("character_lockouts_char_reset_idx").on(table.characterId, table.resetAt),
  ],
);

export const characterAccountProfessions = pgTable(
  "character_account_professions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    professionName: text("profession_name").notNull(),
    category: text("category").notNull(),
    skillPoints: integer("skill_points").default(0).notNull(),
    maxSkillPoints: integer("max_skill_points").default(0).notNull(),
    tierName: text("tier_name"),
    source: text("source").default("addon").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("character_account_professions_char_prof_time_uidx").on(
      table.characterId,
      table.professionName,
      table.capturedAt,
    ),
    index("character_account_professions_user_char_time_idx").on(
      table.userId,
      table.characterId,
      table.capturedAt,
    ),
  ],
);

export const characterReputations = pgTable(
  "character_reputations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    factionKey: text("faction_key").notNull(),
    factionId: integer("faction_id"),
    factionName: text("faction_name").notNull(),
    standingId: integer("standing_id").default(4).notNull(),
    standingName: text("standing_name").default("Neutral").notNull(),
    currentValue: integer("current_value").default(0).notNull(),
    maxValue: integer("max_value").default(0).notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("character_reputations_char_faction_time_uidx").on(
      table.characterId,
      table.factionKey,
      table.capturedAt,
    ),
    index("character_reputations_user_char_time_idx").on(
      table.userId,
      table.characterId,
      table.capturedAt,
    ),
  ],
);

export const comparePresets = pgTable(
  "compare_presets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    characterIds: uuid("character_ids").array().notNull(),
    normalizeMode: text("normalize_mode").default("none").notNull(),
    showCohortMedian: boolean("show_cohort_median").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("compare_presets_user_updated_idx").on(table.userId, table.updatedAt),
  ],
);

export const leaderboardReports = pgTable(
  "leaderboard_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    reporterUserId: uuid("reporter_user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    details: text("details"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("leaderboard_reports_char_reporter_uidx").on(
      table.characterId,
      table.reporterUserId,
    ),
    index("leaderboard_reports_char_idx").on(table.characterId, table.createdAt),
  ],
);

export const importedChronicles = pgTable(
  "imported_chronicles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shortId: text("short_id").notNull().unique(),
    realmSlug: text("realm_slug").notNull(),
    characterSlug: text("character_slug").notNull(),
    characterName: text("character_name").notNull(),
    classFile: text("class_file").notNull(),
    raceFile: text("race_file").notNull(),
    faction: text("faction").notNull(),
    rulesetSlug: text("ruleset_slug").default("normal").notNull(),
    isHardcore: boolean("is_hardcore").default(false).notNull(),
    currentLevel: integer("current_level").default(1).notNull(),
    totalDeaths: integer("total_deaths").default(0).notNull(),
    bossKills: integer("boss_kills").default(0).notNull(),
    topLootName: text("top_loot_name"),
    topLootQuality: integer("top_loot_quality"),
    lastZone: text("last_zone"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    payloadHash: text("payload_hash").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("imported_chronicles_realm_char_idx").on(
      table.realmSlug,
      table.characterSlug,
      table.createdAt,
    ),
  ],
);

export const keepsakeOrders = pgTable(
  "keepsake_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").notNull().unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    status: text("status").default("pending").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").default("usd").notNull(),
    posterTheme: text("poster_theme").default("parchment").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (table) => [
    index("keepsake_orders_user_char_status_idx").on(
      table.userId,
      table.characterId,
      table.status,
    ),
  ],
);

export const stripeWebhookEvents = pgTable("stripe_webhook_events", {
  eventId: text("event_id").primaryKey(),
  eventType: text("event_type").notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const guildMuseums = pgTable(
  "guild_museums",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    region: text("region").notNull(),
    faction: text("faction").notNull(),
    guildSlug: text("guild_slug").notNull(),
    guildName: text("guild_name").notNull(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    planTier: text("plan_tier").default("free").notNull(),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    subscriptionStatus: text("subscription_status"),
    subscriptionCurrentPeriodEnd: timestamp("subscription_current_period_end", {
      withTimezone: true,
    }),
    isPrivate: boolean("is_private").default(false).notNull(),
    bannerUrl: text("banner_url"),
    motto: text("motto"),
    accentColor: text("accent_color"),
    discordWebhookUrlEncrypted: text("discord_webhook_url_encrypted"),
    discordChannelLabel: text("discord_channel_label"),
    discordAutoRecap: boolean("discord_auto_recap").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("guild_museums_identity_uidx").on(
      table.region,
      table.faction,
      table.guildSlug,
    ),
  ],
);

export const guildMuseumMembers = pgTable(
  "guild_museum_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    guildMuseumId: uuid("guild_museum_id")
      .notNull()
      .references(() => guildMuseums.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    role: text("role").default("member").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("guild_museum_members_unique_uidx").on(
      table.guildMuseumId,
      table.userId,
    ),
  ],
);

export const guildRecapLogs = pgTable(
  "guild_recap_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    guildMuseumId: uuid("guild_museum_id")
      .notNull()
      .references(() => guildMuseums.id, { onDelete: "cascade" }),
    albumKey: text("album_key").notNull(),
    sentByUserId: uuid("sent_by_user_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    bossesCount: integer("bosses_count").default(0).notNull(),
    dropsCount: integer("drops_count").default(0).notNull(),
    deathsCount: integer("deaths_count").default(0).notNull(),
    status: text("status").default("sent").notNull(),
    errorMessage: text("error_message"),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("guild_recap_logs_sent_album_uidx")
      .on(table.guildMuseumId, table.albumKey)
      .where(sql`${table.status} = 'sent'`),
  ],
);

// ============================================================================
// Wave 4B — Raid Progression & Guild Utility Suite
// ============================================================================

export const encounterAttempts = pgTable(
  "encounter_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    attemptHash: text("attempt_hash").notNull(),
    encounterId: integer("encounter_id"),
    encounterName: text("encounter_name").notNull(),
    instanceId: integer("instance_id"),
    instanceName: text("instance_name"),
    difficultyId: integer("difficulty_id"),
    groupSize: integer("group_size"),
    success: boolean("success").default(false).notNull(),
    durationSeconds: integer("duration_seconds"),
    pullIndex: integer("pull_index"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    party: jsonb("party").$type<Array<Record<string, unknown>>>().default([]).notNull(),
  },
  (table) => [
    uniqueIndex("encounter_attempts_char_hash_uidx").on(
      table.characterId,
      table.attemptHash,
    ),
    index("encounter_attempts_char_time_idx").on(table.characterId, table.occurredAt),
  ],
);

export const instanceRuns = pgTable(
  "instance_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    runHash: text("run_hash").notNull(),
    instanceId: integer("instance_id"),
    instanceName: text("instance_name").notNull(),
    difficultyId: integer("difficulty_id"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }).notNull(),
    durationSeconds: integer("duration_seconds").default(0).notNull(),
    deathCount: integer("death_count").default(0).notNull(),
    bossCount: integer("boss_count").default(0).notNull(),
    deathless: boolean("deathless").default(false).notNull(),
    splits: jsonb("splits").$type<Array<Record<string, unknown>>>().default([]).notNull(),
  },
  (table) => [
    uniqueIndex("instance_runs_char_hash_uidx").on(table.characterId, table.runHash),
    index("instance_runs_char_ended_idx").on(table.characterId, table.endedAt),
  ],
);

export const characterRecipes = pgTable(
  "character_recipes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    professionName: text("profession_name").notNull(),
    recipeId: integer("recipe_id").notNull(),
    itemId: integer("item_id"),
    recipeName: text("recipe_name").notNull(),
    category: text("category"),
    quality: integer("quality"),
    capturedAt: timestamp("captured_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("character_recipes_char_prof_recipe_uidx").on(
      table.characterId,
      table.professionName,
      table.recipeId,
    ),
    index("character_recipes_char_prof_idx").on(table.characterId, table.professionName),
  ],
);

export const characterAttunements = pgTable(
  "character_attunements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    attunementKey: text("attunement_key").notNull(),
    label: text("label").notNull(),
    completed: boolean("completed").default(false).notNull(),
    source: text("source"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("character_attunements_char_key_uidx").on(
      table.characterId,
      table.attunementKey,
    ),
    index("character_attunements_key_idx").on(table.attunementKey),
  ],
);

// ============================================================================
// Wave 4C — Azeroth Personal Finance Suite (Strictly Owner-Only)
// ============================================================================

export const economyLedgerEntries = pgTable(
  "economy_ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    entryHash: text("entry_hash").notNull(),
    category: text("category").notNull(),
    subCategory: text("sub_category"),
    deltaCopper: bigint("delta_copper", { mode: "number" }).notNull(),
    zoneName: text("zone_name"),
    instanceId: integer("instance_id"),
    instanceName: text("instance_name"),
    sessionId: text("session_id"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("economy_ledger_entries_char_hash_uidx").on(
      table.characterId,
      table.entryHash,
    ),
    index("economy_ledger_entries_user_time_idx").on(table.userId, table.occurredAt),
    index("economy_ledger_entries_user_char_time_idx").on(
      table.userId,
      table.characterId,
      table.occurredAt,
    ),
    index("economy_ledger_entries_user_category_idx").on(
      table.userId,
      table.category,
      table.occurredAt,
    ),
  ],
);

export const auctionTransactions = pgTable(
  "auction_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    txHash: text("tx_hash").notNull(),
    action: text("action").notNull(),
    itemName: text("item_name"),
    amountCopper: bigint("amount_copper", { mode: "number" }),
    sessionId: text("session_id"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("auction_transactions_char_hash_uidx").on(
      table.characterId,
      table.txHash,
    ),
    index("auction_transactions_user_time_idx").on(table.userId, table.occurredAt),
    index("auction_transactions_user_char_time_idx").on(
      table.userId,
      table.characterId,
      table.occurredAt,
    ),
  ],
);

// ============================================================================
// Wave 4D — Viral Free Chronicle Polish & Trophy Shelf
// ============================================================================

export const characterCollections = pgTable(
  "character_collections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    collectionId: integer("collection_id").notNull(),
    name: text("name").notNull(),
    iconFileId: integer("icon_file_id"),
    earnedAt: timestamp("earned_at", { withTimezone: true }),
    earnedLevel: integer("earned_level"),
    earnedZone: text("earned_zone"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("character_collections_char_kind_id_uidx").on(
      table.characterId,
      table.kind,
      table.collectionId,
    ),
    index("character_collections_kind_id_idx").on(table.kind, table.collectionId),
    index("character_collections_char_earned_idx").on(table.characterId, table.earnedAt),
  ],
);

export const characterDuels = pgTable(
  "character_duels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    characterId: uuid("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    duelHash: text("duel_hash").notNull(),
    outcome: text("outcome").notNull(),
    opponentName: text("opponent_name").notNull(),
    opponentClass: text("opponent_class"),
    opponentLevel: integer("opponent_level"),
    reason: text("reason"),
    zoneName: text("zone_name"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("character_duels_char_hash_uidx").on(table.characterId, table.duelHash),
    index("character_duels_char_time_idx").on(table.characterId, table.occurredAt),
  ],
);

export const collectionRarityStats = pgTable(
  "collection_rarity_stats",
  {
    kind: text("kind").notNull(),
    collectionId: integer("collection_id").notNull(),
    name: text("name").notNull(),
    ownerCount: integer("owner_count").default(0).notNull(),
    totalCharacters: integer("total_characters").default(0).notNull(),
    rarityPct: numeric("rarity_pct", { precision: 5, scale: 2 }).default("0").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("collection_rarity_stats_kind_id_uidx").on(table.kind, table.collectionId),
  ],
);
