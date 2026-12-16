export const COHORT_MIN_SAMPLE_SIZE = 5;

export interface CohortLevelPoint {
  level: number;
  medianHours: number;
  p25Hours: number;
  p75Hours: number;
  sampleSize: number;
}

export interface LevelingCohortBenchmark {
  scopeLabel: string;
  rulesetSlug: string | null;
  classFile: string | null;
  sampleSize: number;
  minSampleSize: number;
  sufficient: boolean;
  curve: CohortLevelPoint[];
}

export interface ZoneLethalityEntry {
  zone: string;
  visitors: number;
  totalDeaths: number;
  sufficient: boolean;
  avgDeathsPerVisitor: number | null;
}

export interface ZoneLethalityBenchmark {
  minSampleSize: number;
  zones: Record<string, ZoneLethalityEntry>;
}

export interface HardcoreMilestoneRate {
  level: number;
  reachedPct: number;
}

export interface HardcoreSurvivalBenchmark {
  sampleSize: number;
  minSampleSize: number;
  sufficient: boolean;
  aliveCount: number;
  fallenCount: number;
  medianFallenLevel: number | null;
  milestones: HardcoreMilestoneRate[];
  characterStanding: {
    levelPercentile: number;
    playedPercentile: number;
  } | null;
}

export interface ChronicleBenchmarks {
  levelingCohort: LevelingCohortBenchmark;
  exactCohortSampleSize: number;
  rulesetCohortSampleSize: number;
  zoneLethality: ZoneLethalityBenchmark;
  hardcoreSurvival: HardcoreSurvivalBenchmark | null;
}

const HC_MILESTONE_LEVELS = [10, 20, 30, 40, 50, 60] as const;

/**
 * Computes a linear-interpolated percentile (0..1) from an array of numeric values.
 */
export function computePercentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return Number(sorted[0]!.toFixed(2));
  const clampedP = Math.min(1, Math.max(0, p));
  const idx = clampedP * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return Number(sorted[lo]!.toFixed(2));
  const weight = idx - lo;
  const interpolated = sorted[lo]! * (1 - weight) + sorted[hi]! * weight;
  return Number(interpolated.toFixed(2));
}

/**
 * Returns the integer percentage (0..100) of cohort peers whose metric is <= `target`.
 */
export function computeRankPercentile(values: number[], target: number): number {
  if (values.length === 0) return 0;
  let countLe = 0;
  for (const val of values) {
    if (val <= target) {
      countLe += 1;
    }
  }
  return Math.round((countLe / values.length) * 100);
}

/**
 * Computes k-anonymous (`n >= 5`) public leveling pace percentiles by level.
 */
export function buildLevelingCohortBenchmark(params: {
  scopeLabel: string;
  rulesetSlug: string | null;
  classFile: string | null;
  characterCurves: Array<{
    characterId: string;
    points: Array<{ level: number; playedHours: number }>;
  }>;
}): LevelingCohortBenchmark {
  const sampleSize = params.characterCurves.length;
  const sufficient = sampleSize >= COHORT_MIN_SAMPLE_SIZE;

  if (!sufficient) {
    return {
      scopeLabel: params.scopeLabel,
      rulesetSlug: params.rulesetSlug,
      classFile: params.classFile,
      sampleSize,
      minSampleSize: COHORT_MIN_SAMPLE_SIZE,
      sufficient: false,
      curve: [],
    };
  }

  const byLevel = new Map<number, number[]>();
  for (const entry of params.characterCurves) {
    const seenLevels = new Set<number>();
    for (const pt of entry.points) {
      if (
        !Number.isInteger(pt.level) ||
        pt.level < 1 ||
        !Number.isFinite(pt.playedHours) ||
        pt.playedHours < 0 ||
        seenLevels.has(pt.level)
      ) {
        continue;
      }
      seenLevels.add(pt.level);
      let list = byLevel.get(pt.level);
      if (!list) {
        list = [];
        byLevel.set(pt.level, list);
      }
      list.push(pt.playedHours);
    }
  }

  const curve: CohortLevelPoint[] = [];
  const levels = Array.from(byLevel.keys()).sort((a, b) => a - b);
  for (const level of levels) {
    const vals = byLevel.get(level)!;
    if (vals.length < COHORT_MIN_SAMPLE_SIZE) {
      continue;
    }
    curve.push({
      level,
      medianHours: computePercentile(vals, 0.5),
      p25Hours: computePercentile(vals, 0.25),
      p75Hours: computePercentile(vals, 0.75),
      sampleSize: vals.length,
    });
  }

  return {
    scopeLabel: params.scopeLabel,
    rulesetSlug: params.rulesetSlug,
    classFile: params.classFile,
    sampleSize,
    minSampleSize: COHORT_MIN_SAMPLE_SIZE,
    sufficient,
    curve,
  };
}

