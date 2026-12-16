import { and, asc, desc, eq, inArray, isNotNull, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { formatClassName, getRulesetBadge } from "@/lib/format/wow";
import { buildLevelingCurve } from "./analytics";
import {
  buildHardcoreSurvivalBenchmark,
  buildLevelingCohortBenchmark,
  buildZoneLethalityBenchmark,
  COHORT_MIN_SAMPLE_SIZE,
  type ChronicleBenchmarks,
  type HardcoreSurvivalBenchmark,
  type LevelingCohortBenchmark,
  type ZoneLethalityBenchmark,
} from "./benchmarks";

const MAX_COHORT_CHARACTERS = 250;

function formatCohortScopeLabel(
  rulesetSlug: string | null,
  classFile: string | null,
): string {
  const rulesetLabel = rulesetSlug ? getRulesetBadge(rulesetSlug).label : "All Rulesets";
  const classLabel = classFile ? `${formatClassName(classFile)}s` : "All Classes";
  return `${rulesetLabel} • ${classLabel}`;
}

async function queryCohortLevelingBenchmark(params: {
  rulesetSlug: string | null;
  classFile: string | null;
}): Promise<LevelingCohortBenchmark> {
  const db = getDb();
  const scopeLabel = formatCohortScopeLabel(params.rulesetSlug, params.classFile);

  const filters: SQL[] = [
    eq(schema.characters.isPublic, true),
    eq(schema.characters.allowDirectoryListing, true),
  ];
  if (params.rulesetSlug) {
    filters.push(eq(schema.characters.rulesetSlug, params.rulesetSlug));
  }
  if (params.classFile) {
    filters.push(eq(schema.characters.classFile, params.classFile));
  }

  const publicChars = await db
    .select({ id: schema.characters.id })
    .from(schema.characters)
    .where(and(...filters))
    .orderBy(desc(schema.characters.currentLevel), desc(schema.characters.totalPlayedSeconds))
    .limit(MAX_COHORT_CHARACTERS);

  if (publicChars.length < COHORT_MIN_SAMPLE_SIZE) {
    return buildLevelingCohortBenchmark({
      scopeLabel,
      rulesetSlug: params.rulesetSlug,
      classFile: params.classFile,
      characterCurves: publicChars.map((c) => ({ characterId: c.id, points: [] })),
    });
  }

  const charIds = publicChars.map((c) => c.id);

  const [levelUpEvents, timedSnapshots] = await Promise.all([
    db
      .select({
        characterId: schema.journeyEvents.characterId,
        occurredAt: schema.journeyEvents.occurredAt,
        level: schema.journeyEvents.level,
        playedSeconds: schema.journeyEvents.playedSeconds,
        zoneName: schema.journeyEvents.zoneName,
      })
      .from(schema.journeyEvents)
      .where(
        and(
          inArray(schema.journeyEvents.characterId, charIds),
          eq(schema.journeyEvents.eventType, "LEVEL_UP"),
          isNotNull(schema.journeyEvents.playedSeconds),
        ),
      )
      .orderBy(asc(schema.journeyEvents.level), asc(schema.journeyEvents.occurredAt)),
    db
      .select({
        characterId: schema.characterSnapshots.characterId,
        capturedAt: schema.characterSnapshots.capturedAt,
        level: schema.characterSnapshots.level,
        playedSeconds: schema.characterSnapshots.playedSeconds,
        zoneName: schema.characterSnapshots.zoneName,
      })
      .from(schema.characterSnapshots)
      .where(
        and(
          inArray(schema.characterSnapshots.characterId, charIds),
          isNotNull(schema.characterSnapshots.playedSeconds),
        ),
      )
      .orderBy(asc(schema.characterSnapshots.level), asc(schema.characterSnapshots.capturedAt)),
  ]);

  const eventsByChar = new Map<string, Parameters<typeof buildLevelingCurve>[0]>();
  const snapsByChar = new Map<string, Parameters<typeof buildLevelingCurve>[1]>();
  for (const id of charIds) {
    eventsByChar.set(id, []);
    snapsByChar.set(id, []);
  }

  for (const ev of levelUpEvents) {
    eventsByChar.get(ev.characterId)?.push({
      eventType: "LEVEL_UP",
      occurredAt: ev.occurredAt.toISOString(),
      level: ev.level,
      playedSeconds: ev.playedSeconds,
      moneyCopper: null,
      zoneName: ev.zoneName,
    });
  }

  for (const snap of timedSnapshots) {
    snapsByChar.get(snap.characterId)?.push({
      capturedAt: snap.capturedAt.toISOString(),
      level: snap.level,
      playedSeconds: snap.playedSeconds,
      moneyCopper: null,
      zoneName: snap.zoneName,
    });
  }

  const characterCurves = charIds
    .map((id) => {
      const curve = buildLevelingCurve(
        eventsByChar.get(id) ?? [],
        snapsByChar.get(id) ?? [],
      );
      return {
        characterId: id,
        points: curve.map((pt) => ({ level: pt.level, playedHours: pt.playedHours })),
      };
    })
    .filter((c) => c.points.length > 0);

  return buildLevelingCohortBenchmark({
    scopeLabel,
    rulesetSlug: params.rulesetSlug,
    classFile: params.classFile,
    characterCurves,
  });
}

async function queryPublicZoneLethality(zones: string[]): Promise<ZoneLethalityBenchmark> {
  const cleanZones = Array.from(
    new Set(zones.map((z) => z.trim()).filter((z) => z.length > 0)),
  ).slice(0, 20);

  if (cleanZones.length === 0) {
    return buildZoneLethalityBenchmark([]);
  }

  const db = getDb();
  const rows = await db
    .select({
      zone: schema.journeyEvents.zoneName,
      visitors: sql<number>`count(distinct ${schema.journeyEvents.characterId})::int`,
      totalDeaths: sql<number>`count(*) filter (where ${schema.journeyEvents.eventType} = 'DEATH')::int`,
    })
    .from(schema.journeyEvents)
    .innerJoin(
      schema.characters,
      eq(schema.journeyEvents.characterId, schema.characters.id),
    )
    .where(
      and(
        eq(schema.characters.isPublic, true),
        eq(schema.characters.allowDirectoryListing, true),
        inArray(schema.journeyEvents.zoneName, cleanZones),
      ),
    )
    .groupBy(schema.journeyEvents.zoneName);

  return buildZoneLethalityBenchmark(
    rows
      .filter((r): r is { zone: string; visitors: number; totalDeaths: number } => Boolean(r.zone))
      .map((r) => ({
        zone: r.zone,
        visitors: Number(r.visitors ?? 0),
        totalDeaths: Number(r.totalDeaths ?? 0),
      })),
  );
}

/**
 * Loads privacy-safe (`is_public = true` + `k >= 5`) Hardcore survival milestones & percentiles.
 */
export async function loadHardcoreCohortOverview(target?: {
  currentLevel: number;
  totalPlayedSeconds: number;
}): Promise<HardcoreSurvivalBenchmark> {
  const db = getDb();
  const rows = await db
    .select({
      currentLevel: schema.characters.currentLevel,
      totalPlayedSeconds: schema.characters.totalPlayedSeconds,
      hcStatus: schema.characters.hcStatus,
      fallenLevel: schema.characters.fallenLevel,
    })
    .from(schema.characters)
    .where(
      and(
        eq(schema.characters.isPublic, true),
        eq(schema.characters.allowDirectoryListing, true),
        eq(schema.characters.isHardcore, true),
      ),
    )
    .limit(500);

  return buildHardcoreSurvivalBenchmark(
    rows.map((r) => ({
      currentLevel: r.currentLevel,
      totalPlayedSeconds: r.totalPlayedSeconds,
      hcStatus: r.hcStatus === "fallen" ? "fallen" : "alive",
      fallenLevel: r.fallenLevel,
    })),
    target,
  );
}

/**
 * Loads public-only (`is_public = true`, `n >= 5`) cohort leveling pace, zone lethality,
 * and Hardcore survival standing for a Chronicle workspace.
 */
export async function loadCharacterBenchmarks(params: {
  rulesetSlug: string;
  classFile: string;
  isHardcore: boolean;
  currentLevel: number;
  totalPlayedSeconds: number;
  zones: string[];
}): Promise<ChronicleBenchmarks> {
  const [exactCohort, rulesetCohort, zoneLethality, hardcoreSurvival] =
    await Promise.all([
      queryCohortLevelingBenchmark({
        rulesetSlug: params.rulesetSlug,
        classFile: params.classFile,
      }),
      queryCohortLevelingBenchmark({
        rulesetSlug: params.rulesetSlug,
        classFile: null,
      }),
      queryPublicZoneLethality(params.zones),
      params.isHardcore
        ? loadHardcoreCohortOverview({
            currentLevel: params.currentLevel,
            totalPlayedSeconds: params.totalPlayedSeconds,
          })
        : Promise.resolve(null),
    ]);

  const levelingCohort = exactCohort.sufficient
    ? exactCohort
    : rulesetCohort.sufficient
      ? rulesetCohort
      : exactCohort;

  return {
    levelingCohort,
    exactCohortSampleSize: exactCohort.sampleSize,
    rulesetCohortSampleSize: rulesetCohort.sampleSize,
    zoneLethality,
    hardcoreSurvival,
  };
}

/**
 * Loads public-only leveling pace cohort benchmark for `/compare` normalized overlays.
 */
export async function loadCompareCohortBenchmark(params: {
  rulesetSlug: string | null;
  classFile: string | null;
}): Promise<LevelingCohortBenchmark> {
  return queryCohortLevelingBenchmark(params);
}
