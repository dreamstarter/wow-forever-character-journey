import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Phase 0 starter Drizzle schema for Hearth and Trail.
 * Expanded in Phase 2 with sync_tokens, journey_events, character_snapshots,
 * screenshots, sync_runs, static_items, static_maps, static_rulesets, and RLS SQL.
 */
export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  displayName: text("display_name"),
  bnetBattletag: text("bnet_battletag"),
  bnetTokenEncrypted: text("bnet_token_encrypted"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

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
    classFile: text("class_file").notNull(),
    raceFile: text("race_file").notNull(),
    faction: text("faction").notNull(),
    currentLevel: integer("current_level").default(1).notNull(),
    currentMoneyCopper: bigint("current_money_copper", { mode: "number" }).default(0).notNull(),
    totalPlayedSeconds: integer("total_played_seconds").default(0).notNull(),
    isPublic: boolean("is_public").default(false).notNull(),
    bnetVerifiedOwner: boolean("bnet_verified_owner").default(false).notNull(),
    avatarUrl: text("avatar_url"),
    renderUrl: text("render_url"),
    bnetSyncStatus: text("bnet_sync_status").default("pending").notNull(),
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
  ],
);
