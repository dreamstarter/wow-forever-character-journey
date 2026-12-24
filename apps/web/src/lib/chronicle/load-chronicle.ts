import { cache } from "react";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getChronicleSharePath } from "@/lib/format/wow";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { buildChronicleAnalytics } from "./analytics";
import { loadCharacterBenchmarks } from "./benchmarks-loader";
import type {
  ChronicleCharacterDto,
  ChronicleEventDto,
  ChronicleScreenshotDto,
  ChronicleSnapshotDto,
  ChronicleWorkspacePayload,
  RosterCharacterSummary,
  SnapshotEquipmentEntry,
  StaticItemDto,
} from "./types";
import { canViewCanonicalChronicle, canViewShareChronicle } from "./visibility";

const UUID_SCHEMA = z.string().uuid();

export type ChronicleLookup =
  | { kind: "canonical"; region: string; slug: string }
  | { kind: "share"; shareId: string };

type DbCharacterRow = typeof schema.characters.$inferSelect;

function serializeCharacter(row: DbCharacterRow): ChronicleCharacterDto {
  return {
    id: row.id,
    shareId: row.shareId,
    region: row.region,
    firstName: row.firstName,
    surname: row.surname,
    slug: row.slug,
    rulesetSlug: row.rulesetSlug,
    isHardcore: row.isHardcore,
    hcStatus: row.hcStatus === "fallen" ? "fallen" : "alive",
    fallenAt: row.fallenAt ? row.fallenAt.toISOString() : null,
    fallenEventId: row.fallenEventId,
    fallenLevel: row.fallenLevel,
    fallenZone: row.fallenZone,
    fallenKiller: row.fallenKiller,
    fallenEpitaph: row.fallenEpitaph,
    classFile: row.classFile,
    raceFile: row.raceFile,
    faction: row.faction,
    currentLevel: row.currentLevel,
    currentMoneyCopper: row.currentMoneyCopper,
    totalPlayedSeconds: row.totalPlayedSeconds,
    isPublic: row.isPublic,
    allowDirectoryListing: row.allowDirectoryListing,
    guildOptIn: row.guildOptIn,
    leaderboardOptIn: row.leaderboardOptIn,
    guildName: row.guildName,
    guildSlug: row.guildSlug,
    guildRank: row.guildRank,
    bnetVerifiedOwner: row.bnetVerifiedOwner,
    avatarUrl: row.avatarUrl,
    renderUrl: row.renderUrl,
    bnetSyncStatus: row.bnetSyncStatus,
    profileTheme:
      row.profileTheme === "parchment" ||
      row.profileTheme === "dark_fantasy" ||
      row.profileTheme === "class_themed"
        ? row.profileTheme
        : "standard",
    lastAddonSyncAt: row.lastAddonSyncAt ? row.lastAddonSyncAt.toISOString() : null,
    lastBnetSyncAt: row.lastBnetSyncAt ? row.lastBnetSyncAt.toISOString() : null,
  };
}

function normalizeEquipmentRecord(raw: Record<string, unknown>): Record<string, SnapshotEquipmentEntry> {
  const result: Record<string, SnapshotEquipmentEntry> = {};
  for (const [slotKey, rawVal] of Object.entries(raw)) {
    if (!rawVal || typeof rawVal !== "object") continue;
    const obj = rawVal as Record<string, unknown>;
    const itemId = typeof obj.itemId === "number" ? obj.itemId : Number(obj.itemId);
    if (!Number.isInteger(itemId) || itemId <= 0) continue;
    const entry: SnapshotEquipmentEntry = { itemId };
    if (typeof obj.enchantId === "number" && Number.isInteger(obj.enchantId)) {
      entry.enchantId = obj.enchantId;
    }
    if (typeof obj.name === "string" && obj.name.trim()) {
      entry.name = obj.name.trim();
    }
    if (typeof obj.quality === "string" && obj.quality.trim()) {
      entry.quality = obj.quality.trim();
    } else if (
      typeof obj.quality === "number" &&
      Number.isInteger(obj.quality) &&
      obj.quality >= 0 &&
      obj.quality <= 5
    ) {
      entry.quality = obj.quality;
    }
    const rawItemLevel =
      typeof obj.itemLevel === "number" ? obj.itemLevel : Number(obj.itemLevel);
    if (Number.isInteger(rawItemLevel) && rawItemLevel > 0) {
      entry.itemLevel = rawItemLevel;
    }
    result[slotKey] = entry;
  }
  return result;
}

