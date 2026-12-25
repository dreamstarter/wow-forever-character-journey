import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { publicDirectoryCharacterWhere } from "@/lib/chronicle/predicates";
import { computeSurvivalLuckIndex } from "@/lib/chronicle/survival-reel";
import { getChronicleSharePath } from "@/lib/format/wow";
import { signScreenshotPaths } from "@/lib/supabase/storage";

export interface FallenEntryDto {
  id: string;
  shareId: string;
  region: string;
  firstName: string;
  surname: string;
  slug: string;
  classFile: string;
  raceFile: string;
  faction: string;
  fallenAt: string | null;
  fallenLevel: number | null;
  fallenZone: string | null;
  fallenKiller: string | null;
  fallenEpitaph: string | null;
  currentLevel: number;
  totalPlayedSeconds: number;
  isPublic: boolean;
  bnetVerifiedOwner: boolean;
  avatarUrl: string | null;
  chroniclePath: string;
  deathScreenshotUrl: string | null;
  deathCaption: string | null;
  closeCallsCount: number;
  survivalLuckIndex: number | null;
}

export async function loadHallOfTheFallen(params: {
  viewerUserId: string | null;
  scope?: string;
  sort?: string;
  limit?: number;
  offset?: number;
}): Promise<FallenEntryDto[]> {
  const scope = params.scope ?? "all";
  const sort = params.sort ?? "date";
  const limit = Math.min(Math.max(params.limit ?? 24, 1), 50);
  const offset = Math.max(params.offset ?? 0, 0);

  if (scope === "mine" && !params.viewerUserId) {
    return [];
  }

  const db = getDb();
  const publicPredicate = publicDirectoryCharacterWhere();
  let visibilityPredicate = publicPredicate;
  if (scope === "mine" && params.viewerUserId) {
    visibilityPredicate = eq(schema.characters.userId, params.viewerUserId);
  } else if (scope === "all" && params.viewerUserId) {
    visibilityPredicate = or(publicPredicate, eq(schema.characters.userId, params.viewerUserId))!;
  }

  const orderClauses =
    sort === "level"
      ? [
          sql`${schema.characters.fallenLevel} DESC NULLS LAST`,
          desc(schema.characters.currentLevel),
          sql`${schema.characters.fallenAt} DESC NULLS LAST`,
        ]
      : sort === "played"
        ? [
            desc(schema.characters.totalPlayedSeconds),
            sql`${schema.characters.fallenAt} DESC NULLS LAST`,
          ]
        : [
            sql`${schema.characters.fallenAt} DESC NULLS LAST`,
            desc(schema.characters.createdAt),
          ];

  const fallenRows = await db
    .select({
      id: schema.characters.id,
      shareId: schema.characters.shareId,
      region: schema.characters.region,
      firstName: schema.characters.firstName,
      surname: schema.characters.surname,
      slug: schema.characters.slug,
      classFile: schema.characters.classFile,
      raceFile: schema.characters.raceFile,
      faction: schema.characters.faction,
      fallenAt: schema.characters.fallenAt,
      fallenEventId: schema.characters.fallenEventId,
      fallenLevel: schema.characters.fallenLevel,
      fallenZone: schema.characters.fallenZone,
      fallenKiller: schema.characters.fallenKiller,
      fallenEpitaph: schema.characters.fallenEpitaph,
      currentLevel: schema.characters.currentLevel,
      totalPlayedSeconds: schema.characters.totalPlayedSeconds,
      isPublic: schema.characters.isPublic,
      bnetVerifiedOwner: schema.characters.bnetVerifiedOwner,
      avatarUrl: schema.characters.avatarUrl,
    })
    .from(schema.characters)
    .where(
      and(
        eq(schema.characters.isHardcore, true),
        eq(schema.characters.hcStatus, "fallen"),
        visibilityPredicate,
      ),
    )
    .orderBy(...orderClauses)
    .limit(limit)
    .offset(offset);

  const eventIds = fallenRows
    .map((row) => row.fallenEventId)
    .filter((id): id is string => Boolean(id));

  const screenshotByEventId = new Map<string, { storagePath: string; caption: string | null }>();
  if (eventIds.length > 0) {
    const shots = await db
      .select({
        eventId: schema.screenshots.eventId,
        storagePath: schema.screenshots.storagePath,
        caption: schema.screenshots.caption,
      })
      .from(schema.screenshots)
      .where(inArray(schema.screenshots.eventId, eventIds));

    for (const shot of shots) {
      if (shot.eventId && !screenshotByEventId.has(shot.eventId)) {
        screenshotByEventId.set(shot.eventId, {
          storagePath: shot.storagePath,
          caption: shot.caption,
        });
      }
    }
  }

  const signedUrls = await signScreenshotPaths(
    Array.from(screenshotByEventId.values()).map((s) => s.storagePath),
    3600,
  );

  const fallenIds = fallenRows.map((row) => row.id);
  const closeCallByCharId = new Map<string, { count: number; minHpPct: number | null }>();
  if (fallenIds.length > 0) {
    const ccRows = await db
      .select({
        characterId: schema.journeyEvents.characterId,
        count: sql<number>`count(*)::int`,
        minHpPct: sql<number | null>`MIN(CASE WHEN (${schema.journeyEvents.payload}->>'hpPct') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (${schema.journeyEvents.payload}->>'hpPct')::numeric ELSE NULL END)::float`,
      })
      .from(schema.journeyEvents)
      .where(
        and(
          inArray(schema.journeyEvents.characterId, fallenIds),
          eq(schema.journeyEvents.eventType, "CLOSE_CALL"),
        ),
      )
      .groupBy(schema.journeyEvents.characterId)
      .catch(() => []);

    for (const r of ccRows) {
      closeCallByCharId.set(r.characterId, {
        count: r.count,
        minHpPct: r.minHpPct !== null && Number.isFinite(r.minHpPct) ? r.minHpPct : null,
      });
    }
  }

  return fallenRows.map((row) => {
    const shotMeta = row.fallenEventId ? screenshotByEventId.get(row.fallenEventId) : undefined;
    const ccStats = closeCallByCharId.get(row.id);
    const closeCallsCount = ccStats?.count ?? 0;
    const luckStubs =
      closeCallsCount > 0
        ? Array.from({ length: closeCallsCount }, (_, idx) => ({
            hpPct: idx === 0 ? (ccStats?.minHpPct ?? 12) : 12,
          }))
        : [];
    const survivalLuckIndex = computeSurvivalLuckIndex({
      closeCalls: luckStubs,
      currentLevel: row.fallenLevel ?? row.currentLevel,
      isHardcore: true,
      hcStatus: "fallen",
    });

    return {
      id: row.id,
      shareId: row.shareId,
      region: row.region,
      firstName: row.firstName,
      surname: row.surname,
      slug: row.slug,
      classFile: row.classFile,
      raceFile: row.raceFile,
      faction: row.faction,
      fallenAt: row.fallenAt ? row.fallenAt.toISOString() : null,
      fallenLevel: row.fallenLevel,
      fallenZone: row.fallenZone,
      fallenKiller: row.fallenKiller,
      fallenEpitaph: row.fallenEpitaph,
      currentLevel: row.currentLevel,
      totalPlayedSeconds: row.totalPlayedSeconds,
      isPublic: row.isPublic,
      bnetVerifiedOwner: row.bnetVerifiedOwner,
      avatarUrl: row.avatarUrl,
      chroniclePath: getChronicleSharePath(row),
      deathScreenshotUrl: shotMeta ? (signedUrls.get(shotMeta.storagePath) ?? null) : null,
      deathCaption: shotMeta?.caption ?? null,
      closeCallsCount,
      survivalLuckIndex,
    };
  });
}
