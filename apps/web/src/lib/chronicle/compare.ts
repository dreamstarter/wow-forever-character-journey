import {
  buildChronicleAnalytics,
  type AnalyticsEventInput,
  type AnalyticsSnapshotInput,
  type ZoneTimeSource,
} from "./analytics";
import type { LevelingCohortBenchmark } from "./benchmarks";

export const COMPARE_SERIES_COLORS = [
  "#d4af37",
  "#38bdf8",
  "#a855f7",
  "#22c55e",
  "#f97316",
  "#f43f5e",
] as const;

export const COHORT_MEDIAN_SERIES_KEY = "__cohort_median__";

export type CompareNormalizeMode = "none" | "class" | "ruleset" | "class_ruleset";

export interface CompareCharacterMeta {
  id: string;
  shareId: string;
  region: string;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: string;
  isHardcore: boolean;
  hcStatus: "alive" | "fallen";
  classFile: string;
  raceFile: string;
  faction: string;
  currentLevel: number;
  currentMoneyCopper: number;
  totalPlayedSeconds: number;
  isPublic: boolean;
  bnetVerifiedOwner: boolean;
  avatarUrl: string | null;
}

export interface CompareCharacterInput {
  character: CompareCharacterMeta;
  events: AnalyticsEventInput[];
  snapshots: AnalyticsSnapshotInput[];
}

export interface CompareSeriesPoint {
  level: number;
  [characterId: string]: number | undefined;
}

export interface CompareCharacterSummary {
  character: CompareCharacterMeta;
  color: string;
  avgHoursPerLevel: number | null;
  deathCount: number;
  deathsPer10Levels: number;
  peakGoldCopper: number;
  earnedGoldPerHour: number | null;
  fastestLevel: { level: number; hours: number } | null;
  slowestLevel: { level: number; hours: number } | null;
  topZone: string | null;
  topZoneTimeSource: ZoneTimeSource | null;
  trackedLevelsCount: number;
  playedCoveragePct: number;
  hasSparsePlayed: boolean;
}

export interface ComparisonDataset {
  summaries: CompareCharacterSummary[];
  levelingOverlay: CompareSeriesPoint[];
  goldOverlay: CompareSeriesPoint[];
  cohortBenchmark?: LevelingCohortBenchmark | null;
}

/**
 * Builds unified Level-indexed leveling velocity & gold progression overlays,
 * data-quality metadata, optional public cohort medians, and head-to-head metrics
 * across 1..6 characters.
 */
export function buildComparisonDataset(
  entries: CompareCharacterInput[],
  cohortBenchmark: LevelingCohortBenchmark | null = null,
): ComparisonDataset {
  const summaries: CompareCharacterSummary[] = [];
  const allLevels = new Set<number>();
  const allGoldLevels = new Set<number>();

  const levelingByChar = new Map<string, Map<number, number>>();
  const goldByChar = new Map<string, Map<number, number>>();

  entries.forEach((entry, idx) => {
    const char = entry.character;
    const color = COMPARE_SERIES_COLORS[idx % COMPARE_SERIES_COLORS.length]!;
    const analytics = buildChronicleAnalytics(entry.events, entry.snapshots);

    const lvlMap = new Map<number, number>();
    let fastestLevel: { level: number; hours: number } | null = null;
    let slowestLevel: { level: number; hours: number } | null = null;

    for (let i = 0; i < analytics.levelingCurve.length; i += 1) {
      const pt = analytics.levelingCurve[i]!;
      lvlMap.set(pt.level, pt.playedHours);
      allLevels.add(pt.level);

      // Delta on index > 0 reflects true hours spent in that single level
      if (i > 0 && pt.deltaHours > 0) {
        if (!fastestLevel || pt.deltaHours < fastestLevel.hours) {
          fastestLevel = { level: pt.level, hours: pt.deltaHours };
        }
        if (!slowestLevel || pt.deltaHours > slowestLevel.hours) {
          slowestLevel = { level: pt.level, hours: pt.deltaHours };
        }
      }
    }
    levelingByChar.set(char.id, lvlMap);

    const gMap = new Map<number, number>();
    let peakGoldCopper = char.currentMoneyCopper;
    for (const gp of analytics.goldCurve) {
      gMap.set(gp.level, gp.goldValue);
      allGoldLevels.add(gp.level);
      if (gp.moneyCopper > peakGoldCopper) {
        peakGoldCopper = gp.moneyCopper;
      }
    }
    if (char.currentLevel > 0 && !gMap.has(char.currentLevel)) {
      gMap.set(
        char.currentLevel,
        Number((char.currentMoneyCopper / 10000).toFixed(2)),
      );
      allGoldLevels.add(char.currentLevel);
    }
    goldByChar.set(char.id, gMap);

    let deathCount = entry.events.filter((e) => e.eventType === "DEATH").length;
    if (char.isHardcore && char.hcStatus === "fallen" && deathCount === 0) {
      deathCount = 1;
    }

    const totalHours = char.totalPlayedSeconds / 3600;
    const avgHoursPerLevel =
      char.currentLevel > 0 && totalHours > 0
        ? Number((totalHours / char.currentLevel).toFixed(2))
        : null;

    const deathsPer10Levels =
      char.currentLevel > 0
        ? Number(((deathCount / char.currentLevel) * 10).toFixed(2))
        : 0;

    summaries.push({
      character: char,
      color,
      avgHoursPerLevel,
      deathCount,
      deathsPer10Levels,
      peakGoldCopper,
      earnedGoldPerHour: analytics.goldRates.earnedGoldPerHour,
      fastestLevel,
      slowestLevel,
      topZone: analytics.zoneBreakdown[0]?.zone ?? null,
      topZoneTimeSource: analytics.zoneBreakdown[0]?.timeSource ?? null,
      trackedLevelsCount: analytics.levelingCurve.length,
      playedCoveragePct: analytics.dataQuality.playedCoveragePct,
      hasSparsePlayed: analytics.dataQuality.hasSparsePlayed,
    });
  });

  const cohortByLevel = new Map<number, number>();
  if (cohortBenchmark?.sufficient) {
    for (const pt of cohortBenchmark.curve) {
      cohortByLevel.set(pt.level, pt.medianHours);
      allLevels.add(pt.level);
    }
  }

  const sortedLevels = Array.from(allLevels).sort((a, b) => a - b);
  const levelingOverlay: CompareSeriesPoint[] = sortedLevels.map((level) => {
    const point: CompareSeriesPoint = { level };
    for (const entry of entries) {
      const val = levelingByChar.get(entry.character.id)?.get(level);
      if (val !== undefined) {
        point[entry.character.id] = val;
      }
    }
    const cohortMedian = cohortByLevel.get(level);
    if (cohortMedian !== undefined) {
      point[COHORT_MEDIAN_SERIES_KEY] = cohortMedian;
    }
    return point;
  });

  const sortedGoldLevels = Array.from(allGoldLevels).sort((a, b) => a - b);
  const goldOverlay: CompareSeriesPoint[] = sortedGoldLevels.map((level) => {
    const point: CompareSeriesPoint = { level };
    for (const entry of entries) {
      const val = goldByChar.get(entry.character.id)?.get(level);
      if (val !== undefined) {
        point[entry.character.id] = val;
      }
    }
    return point;
  });

  return {
    summaries,
    levelingOverlay,
    goldOverlay,
    ...(cohortBenchmark ? { cohortBenchmark } : {}),
  };
}