const resolveChronicleCharacterCached = cache(
  async (
    kind: ChronicleLookup["kind"],
    regionOrEmpty: string,
    slugOrShareId: string,
    viewerUserId: string | null,
  ): Promise<{ character: ChronicleCharacterDto; isOwner: boolean } | null> => {
    const db = getDb();

    if (kind === "canonical") {
      const region = regionOrEmpty.toLowerCase();
      const slug = slugOrShareId.toLowerCase();

      if (viewerUserId) {
        const [owned] = await db
          .select()
          .from(schema.characters)
          .where(
            and(
              eq(schema.characters.userId, viewerUserId),
              eq(schema.characters.region, region),
              eq(schema.characters.slug, slug),
            ),
          )
          .limit(1);

        if (owned) {
          return { character: serializeCharacter(owned), isOwner: true };
        }
      }

      const [publicCanonical] = await db
        .select()
        .from(schema.characters)
        .where(
          and(
            eq(schema.characters.region, region),
            eq(schema.characters.slug, slug),
            eq(schema.characters.isPublic, true),
            eq(schema.characters.bnetVerifiedOwner, true),
          ),
        )
        .limit(1);

      if (!publicCanonical) {
        return null;
      }

      const access = canViewCanonicalChronicle(publicCanonical, viewerUserId);
      if (!access.allowed) {
        return null;
      }

      return { character: serializeCharacter(publicCanonical), isOwner: access.isOwner };
    }

    if (!UUID_SCHEMA.safeParse(slugOrShareId).success) {
      return null;
    }

    const [byShare] = await db
      .select()
      .from(schema.characters)
      .where(eq(schema.characters.shareId, slugOrShareId))
      .limit(1);

    if (!byShare) {
      return null;
    }

    const access = canViewShareChronicle(byShare, viewerUserId);
    if (!access.allowed) {
      return null;
    }

    return { character: serializeCharacter(byShare), isOwner: access.isOwner };
  },
);

/**
 * Resolves a character for canonical `/c/[region]/[slug]` or share `/c/s/[share_id]` routes
 * while strictly enforcing owner and public visibility invariants.
 * Deduplicated per SSR request via primitive-keyed React `cache()`.
 */
export async function resolveChronicleCharacter({
  lookup,
  viewerUserId,
}: {
  lookup: ChronicleLookup;
  viewerUserId: string | null;
}): Promise<{ character: ChronicleCharacterDto; isOwner: boolean } | null> {
  if (lookup.kind === "canonical") {
    return resolveChronicleCharacterCached(
      "canonical",
      lookup.region.toLowerCase(),
      lookup.slug.toLowerCase(),
      viewerUserId,
    );
  }
  return resolveChronicleCharacterCached("share", "", lookup.shareId, viewerUserId);
}

/**
 * Loads paginated/filtered chronological events and signed screenshot URLs for an authorized character.
 */
