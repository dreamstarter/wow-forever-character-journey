import { eq, inArray, or, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import {
  computeSnapshotHash,
  type EquipmentSlot,
  type Region,
  type RulesetSlug,
} from "@hearth-and-trail/shared";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { slugifyGuildName } from "@/lib/community/slugs";
import { getBattleNetEnv } from "@/lib/env";
import {
  createBattleNetClient,
  type BattleNetCharacterEquipment,
  type BattleNetCharacterMedia,
  type BattleNetCharacterProfile,
  type BattleNetForeverClient,
  type BattleNetRulesetIndex,
  type BattleNetRulesetRef,
  type BattleNetStaticItem,
  type BattleNetStaticItemMedia,
  type BattleNetUserWowProfile,
} from "./client";

const HYDRATE_COOLDOWN_MS = 5 * 60 * 1000;
const ITEM_FETCH_CONCURRENCY = 4;

const BLIZZARD_SLOT_TYPE_TO_ID: Record<string, string> = {
  HEAD: "1",
  NECK: "2",
  SHOULDER: "3",
  SHIRT: "4",
  CHEST: "5",
  WAIST: "6",
  LEGS: "7",
  FEET: "8",
  WRIST: "9",
  HANDS: "10",
  FINGER_1: "11",
  FINGER_2: "12",
  TRINKET_1: "13",
  TRINKET_2: "14",
  BACK: "15",
  MAIN_HAND: "16",
  OFF_HAND: "17",
  RANGED: "18",
  RELIC: "18",
  TABARD: "19",
};

export interface BattleNetHydrationClient {
  getRulesetIndex(region: Region): Promise<BattleNetRulesetIndex>;
  getRuleset?(region: Region, rulesetId: number): Promise<BattleNetRulesetRef | null>;
  getCharacterProfile(
    region: Region,
    slug: string,
  ): Promise<{ ok: true; data: BattleNetCharacterProfile } | { ok: false; status: 404; reason: string }>;
  getCharacterMedia(region: Region, slug: string): Promise<BattleNetCharacterMedia | null>;
  getCharacterEquipment(region: Region, slug: string): Promise<BattleNetCharacterEquipment | null>;
  getCharacterSpecializations(region: Region, slug: string): Promise<Record<string, unknown> | null>;
  getCharacterProfessions(region: Region, slug: string): Promise<Record<string, unknown> | null>;
  getCharacterReputations(region: Region, slug: string): Promise<Record<string, unknown> | null>;
  getCharacterAchievements(region: Region, slug: string): Promise<Record<string, unknown> | null>;
  getStaticItem(region: Region, itemId: number): Promise<BattleNetStaticItem>;
  getStaticItemMedia(region: Region, itemId: number): Promise<BattleNetStaticItemMedia>;
  getUserWowProfile(region: Region, userAccessToken: string): Promise<BattleNetUserWowProfile>;
}

export interface HydratableCharacterRow {
  id: string;
  userId: string;
  region: Region;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: string;
  isHardcore: boolean;
  classFile: string;
  raceFile: string;
  faction: string;
  currentLevel: number;
  avatarUrl: string | null;
  renderUrl: string | null;
  bnetSyncStatus: string;
  lastBnetSyncAt: Date | null;
}

export interface StaticItemUpsertRow {
  itemId: number;
  region: Region;
  namespace: string;
  name: string;
  quality: string;
  itemLevel: number | null;
  inventoryType: string | null;
  iconUrl: string | null;
  tooltipData: Record<string, unknown>;
}

export interface BlizzardSnapshotInsert {
  characterId: string;
  snapshotHash: string;
  source: "blizzard_api";
  reason: string;
  capturedAt: Date;
  level: number;
  equipment: Record<string, EquipmentSlot & Record<string, unknown>>;
  stats: Record<string, unknown>;
  bnetExtras: Record<string, unknown>;
}

export interface BattleNetCharacterDiscoveryUpsert {
  userId: string;
  region: Region;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: RulesetSlug;
  isHardcore: boolean;
  classFile: string;
  raceFile: string;
  faction: string;
  currentLevel: number;
}

export interface BattleNetHydrationStore {
  upsertStaticRulesets(
    rows: Array<{ rulesetId: number; slug: string; name: string; isHardcore: boolean }>,
  ): Promise<void>;
  findExistingStaticItemIds(itemIds: number[]): Promise<Set<number>>;
  upsertStaticItems(rows: StaticItemUpsertRow[]): Promise<void>;
  getCharacterById(characterId: string): Promise<HydratableCharacterRow | null>;
  updateCharacterBnetStatus(
    characterId: string,
    patch: {
      bnetSyncStatus: "pending" | "synced" | "under_level_10" | "privacy_or_404" | "error";
      lastBnetSyncAt: Date;
      avatarUrl?: string | null;
      renderUrl?: string | null;
      currentLevel?: number;
      rulesetSlug?: string;
      isHardcore?: boolean;
      guildName?: string | null;
      guildSlug?: string | null;
    },
  ): Promise<HydratableCharacterRow>;
  insertBlizzardSnapshot(snapshot: BlizzardSnapshotInsert): Promise<{ inserted: boolean }>;
  upsertDiscoveredCharacter(
    input: BattleNetCharacterDiscoveryUpsert,
  ): Promise<HydratableCharacterRow>;
}

let cachedClient: BattleNetForeverClient | null = null;

/**
 * Returns a singleton `BattleNetForeverClient` initialized from validated env vars.
 */
export function getSharedBattleNetClient(): BattleNetForeverClient {
  if (cachedClient) {
    return cachedClient;
  }

  const cfg = getBattleNetEnv();
  cachedClient = createBattleNetClient({
    clientId: cfg.clientId,
    clientSecret: cfg.clientSecret,
    staticNamespaces: cfg.staticNamespaces,
  });
  return cachedClient;
}

function normalizeRulesetFromBnet(raw: string | undefined): RulesetSlug {
  const lower = (raw ?? "normal").trim().toLowerCase();
  if (lower.includes("hardcore")) return "hardcore";
  if (
    (lower.includes("roleplay") && lower.includes("pvp")) ||
    lower === "rp-pvp" ||
    lower === "rppvp"
  ) {
    return "rp-pvp";
  }
  if (lower.includes("roleplay") || lower === "rp") return "rp";
  if (lower.includes("pvp")) return "pvp";
  return "normal";
}

function titleCaseSegment(segment: string): string {
  const trimmed = segment.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

function parseForeverCharacterName(
  rawName: string,
  rawSurname?: string,
  characterHref?: string,
): {
  firstName: string;
  surname: string;
  slug: string;
} {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { firstName: "Unknown", surname: "Wanderer", slug: "unknown-wanderer" };
  }

  let firstName = trimmed;
  let surname = rawSurname?.trim() || "";

  if (!surname) {
    if (trimmed.includes("-")) {
      const [first, ...rest] = trimmed.split("-");
      firstName = (first ?? "").trim() || trimmed;
      surname = rest.join("-").trim();
    } else if (trimmed.includes(" ")) {
      const parts = trimmed.split(/\s+/);
      firstName = parts[0] ?? trimmed;
      surname = parts.slice(1).join(" ").trim();
    }
  }

  let slugFromHref: string | null = null;
  if (characterHref) {
    const match = characterHref.match(/\/profile\/wow\/character\/([^/?#]+)/i);
    if (match?.[1]) {
      const decoded = decodeURIComponent(match[1]).trim().toLowerCase();
      if (decoded) {
        slugFromHref = decoded;
        if (!surname && decoded.includes("-")) {
          const [firstSlug, ...restSlug] = decoded.split("-");
          if (firstSlug && firstSlug === firstName.toLowerCase()) {
            surname = restSlug.map(titleCaseSegment).filter(Boolean).join("-");
          }
        }
      }
    }
  }

  const normalizedSlug = (slugFromHref ?? (surname ? `${firstName}-${surname}` : firstName))
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");

  return {
    firstName,
    surname,
    slug: normalizedSlug || firstName.toLowerCase(),
  };
}

function getStaticNamespaceLabel(region: Region): string {
  try {
    return getBattleNetEnv().staticNamespaces[region];
  } catch {
    return `static-1.60.1_70399-forever-${region}`;
  }
}

export function createDrizzleHydrationStore(
  db: PostgresJsDatabase<typeof schema>,
): BattleNetHydrationStore {
  return {
    async upsertStaticRulesets(rows) {
      await db.transaction(async (tx) => {
        for (const row of rows) {
          await tx
            .delete(schema.staticRulesets)
            .where(
              or(
                eq(schema.staticRulesets.rulesetId, row.rulesetId),
                eq(schema.staticRulesets.slug, row.slug),
              ),
            );
          await tx.insert(schema.staticRulesets).values(row);
        }
      });
    },

    async findExistingStaticItemIds(itemIds) {
      if (itemIds.length === 0) {
        return new Set();
      }
      const rows = await db
        .select({ itemId: schema.staticItems.itemId })
        .from(schema.staticItems)
        .where(inArray(schema.staticItems.itemId, itemIds));
      return new Set(rows.map((row) => row.itemId));
    },

    async upsertStaticItems(rows) {
      for (const row of rows) {
        await db
          .insert(schema.staticItems)
          .values({
            itemId: row.itemId,
            region: row.region,
            namespace: row.namespace,
            name: row.name,
            quality: row.quality,
            itemLevel: row.itemLevel,
            inventoryType: row.inventoryType,
            iconUrl: row.iconUrl,
            tooltipData: row.tooltipData,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: schema.staticItems.itemId,
            set: {
              region: row.region,
              namespace: row.namespace,
              name: row.name,
              quality: row.quality,
              itemLevel: row.itemLevel,
              inventoryType: row.inventoryType,
              iconUrl: row.iconUrl,
              tooltipData: row.tooltipData,
              updatedAt: new Date(),
            },
          });
      }
    },

    async getCharacterById(characterId) {
      const [row] = await db
        .select({
          id: schema.characters.id,
          userId: schema.characters.userId,
          region: schema.characters.region,
          firstName: schema.characters.firstName,
          surname: schema.characters.surname,
          slug: schema.characters.slug,
          rulesetSlug: schema.characters.rulesetSlug,
          isHardcore: schema.characters.isHardcore,
          classFile: schema.characters.classFile,
          raceFile: schema.characters.raceFile,
          faction: schema.characters.faction,
          currentLevel: schema.characters.currentLevel,
          avatarUrl: schema.characters.avatarUrl,
          renderUrl: schema.characters.renderUrl,
          bnetSyncStatus: schema.characters.bnetSyncStatus,
          lastBnetSyncAt: schema.characters.lastBnetSyncAt,
        })
        .from(schema.characters)
        .where(eq(schema.characters.id, characterId))
        .limit(1);

      return row ? (row as HydratableCharacterRow) : null;
    },

    async updateCharacterBnetStatus(characterId, patch) {
      const [updated] = await db
        .update(schema.characters)
        .set({
          bnetSyncStatus: patch.bnetSyncStatus,
          lastBnetSyncAt: patch.lastBnetSyncAt,
          ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
          ...(patch.renderUrl !== undefined ? { renderUrl: patch.renderUrl } : {}),
          ...(patch.currentLevel !== undefined
            ? {
                currentLevel: sql`GREATEST(${schema.characters.currentLevel}, ${patch.currentLevel})`,
              }
            : {}),
          ...(patch.rulesetSlug !== undefined ? { rulesetSlug: patch.rulesetSlug } : {}),
          ...(patch.isHardcore !== undefined
            ? { isHardcore: sql`${schema.characters.isHardcore} OR ${patch.isHardcore}` }
            : {}),
          ...(patch.guildName !== undefined ? { guildName: patch.guildName } : {}),
          ...(patch.guildSlug !== undefined ? { guildSlug: patch.guildSlug } : {}),
        })
        .where(eq(schema.characters.id, characterId))
        .returning({
          id: schema.characters.id,
          userId: schema.characters.userId,
          region: schema.characters.region,
          firstName: schema.characters.firstName,
          surname: schema.characters.surname,
          slug: schema.characters.slug,
          rulesetSlug: schema.characters.rulesetSlug,
          isHardcore: schema.characters.isHardcore,
          classFile: schema.characters.classFile,
          raceFile: schema.characters.raceFile,
          faction: schema.characters.faction,
          currentLevel: schema.characters.currentLevel,
          avatarUrl: schema.characters.avatarUrl,
          renderUrl: schema.characters.renderUrl,
          bnetSyncStatus: schema.characters.bnetSyncStatus,
          lastBnetSyncAt: schema.characters.lastBnetSyncAt,
        });

      if (!updated) {
        throw new Error(`Character ${characterId} not found during update.`);
      }

      return updated as HydratableCharacterRow;
    },

    async insertBlizzardSnapshot(snapshot) {
      const inserted = await db
        .insert(schema.characterSnapshots)
        .values({
          characterId: snapshot.characterId,
          snapshotHash: snapshot.snapshotHash,
          source: snapshot.source,
          reason: snapshot.reason,
          capturedAt: snapshot.capturedAt,
          level: snapshot.level,
          equipment: snapshot.equipment,
          talents: {},
          stats: snapshot.stats,
          bnetExtras: snapshot.bnetExtras,
        })
        .onConflictDoNothing({
          target: [schema.characterSnapshots.characterId, schema.characterSnapshots.snapshotHash],
        })
        .returning({ id: schema.characterSnapshots.id });

      return { inserted: inserted.length > 0 };
    },

    async upsertDiscoveredCharacter(input) {
      const [row] = await db
        .insert(schema.characters)
        .values({
          userId: input.userId,
          region: input.region,
          firstName: input.firstName,
          surname: input.surname,
          slug: input.slug,
          rulesetSlug: input.rulesetSlug,
          isHardcore: input.isHardcore,
          classFile: input.classFile,
          raceFile: input.raceFile,
          faction: input.faction,
          currentLevel: input.currentLevel,
          bnetVerifiedOwner: true,
        })
        .onConflictDoUpdate({
          target: [schema.characters.userId, schema.characters.region, schema.characters.slug],
          set: {
            bnetVerifiedOwner: true,
            rulesetSlug: sql`excluded.ruleset_slug`,
            isHardcore: sql`${schema.characters.isHardcore} OR excluded.is_hardcore`,
            currentLevel: sql`GREATEST(${schema.characters.currentLevel}, excluded.current_level)`,
          },
        })
        .returning({
          id: schema.characters.id,
          userId: schema.characters.userId,
          region: schema.characters.region,
          firstName: schema.characters.firstName,
          surname: schema.characters.surname,
          slug: schema.characters.slug,
          rulesetSlug: schema.characters.rulesetSlug,
          isHardcore: schema.characters.isHardcore,
          classFile: schema.characters.classFile,
          raceFile: schema.characters.raceFile,
          faction: schema.characters.faction,
          currentLevel: schema.characters.currentLevel,
          avatarUrl: schema.characters.avatarUrl,
          renderUrl: schema.characters.renderUrl,
          bnetSyncStatus: schema.characters.bnetSyncStatus,
          lastBnetSyncAt: schema.characters.lastBnetSyncAt,
        });

      if (!row) {
        throw new Error("Failed to upsert Battle.net character.");
      }

      return row as HydratableCharacterRow;
    },
  };
}

/**
 * Fetches active WoW: Forever rulesets and updates the `static_rulesets` cache table.
 */
export async function syncStaticRulesets(
  region: Region,
  options?: { client?: BattleNetHydrationClient; store?: BattleNetHydrationStore },
): Promise<{ count: number }> {
  const client = options?.client ?? getSharedBattleNetClient();
  const store = options?.store ?? createDrizzleHydrationStore(getDb());

  const index = await client.getRulesetIndex(region);
  const validEntries = (index.rulesets ?? []).filter(
    (entry) => Number.isInteger(entry.id) && entry.id > 0,
  );

  const resolvedDetails = await Promise.all(
    validEntries.map(async (entry) => {
      if (!entry.name && !entry.slug && client.getRuleset) {
        const detail = await client.getRuleset(region, entry.id).catch(() => null);
        return detail ?? entry;
      }
      return entry;
    }),
  );

  const rows = resolvedDetails.map((entry) => {
    const slug = normalizeRulesetFromBnet(entry.slug ?? entry.name);
    return {
      rulesetId: entry.id,
      slug,
      name: entry.name ?? slug,
      isHardcore: slug === "hardcore",
    };
  });

  if (rows.length > 0) {
    await store.upsertStaticRulesets(rows);
  }

  return { count: rows.length };
}

/**
 * Resolves static item metadata and icons from Blizzard's version-pinned static namespace
 * and caches them permanently in `static_items`.
 */
export async function hydrateStaticItems(
  region: Region,
  itemIds: number[],
  options?: {
    client?: BattleNetHydrationClient;
    store?: BattleNetHydrationStore;
    staticNamespace?: string;
  },
): Promise<{ hydrated: number; cached: number; failed: number }> {
  const uniqueIds = Array.from(
    new Set(itemIds.filter((id) => Number.isInteger(id) && id > 0)),
  );

  if (uniqueIds.length === 0) {
    return { hydrated: 0, cached: 0, failed: 0 };
  }

  const client = options?.client ?? getSharedBattleNetClient();
  const store = options?.store ?? createDrizzleHydrationStore(getDb());
  const namespace = options?.staticNamespace ?? getStaticNamespaceLabel(region);

  const existingIds = await store.findExistingStaticItemIds(uniqueIds);
  const missingIds = uniqueIds.filter((id) => !existingIds.has(id));
  const cached = uniqueIds.length - missingIds.length;

  if (missingIds.length === 0) {
    return { hydrated: 0, cached, failed: 0 };
  }

  const toUpsert: StaticItemUpsertRow[] = [];
  let failed = 0;

  for (let i = 0; i < missingIds.length; i += ITEM_FETCH_CONCURRENCY) {
    const chunk = missingIds.slice(i, i + ITEM_FETCH_CONCURRENCY);
    const settled = await Promise.allSettled(
      chunk.map(async (itemId) => {
        const item = await client.getStaticItem(region, itemId);
        const media = await client.getStaticItemMedia(region, itemId).catch(() => null);
        const iconUrl = media?.assets?.find((asset) => asset.key === "icon")?.value ?? null;
        const quality = String(item.quality?.type ?? item.quality?.name ?? "COMMON").toUpperCase();

        return {
          itemId,
          region,
          namespace,
          name: item.name ?? `Item #${itemId}`,
          quality,
          itemLevel: typeof item.level === "number" ? item.level : null,
          inventoryType: item.inventory_type?.type ?? item.inventory_type?.name ?? null,
          iconUrl,
          tooltipData: item as Record<string, unknown>,
        } satisfies StaticItemUpsertRow;
      }),
    );

    for (const outcome of settled) {
      if (outcome.status === "fulfilled") {
        toUpsert.push(outcome.value);
      } else {
        failed += 1;
      }
    }
  }

  if (toUpsert.length > 0) {
    await store.upsertStaticItems(toUpsert);
  }

  return {
    hydrated: toUpsert.length,
    cached,
    failed,
  };
}

export type HydrateCharacterResult =
  | { status: "cooldown"; message: string; character: HydratableCharacterRow }
  | { status: "under_level_10"; message: string; character: HydratableCharacterRow }
  | { status: "privacy_or_404"; message: string; character: HydratableCharacterRow }
  | {
      status: "synced";
      message: string;
      character: HydratableCharacterRow;
      snapshotInserted: boolean;
      hydratedItems: { hydrated: number; cached: number; failed: number };
    };

/**
 * Hydrates a character from Battle.net Forever Armory APIs with `< Level 10` / `404` diagnostics
 * and timestamp lag reconciliation (`source = 'blizzard_api'`).
 */
export async function hydrateCharacterFromBattleNet(
  characterId: string,
  options?: {
    client?: BattleNetHydrationClient;
    store?: BattleNetHydrationStore;
    force?: boolean;
  },
): Promise<HydrateCharacterResult> {
  const client = options?.client ?? getSharedBattleNetClient();
  const store = options?.store ?? createDrizzleHydrationStore(getDb());

  const character = await store.getCharacterById(characterId);
  if (!character) {
    throw new Error(`Character ${characterId} not found.`);
  }

  if (
    !options?.force &&
    character.lastBnetSyncAt &&
    Date.now() - character.lastBnetSyncAt.getTime() < HYDRATE_COOLDOWN_MS
  ) {
    return {
      status: "cooldown",
      message: "Battle.net Armory was refreshed recently. Wait 5 minutes or pass force=true.",
      character,
    };
  }

  const now = new Date();
  const profileResult = await client.getCharacterProfile(character.region, character.slug);

  if (!profileResult.ok) {
    if (character.currentLevel < 10) {
      const updated = await store.updateCharacterBnetStatus(character.id, {
        bnetSyncStatus: "under_level_10",
        lastBnetSyncAt: now,
      });
      return {
        status: "under_level_10",
        message: "Armory unlocks at Level 10. Local addon snapshots remain active.",
        character: updated,
      };
    }

    const updated = await store.updateCharacterBnetStatus(character.id, {
      bnetSyncStatus: "privacy_or_404",
      lastBnetSyncAt: now,
    });
    return {
      status: "privacy_or_404",
      message:
        "Not found on Battle.net Armory. Verify 'Community Sites and Apps' privacy settings or wait 20–40 minutes after logout.",
      character: updated,
    };
  }

  const profile = profileResult.data;
  const [mediaRes, equipRes, specsRes, profsRes, repsRes, achRes] = await Promise.allSettled([
    client.getCharacterMedia(character.region, character.slug),
    client.getCharacterEquipment(character.region, character.slug),
    client.getCharacterSpecializations(character.region, character.slug),
    client.getCharacterProfessions(character.region, character.slug),
    client.getCharacterReputations(character.region, character.slug),
    client.getCharacterAchievements(character.region, character.slug),
  ]);

  const media = mediaRes.status === "fulfilled" ? mediaRes.value : null;
  const equipmentData = equipRes.status === "fulfilled" ? equipRes.value : null;
  const specializations = specsRes.status === "fulfilled" ? specsRes.value : null;
  const professions = profsRes.status === "fulfilled" ? profsRes.value : null;
  const reputations = repsRes.status === "fulfilled" ? repsRes.value : null;
  const achievements = achRes.status === "fulfilled" ? achRes.value : null;

  const avatarUrl =
    media?.assets?.find((asset) => asset.key === "avatar")?.value ??
    media?.avatar_url ??
    character.avatarUrl;
  const renderUrl =
    media?.assets?.find((asset) => asset.key === "main-raw")?.value ??
    media?.assets?.find((asset) => asset.key === "main")?.value ??
    media?.render_url ??
    character.renderUrl;

  const normalizedEquipment: Record<string, EquipmentSlot & Record<string, unknown>> = {};
  const equipmentItemIds: number[] = [];

  for (const equipped of equipmentData?.equipped_items ?? []) {
    const itemId = equipped.item?.id;
    const rawSlotType = equipped.slot?.type?.toUpperCase() ?? "";
    const slotKey = BLIZZARD_SLOT_TYPE_TO_ID[rawSlotType] ?? rawSlotType;
    if (!itemId || !Number.isInteger(itemId) || itemId <= 0 || !slotKey) {
      continue;
    }

    equipmentItemIds.push(itemId);
    const firstEnchantId = equipped.enchantments?.[0]?.enchantment_id;
    normalizedEquipment[slotKey] = {
      itemId,
      ...(typeof firstEnchantId === "number" ? { enchantId: firstEnchantId } : {}),
      slotType: rawSlotType,
      name: equipped.name,
      quality: equipped.quality?.type ?? equipped.quality?.name,
    };
  }

  const hydratedItems = await hydrateStaticItems(character.region, equipmentItemIds, {
    client,
    store,
  });

  const capturedAt =
    typeof profile.last_login_timestamp === "number" && profile.last_login_timestamp > 0
      ? new Date(profile.last_login_timestamp)
      : now;
  const profileLevel =
    typeof profile.level === "number" && profile.level >= 1
      ? profile.level
      : character.currentLevel;

  const characterKey = `${character.region.toUpperCase()}:${character.firstName}-${character.surname}`;
  const snapshotHash = computeSnapshotHash({
    characterKey,
    reason: "BLIZZARD_HYDRATE",
    ts: Math.floor(capturedAt.getTime() / 1000),
    seq: 0,
    level: profileLevel,
    mapId: 0,
    zone: "",
    equipment: normalizedEquipment,
    talents: null,
  });

  const { inserted: snapshotInserted } = await store.insertBlizzardSnapshot({
    characterId: character.id,
    snapshotHash,
    source: "blizzard_api",
    reason: "BLIZZARD_HYDRATE",
    capturedAt,
    level: profileLevel,
    equipment: normalizedEquipment,
    stats: {
      averageItemLevel: profile.average_item_level ?? null,
      equippedItemLevel: profile.equipped_item_level ?? null,
      achievementPoints: profile.achievement_points ?? null,
      activeSpec: profile.active_spec?.name ?? null,
    },
    bnetExtras: {
      specializations,
      professions,
      reputations,
      achievements,
    },
  });

  const bnetRulesetSlug = profile.ruleset
    ? normalizeRulesetFromBnet(profile.ruleset.slug ?? profile.ruleset.name)
    : undefined;
  const bnetGuildName =
    typeof profile.guild?.name === "string" && profile.guild.name.trim().length > 0
      ? profile.guild.name.trim()
      : undefined;
  const bnetGuildSlug = bnetGuildName ? slugifyGuildName(bnetGuildName) : undefined;

  const updatedCharacter = await store.updateCharacterBnetStatus(character.id, {
    bnetSyncStatus: "synced",
    lastBnetSyncAt: now,
    avatarUrl: avatarUrl ?? null,
    renderUrl: renderUrl ?? null,
    currentLevel: profileLevel,
    ...(bnetRulesetSlug
      ? { rulesetSlug: bnetRulesetSlug, isHardcore: bnetRulesetSlug === "hardcore" }
      : {}),
    ...(bnetGuildName ? { guildName: bnetGuildName, guildSlug: bnetGuildSlug } : {}),
  });

  return {
    status: "synced",
    message: "Battle.net Forever Armory data hydrated.",
    character: updatedCharacter,
    snapshotInserted,
    hydratedItems,
  };
}

/**
 * Calls `/profile/user/wow` with the user's OAuth token to discover Forever characters
 * and mark ownership (`bnetVerifiedOwner = true`).
 */
export async function discoverUserBattleNetCharacters(
  userId: string,
  region: Region,
  userAccessToken: string,
  options?: { client?: BattleNetHydrationClient; store?: BattleNetHydrationStore },
): Promise<{
  discoveredCount: number;
  verifiedCount: number;
  characters: HydratableCharacterRow[];
}> {
  const client = options?.client ?? getSharedBattleNetClient();
  const store = options?.store ?? createDrizzleHydrationStore(getDb());

  const wowProfile = await client.getUserWowProfile(region, userAccessToken);
  const discovered: HydratableCharacterRow[] = [];

  for (const account of wowProfile.wow_accounts ?? []) {
    for (const char of account.characters ?? []) {
      if (!char.name) {
        continue;
      }

      const { firstName, surname, slug } = parseForeverCharacterName(
        char.name,
        char.surname,
        char.character?.href,
      );
      const rulesetSlug = normalizeRulesetFromBnet(
        char.ruleset?.slug ?? char.ruleset?.name,
      );
      const isHardcore = rulesetSlug === "hardcore";
      const classFile = String(char.playable_class?.name ?? "WARRIOR")
        .toUpperCase()
        .replace(/\s+/g, "");
      const raceFile = String(char.playable_race?.name ?? "Human").replace(/\s+/g, "");
      const faction = String(char.faction?.name ?? char.faction?.type ?? "Neutral");
      const currentLevel = typeof char.level === "number" && char.level >= 1 ? char.level : 1;

      const row = await store.upsertDiscoveredCharacter({
        userId,
        region,
        firstName,
        surname,
        slug,
        rulesetSlug,
        isHardcore,
        classFile,
        raceFile,
        faction,
        currentLevel,
      });

      discovered.push(row);
    }
  }

  return {
    discoveredCount: discovered.length,
    verifiedCount: discovered.length,
    characters: discovered,
  };
}
