import { cache } from "react";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { parseProfileTheme } from "@/lib/billing/constants";
import { evaluateEntitlements, hasPaidKeepsakeForCharacter } from "@/lib/billing/entitlements";
import { getChronicleSharePath } from "@/lib/format/wow";
import { signScreenshotPaths } from "@/lib/supabase/storage";
import {
  extractFlightPaths,
  extractHearthChapters,
  extractSkillMilestones,
  rollupDuelStats,
  rollupNemesisLedger,
} from "@hearth-and-trail/shared/canonical";
import { buildChronicleAnalytics } from "./analytics";
import { loadCharacterBenchmarks } from "./benchmarks-loader";
import { loadCollectionRarityMap, makeCollectionRarityKey } from "./collection-rarity";
import { publicDirectoryCharacterWhere } from "./predicates";
import { computeSurvivalLuckIndex, extractCloseCallEntries } from "./survival-reel";
import type {
  ChronicleBreadcrumbDto,
  ChronicleCharacterDto,
  ChronicleCloseCallSummary,
  ChronicleEventDto,
  ChronicleExtrasPayload,
  ChronicleScreenshotDto,
  ChronicleSnapshotDto,
  ChronicleTrailMeta,
  ChronicleTrophyItem,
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

export function serializeCharacter(row: DbCharacterRow): ChronicleCharacterDto {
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
    profileTheme: parseProfileTheme(row.profileTheme),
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
  ): Promise<{ character: ChronicleCharacterDto; isOwner: boolean; ownerUserId: string } | null> => {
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
          return { character: serializeCharacter(owned), isOwner: true, ownerUserId: owned.userId };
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

      return {
        character: serializeCharacter(publicCanonical),
        isOwner: access.isOwner,
        ownerUserId: publicCanonical.userId,
      };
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

    return {
      character: serializeCharacter(byShare),
      isOwner: access.isOwner,
      ownerUserId: byShare.userId,
    };
  },
);

/**
 * Checks whether the character owner has Solo Pro OR a paid Keepsake for this character.
 */
async function checkCharacterWave4AUnlock(
  ownerUserId: string,
  characterId: string,
): Promise<boolean> {
  try {
    const db = getDb();
    const [profileRows, paidKeepsake] = await Promise.all([
      db
        .select({
          planTier: schema.profiles.planTier,
          subscriptionStatus: schema.profiles.subscriptionStatus,
          subscriptionCurrentPeriodEnd: schema.profiles.subscriptionCurrentPeriodEnd,
        })
        .from(schema.profiles)
        .where(eq(schema.profiles.id, ownerUserId))
        .limit(1),
      hasPaidKeepsakeForCharacter(ownerUserId, characterId).catch(() => false),
    ]);

    if (paidKeepsake) {
      return true;
    }

    const profile = profileRows[0];
    if (!profile) {
      return false;
    }

    const evaluated = evaluateEntitlements({
      planTier: profile.planTier,
      subscriptionStatus: profile.subscriptionStatus,
      currentPeriodEnd: profile.subscriptionCurrentPeriodEnd,
      activeCharacters: 0,
      cloudScreenshots: 0,
    });
    return evaluated.isSoloPro;
  } catch {
    return false;
  }
}

async function loadCharacterBreadcrumbs(
  characterId: string,
  includeRows: boolean,
): Promise<{ totalBreadcrumbs: number; breadcrumbs: ChronicleBreadcrumbDto[] }> {
  try {
    const db = getDb();
    const [countRows, rows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.characterBreadcrumbs)
        .where(eq(schema.characterBreadcrumbs.characterId, characterId)),
      includeRows
        ? db
            .select()
            .from(schema.characterBreadcrumbs)
            .where(eq(schema.characterBreadcrumbs.characterId, characterId))
            .orderBy(asc(schema.characterBreadcrumbs.recordedAt))
            .limit(2500)
        : Promise.resolve([]),
    ]);

    const totalBreadcrumbs = countRows[0]?.count ?? rows.length;
    const breadcrumbs: ChronicleBreadcrumbDto[] = rows.map((row) => ({
      mapId: row.mapId,
      x: Number.parseFloat(row.coordX),
      y: Number.parseFloat(row.coordY),
      recordedAt: row.recordedAt.toISOString(),
      level: row.level,
    }));

    return { totalBreadcrumbs, breadcrumbs };
  } catch {
    return { totalBreadcrumbs: 0, breadcrumbs: [] };
  }
}