export async function loadChronicleTimelineData(
  characterId: string,
  options?: { limit?: number; offset?: number; eventType?: string | null },
): Promise<{
  events: ChronicleEventDto[];
  totalEvents: number;
  screenshots: ChronicleScreenshotDto[];
}> {
  const db = getDb();
  const limit = Math.min(Math.max(options?.limit ?? 1000, 1), 2000);
  const offset = Math.max(options?.offset ?? 0, 0);
  const eventType = options?.eventType?.trim().toUpperCase() || null;

  const eventCondition = eventType
    ? and(
        eq(schema.journeyEvents.characterId, characterId),
        eq(schema.journeyEvents.eventType, eventType),
      )
    : eq(schema.journeyEvents.characterId, characterId);

  const [eventRows, countRows, shotRows] = await Promise.all([
    db
      .select()
      .from(schema.journeyEvents)
      .where(eventCondition)
      .orderBy(asc(schema.journeyEvents.occurredAt), asc(schema.journeyEvents.id))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.journeyEvents)
      .where(eventCondition),
    db
      .select()
      .from(schema.screenshots)
      .where(eq(schema.screenshots.characterId, characterId))
      .orderBy(asc(schema.screenshots.capturedAt)),
  ]);

  const events: ChronicleEventDto[] = eventRows.map((row) => ({
    id: row.id,
    eventHash: row.eventHash,
    eventType: row.eventType,
    occurredAt: row.occurredAt.toISOString(),
    level: row.level,
    playedSeconds: row.playedSeconds,
    moneyCopper: row.moneyCopper,
    mapId: row.mapId,
    coordX: row.coordX !== null ? Number.parseFloat(row.coordX) : null,
    coordY: row.coordY !== null ? Number.parseFloat(row.coordY) : null,
    zoneName: row.zoneName,
    subzoneName: row.subzoneName,
    instanceId: row.instanceId,
    instanceName: row.instanceName,
    payload: row.payload ?? {},
    note: row.note,
  }));

  const admin = shotRows.length > 0 ? createAdminSupabaseClient() : null;
  const screenshots: ChronicleScreenshotDto[] = await Promise.all(
    shotRows.map(async (shot) => {
      let signedUrl: string | null = null;
      if (admin) {
        const { data } = await admin.storage
          .from("screenshots")
          .createSignedUrl(shot.storagePath, 3600);
        signedUrl = data?.signedUrl ?? null;
      }
      return {
        id: shot.id,
        eventId: shot.eventId,
        originalFilename: shot.originalFilename,
        capturedAt: shot.capturedAt.toISOString(),
        width: shot.width,
        height: shot.height,
        caption: shot.caption,
        signedUrl,
      };
    }),
  );

  return {
    events,
    totalEvents: countRows[0]?.count ?? events.length,
    screenshots,
  };
}

/**
 * Loads chronological gear/stat snapshots and enriches referenced item metadata from `static_items`.
 */
export async function loadChronicleSnapshotsData(
  characterId: string,
  extraItemIds: number[] = [],
): Promise<{
  snapshots: ChronicleSnapshotDto[];
  staticItems: Record<number, StaticItemDto>;
}> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.characterSnapshots)
    .where(eq(schema.characterSnapshots.characterId, characterId))
    .orderBy(asc(schema.characterSnapshots.capturedAt), asc(schema.characterSnapshots.level));

  const itemIds = new Set<number>(extraItemIds.filter((id) => Number.isInteger(id) && id > 0));

  const snapshots: ChronicleSnapshotDto[] = rows.map((row) => {
    const equipment = normalizeEquipmentRecord(row.equipment ?? {});
    for (const slot of Object.values(equipment)) {
      itemIds.add(slot.itemId);
    }

    return {
      id: row.id,
      source: row.source,
      reason: row.reason,
      capturedAt: row.capturedAt.toISOString(),
      level: row.level,
      playedSeconds: row.playedSeconds,
      moneyCopper: row.moneyCopper,
      mapId: row.mapId,
      coordX: row.coordX !== null ? Number.parseFloat(row.coordX) : null,
      coordY: row.coordY !== null ? Number.parseFloat(row.coordY) : null,
      zoneName: row.zoneName,
      instanceId: row.instanceId,
      instanceName: row.instanceName,
      equipment,
      talents: (row.talents ?? {}) as ChronicleSnapshotDto["talents"],
      stats: row.stats ?? {},
      bnetExtras: row.bnetExtras ?? {},
    };
  });

  const staticItems: Record<number, StaticItemDto> = {};
  const idList = Array.from(itemIds);
  if (idList.length > 0) {
    const itemRows = await db
      .select()
      .from(schema.staticItems)
      .where(inArray(schema.staticItems.itemId, idList));

    for (const item of itemRows) {
      staticItems[item.itemId] = {
        itemId: item.itemId,
        name: item.name,
        quality: item.quality,
        itemLevel: item.itemLevel,
        inventoryType: item.inventoryType,
        iconUrl: item.iconUrl,
        tooltipData: item.tooltipData ?? {},
      };
    }
  }

  return { snapshots, staticItems };
}