/**
 * Computes k-anonymous public zone lethality rates (`avgDeathsPerVisitor`) gated by `visitors >= 5`.
 */
export function buildZoneLethalityBenchmark(
  rows: Array<{ zone: string; visitors: number; totalDeaths: number }>,
): ZoneLethalityBenchmark {
  const zones: Record<string, ZoneLethalityEntry> = {};

  for (const row of rows) {
    const zone = row.zone.trim();
    if (!zone) continue;
    const visitors = Math.max(0, Math.round(row.visitors));
    const totalDeaths = Math.max(0, Math.round(row.totalDeaths));
    const sufficient = visitors >= COHORT_MIN_SAMPLE_SIZE;

    zones[zone] = {
      zone,
      visitors,
      totalDeaths,
      sufficient,
      avgDeathsPerVisitor:
        sufficient && visitors > 0
          ? Number((totalDeaths / visitors).toFixed(2))
          : null,
    };
  }

  return {
    minSampleSize: COHORT_MIN_SAMPLE_SIZE,
    zones,
  };
}

/**
 * Computes k-anonymous (`n >= 5`) public Hardcore survival milestones, median fallen level,
 * and optional character standing percentiles.
 */
export function buildHardcoreSurvivalBenchmark(
  publicHcChars: Array<{
    currentLevel: number;
    totalPlayedSeconds: number;
    hcStatus: "alive" | "fallen";
    fallenLevel: number | null;
  }>,
  target?: { currentLevel: number; totalPlayedSeconds: number },
): HardcoreSurvivalBenchmark {
  const sampleSize = publicHcChars.length;
  const sufficient = sampleSize >= COHORT_MIN_SAMPLE_SIZE;

  const levels: number[] = [];
  const playedSecondsList: number[] = [];
  const fallenLevels: number[] = [];
  let aliveCount = 0;
  let fallenCount = 0;

  for (const c of publicHcChars) {
    levels.push(Math.max(1, c.currentLevel));
    playedSecondsList.push(Math.max(0, c.totalPlayedSeconds));
    if (c.hcStatus === "fallen") {
      fallenCount += 1;
      fallenLevels.push(Math.max(1, c.fallenLevel ?? c.currentLevel));
    } else {
      aliveCount += 1;
    }
  }

  if (!sufficient) {
    return {
      sampleSize,
      minSampleSize: COHORT_MIN_SAMPLE_SIZE,
      sufficient: false,
      aliveCount,
      fallenCount,
      medianFallenLevel: null,
      milestones: [],
      characterStanding: null,
    };
  }

  const milestones: HardcoreMilestoneRate[] = HC_MILESTONE_LEVELS.map((lvl) => {
    const reached = levels.filter((val) => val >= lvl).length;
    return {
      level: lvl,
      reachedPct: Math.round((reached / sampleSize) * 100),
    };
  });

  const medianFallenLevel =
    fallenLevels.length >= COHORT_MIN_SAMPLE_SIZE
      ? Math.round(computePercentile(fallenLevels, 0.5))
      : null;

  const characterStanding = target
    ? {
        levelPercentile: computeRankPercentile(levels, Math.max(1, target.currentLevel)),
        playedPercentile: computeRankPercentile(
          playedSecondsList,
          Math.max(0, target.totalPlayedSeconds),
        ),
      }
    : null;

  return {
    sampleSize,
    minSampleSize: COHORT_MIN_SAMPLE_SIZE,
    sufficient: true,
    aliveCount,
    fallenCount,
    medianFallenLevel,
    milestones,
    characterStanding,
  };
}