async function loadChronicleExtras(
  characterId: string,
  events: ChronicleEventDto[],
  unlocked: boolean,
): Promise<ChronicleExtrasPayload> {
  const db = getDb();

  const [collectionRows, duelRows] = await Promise.all([
    db
      .select()
      .from(schema.characterCollections)
      .where(eq(schema.characterCollections.characterId, characterId))
      .orderBy(desc(schema.characterCollections.earnedAt), asc(schema.characterCollections.name))
      .catch(() => []),
    db
      .select()
      .from(schema.characterDuels)
      .where(eq(schema.characterDuels.characterId, characterId))
      .orderBy(desc(schema.characterDuels.occurredAt))
      .catch(() => []),
  ]);

  const hearthChapters = extractHearthChapters(events);
  const skillMilestones = extractSkillMilestones(events);
  const nemesisSummary = rollupNemesisLedger(events);
  const rawFlights = extractFlightPaths(events);

  // Use character_duels table when populated, else gracefully fall back to DUEL_RESULT events
  const duelRecords =
    duelRows.length > 0
      ? duelRows.map((d) => ({
          outcome: (d.outcome === "loss" ? "loss" : "win") as "win" | "loss",
          opponentName: d.opponentName,
          opponentClass: d.opponentClass,
          opponentLevel: d.opponentLevel,
          reason: d.reason,
          zoneName: d.zoneName,
          occurredAt: d.occurredAt.toISOString(),
        }))
      : events
          .filter((ev) => ev.eventType === "DUEL_RESULT")
          .map((ev) => {
            const p = ev.payload ?? {};
            return {
              outcome: (p.outcome === "loss" ? "loss" : "win") as "win" | "loss",
              opponentName:
                typeof p.opponentName === "string" && p.opponentName.trim()
                  ? p.opponentName.trim()
                  : "Challenger",
              opponentClass: typeof p.opponentClass === "string" ? p.opponentClass : null,
              opponentLevel: typeof p.opponentLevel === "number" ? p.opponentLevel : null,
              reason: typeof p.reason === "string" ? p.reason : null,
              zoneName: ev.zoneName,
              occurredAt: ev.occurredAt,
            };
          });

  const rawDuels = rollupDuelStats(duelRecords);

  // Build Trophy list from character_collections, falling back to COLLECTION_EARNED events
  const trophyMap = new Map<string, Omit<ChronicleTrophyItem, "rarityPct">>();
  for (const row of collectionRows) {
    const kind =
      row.kind === "mount" || row.kind === "pet" || row.kind === "title" ? row.kind : "mount";
    trophyMap.set(makeCollectionRarityKey(kind, row.collectionId), {
      kind,
      collectionId: row.collectionId,
      name: row.name,
      iconFileId: row.iconFileId,
      earnedAt: row.earnedAt ? row.earnedAt.toISOString() : null,
      earnedLevel: row.earnedLevel,
      earnedZone: row.earnedZone,
    });
  }
  for (const ev of events) {
    if (ev.eventType !== "COLLECTION_EARNED") continue;
    const p = ev.payload ?? {};
    const rawKind = typeof p.kind === "string" ? p.kind : "";
    const colId = typeof p.collectionId === "number" ? p.collectionId : null;
    const name = typeof p.name === "string" ? p.name.trim() : "";
    if ((rawKind === "mount" || rawKind === "pet" || rawKind === "title") && colId !== null && name) {
      const key = makeCollectionRarityKey(rawKind, colId);
      const existing = trophyMap.get(key);
      if (!existing) {
        trophyMap.set(key, {
          kind: rawKind,
          collectionId: colId,
          name,
          iconFileId: typeof p.iconFileId === "number" ? p.iconFileId : null,
          earnedAt: ev.occurredAt,
          earnedLevel: ev.level,
          earnedZone: ev.zoneName ?? ev.instanceName ?? null,
        });
      }
    }
  }

  const baseTrophies = Array.from(trophyMap.values());
  const rarityMap = unlocked
    ? await loadCollectionRarityMap(
        baseTrophies.map((t) => ({ kind: t.kind, collectionId: t.collectionId })),
      )
    : new Map<string, number>();

  const trophyItems: ChronicleTrophyItem[] = baseTrophies.map((t) => ({
    ...t,
    rarityPct: unlocked ? (rarityMap.get(makeCollectionRarityKey(t.kind, t.collectionId)) ?? null) : null,
  }));

  let mountsCount = 0;
  let petsCount = 0;
  let titlesCount = 0;
  for (const t of trophyItems) {
    if (t.kind === "mount") mountsCount += 1;
    else if (t.kind === "pet") petsCount += 1;
    else titlesCount += 1;
  }

  return {
    hearthChapters,
    skillMilestones,
    nemesisSummary,
    duelSummary: {
      ...rawDuels,
      unlocked,
      classMatchups: unlocked ? rawDuels.classMatchups : [],
    },
    trophies: {
      unlocked,
      mountsCount,
      petsCount,
      titlesCount,
      items: trophyItems,
    },
    flightSummary: {
      ...rawFlights,
      unlocked,
      flights: unlocked ? rawFlights.flights : [],
    },
  };
}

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
  const resolved =
    lookup.kind === "canonical"
      ? await resolveChronicleCharacterCached(
          "canonical",
          lookup.region.toLowerCase(),
          lookup.slug.toLowerCase(),
          viewerUserId,
        )
      : await resolveChronicleCharacterCached("share", "", lookup.shareId, viewerUserId);

  if (!resolved) {
    return null;
  }
  return { character: resolved.character, isOwner: resolved.isOwner };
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

  const signedUrls = await signScreenshotPaths(
    shotRows.map((shot) => shot.storagePath),
    3600,
  );
  const screenshots: ChronicleScreenshotDto[] = shotRows.map((shot) => ({
    id: shot.id,
    eventId: shot.eventId,
    originalFilename: shot.originalFilename,
    capturedAt: shot.capturedAt.toISOString(),
    width: shot.width,
    height: shot.height,
    caption: shot.caption,
    signedUrl: signedUrls.get(shot.storagePath) ?? null,
  }));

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

  const staticItems = await loadStaticItemsMap(itemIds);
  return { snapshots, staticItems };
}