const loadFullChronicleWorkspaceCached = cache(
  async (
    kind: ChronicleLookup["kind"],
    regionOrEmpty: string,
    slugOrShareId: string,
    viewerUserId: string | null,
  ): Promise<ChronicleWorkspacePayload | null> => {
    const resolved = await resolveChronicleCharacterCached(
      kind,
      regionOrEmpty,
      slugOrShareId,
      viewerUserId,
    );
    if (!resolved) {
      return null;
    }

    const timeline = await loadChronicleTimelineData(resolved.character.id, { limit: 1500 });

    const lootItemIds: number[] = [];
    for (const ev of timeline.events) {
      if (ev.eventType === "LOOT") {
        const rawId = ev.payload?.itemId;
        if (typeof rawId === "number" && Number.isInteger(rawId) && rawId > 0) {
          lootItemIds.push(rawId);
        }
      }
    }

    const snapshotData = await loadChronicleSnapshotsData(resolved.character.id, lootItemIds);
    const analytics = buildChronicleAnalytics(
      timeline.events.map((ev) => ({
        eventType: ev.eventType,
        occurredAt: ev.occurredAt,
        level: ev.level,
        playedSeconds: ev.playedSeconds,
        moneyCopper: ev.moneyCopper,
        zoneName: ev.zoneName,
        instanceName: ev.instanceName,
        payload: ev.payload,
      })),
      snapshotData.snapshots.map((snap) => ({
        capturedAt: snap.capturedAt,
        level: snap.level,
        playedSeconds: snap.playedSeconds,
        moneyCopper: snap.moneyCopper,
        zoneName: snap.zoneName,
      })),
    );

    const benchmarks = await loadCharacterBenchmarks({
      rulesetSlug: resolved.character.rulesetSlug,
      classFile: resolved.character.classFile,
      isHardcore: resolved.character.isHardcore,
      currentLevel: resolved.character.currentLevel,
      totalPlayedSeconds: resolved.character.totalPlayedSeconds,
      zones: analytics.zoneBreakdown.map((z) => z.zone),
    }).catch(() => undefined);

    return {
      character: resolved.character,
      isOwner: resolved.isOwner,
      canonicalAllowed: resolved.character.isPublic && resolved.character.bnetVerifiedOwner,
      sharePath: getChronicleSharePath(resolved.character),
      events: timeline.events,
      totalEvents: timeline.totalEvents,
      screenshots: timeline.screenshots,
      snapshots: snapshotData.snapshots,
      staticItems: snapshotData.staticItems,
      analytics,
      ...(benchmarks ? { benchmarks } : {}),
    };
  },
);

/**
 * Loads the complete Chronicle Workspace payload for SSR pages (`/c/[region]/[slug]` & `/c/s/[share_id]`).
 * Deduplicated per SSR request via primitive-keyed React `cache()`.
 */
export async function loadFullChronicleWorkspace({
  lookup,
  viewerUserId,
}: {
  lookup: ChronicleLookup;
  viewerUserId: string | null;
}): Promise<ChronicleWorkspacePayload | null> {
  if (lookup.kind === "canonical") {
    return loadFullChronicleWorkspaceCached(
      "canonical",
      lookup.region.toLowerCase(),
      lookup.slug.toLowerCase(),
      viewerUserId,
    );
  }
  return loadFullChronicleWorkspaceCached("share", "", lookup.shareId, viewerUserId);
}

export async function enrichRosterRows(rows: DbCharacterRow[]): Promise<RosterCharacterSummary[]> {
  if (rows.length === 0) {
    return [];
  }

  const db = getDb();
  const charIds = rows.map((c) => c.id);

  const [evRows, snapRows, shotRows, lastZoneRows] = await Promise.all([
    db
      .select({
        characterId: schema.journeyEvents.characterId,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.journeyEvents)
      .where(inArray(schema.journeyEvents.characterId, charIds))
      .groupBy(schema.journeyEvents.characterId),
    db
      .select({
        characterId: schema.characterSnapshots.characterId,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.characterSnapshots)
      .where(inArray(schema.characterSnapshots.characterId, charIds))
      .groupBy(schema.characterSnapshots.characterId),
    db
      .select({
        characterId: schema.screenshots.characterId,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.screenshots)
      .where(inArray(schema.screenshots.characterId, charIds))
      .groupBy(schema.screenshots.characterId),
    db
      .selectDistinctOn([schema.journeyEvents.characterId], {
        characterId: schema.journeyEvents.characterId,
        zoneName: schema.journeyEvents.zoneName,
      })
      .from(schema.journeyEvents)
      .where(
        and(
          inArray(schema.journeyEvents.characterId, charIds),
          sql`${schema.journeyEvents.zoneName} IS NOT NULL`,
        ),
      )
      .orderBy(schema.journeyEvents.characterId, desc(schema.journeyEvents.occurredAt)),
  ]);

  const eventCounts = new Map(evRows.map((r) => [r.characterId, r.count]));
  const snapshotCounts = new Map(snapRows.map((r) => [r.characterId, r.count]));
  const screenshotCounts = new Map(shotRows.map((r) => [r.characterId, r.count]));
  const lastZoneMap = new Map(lastZoneRows.map((r) => [r.characterId, r.zoneName]));

  return rows.map((c) => ({
    id: c.id,
    shareId: c.shareId,
    region: c.region,
    firstName: c.firstName,
    surname: c.surname,
    slug: c.slug,
    rulesetSlug: c.rulesetSlug,
    isHardcore: c.isHardcore,
    hcStatus: c.hcStatus === "fallen" ? "fallen" : "alive",
    fallenLevel: c.fallenLevel,
    fallenZone: c.fallenZone,
    fallenKiller: c.fallenKiller,
    fallenEpitaph: c.fallenEpitaph,
    classFile: c.classFile,
    raceFile: c.raceFile,
    faction: c.faction,
    currentLevel: c.currentLevel,
    currentMoneyCopper: c.currentMoneyCopper,
    totalPlayedSeconds: c.totalPlayedSeconds,
    isPublic: c.isPublic,
    allowDirectoryListing: c.allowDirectoryListing,
    guildOptIn: c.guildOptIn,
    leaderboardOptIn: c.leaderboardOptIn,
    guildName: c.guildName,
    guildSlug: c.guildSlug,
    guildRank: c.guildRank,
    bnetVerifiedOwner: c.bnetVerifiedOwner,
    avatarUrl: c.avatarUrl,
    renderUrl: c.renderUrl,
    bnetSyncStatus: c.bnetSyncStatus,
    lastZone: lastZoneMap.get(c.id) ?? c.fallenZone ?? null,
    lastAddonSyncAt: c.lastAddonSyncAt ? c.lastAddonSyncAt.toISOString() : null,
    lastBnetSyncAt: c.lastBnetSyncAt ? c.lastBnetSyncAt.toISOString() : null,
    counts: {
      events: eventCounts.get(c.id) ?? 0,
      snapshots: snapshotCounts.get(c.id) ?? 0,
      screenshots: screenshotCounts.get(c.id) ?? 0,
    },
  }));
}

export async function loadOwnedRosterCharacters(userId: string): Promise<RosterCharacterSummary[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.characters)
    .where(eq(schema.characters.userId, userId))
    .orderBy(
      desc(schema.characters.lastAddonSyncAt),
      desc(schema.characters.currentLevel),
      asc(schema.characters.firstName),
    );

  return enrichRosterRows(rows);
}

export async function loadPublicShowcaseCharacters(limit = 6): Promise<RosterCharacterSummary[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.characters)
    .where(
      and(
        eq(schema.characters.isPublic, true),
        eq(schema.characters.allowDirectoryListing, true),
      ),
    )
    .orderBy(desc(schema.characters.currentLevel), desc(schema.characters.lastAddonSyncAt))
    .limit(limit);

  return enrichRosterRows(rows);
}