export async function loadStaticItemsMap(
  itemIds: Iterable<number>,
): Promise<Record<number, StaticItemDto>> {
  const idList = Array.from(new Set(itemIds));
  const staticItems: Record<number, StaticItemDto> = {};
  if (idList.length === 0) {
    return staticItems;
  }

  const db = getDb();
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

  return staticItems;
}

const loadFullChronicleWorkspaceCached = cache(
  async (
    kind: ChronicleLookup["kind"],
    regionOrEmpty: string,
    slugOrShareId: string,
    viewerUserId: string | null,
    includeLockedForPoster: boolean,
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

    const [timeline, hasWave4AUnlock] = await Promise.all([
      loadChronicleTimelineData(resolved.character.id, { limit: 1500 }),
      includeLockedForPoster
        ? Promise.resolve(true)
        : checkCharacterWave4AUnlock(resolved.ownerUserId, resolved.character.id),
    ]);

    const wave4AUnlocked = hasWave4AUnlock || includeLockedForPoster;
    const [breadcrumbData, extras] = await Promise.all([
      loadCharacterBreadcrumbs(resolved.character.id, wave4AUnlocked),
      loadChronicleExtras(resolved.character.id, timeline.events, wave4AUnlocked),
    ]);

    const closeCallEntries = extractCloseCallEntries(timeline.events, timeline.screenshots);
    const closeCallSummary: ChronicleCloseCallSummary = wave4AUnlocked
      ? {
          totalCount: closeCallEntries.length,
          unlocked: true,
          lowestHpPct: closeCallEntries[0]?.hpPct ?? null,
          survivalLuckIndex: computeSurvivalLuckIndex({
            closeCalls: closeCallEntries,
            currentLevel: resolved.character.currentLevel,
            isHardcore: resolved.character.isHardcore,
            hcStatus: resolved.character.hcStatus,
          }),
        }
      : {
          totalCount: closeCallEntries.length,
          unlocked: false,
          lowestHpPct: null,
          survivalLuckIndex: null,
        };

    const trailMeta: ChronicleTrailMeta = {
      totalBreadcrumbs: breadcrumbData.totalBreadcrumbs,
      unlocked: wave4AUnlocked,
    };

    const exposedEvents = timeline.events.filter((ev) => {
      if (!resolved.isOwner && (ev.eventType === "AH_TRANSACTION" || ev.eventType === "CONSUMABLE_SPEND")) {
        return false;
      }
      if (!wave4AUnlocked && ev.eventType === "CLOSE_CALL") {
        return false;
      }
      return true;
    });

    const lootItemIds: number[] = [];
    for (const ev of exposedEvents) {
      if (ev.eventType === "LOOT") {
        const rawId = ev.payload?.itemId;
        if (typeof rawId === "number" && Number.isInteger(rawId) && rawId > 0) {
          lootItemIds.push(rawId);
        }
      }
    }

    const snapshotData = await loadChronicleSnapshotsData(resolved.character.id, lootItemIds);
    const analytics = buildChronicleAnalytics(
      exposedEvents.map((ev) => ({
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
      events: exposedEvents,
      totalEvents:
        wave4AUnlocked && resolved.isOwner ? timeline.totalEvents : exposedEvents.length,
      screenshots: timeline.screenshots,
      snapshots: snapshotData.snapshots,
      staticItems: snapshotData.staticItems,
      analytics,
      ...(benchmarks ? { benchmarks } : {}),
      breadcrumbs: wave4AUnlocked ? breadcrumbData.breadcrumbs : [],
      trailMeta,
      closeCallSummary,
      extras,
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
  includeLockedForPoster = false,
}: {
  lookup: ChronicleLookup;
  viewerUserId: string | null;
  includeLockedForPoster?: boolean;
}): Promise<ChronicleWorkspacePayload | null> {
  if (lookup.kind === "canonical") {
    return loadFullChronicleWorkspaceCached(
      "canonical",
      lookup.region.toLowerCase(),
      lookup.slug.toLowerCase(),
      viewerUserId,
      includeLockedForPoster,
    );
  }
  return loadFullChronicleWorkspaceCached(
    "share",
    "",
    lookup.shareId,
    viewerUserId,
    includeLockedForPoster,
  );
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
      desc(schema.characters.currentLevel),
      desc(schema.characters.totalPlayedSeconds),
      asc(schema.characters.firstName),
    );

  return enrichRosterRows(rows);
}

export async function loadPublicShowcaseCharacters(limit = 6): Promise<RosterCharacterSummary[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.characters)
    .where(publicDirectoryCharacterWhere())
    .orderBy(desc(schema.characters.currentLevel), desc(schema.characters.lastAddonSyncAt))
    .limit(limit);

  return enrichRosterRows(rows);
}
