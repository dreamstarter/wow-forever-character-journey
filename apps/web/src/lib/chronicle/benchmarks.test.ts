import { describe, expect, it } from "vitest";
import {
  buildHardcoreSurvivalBenchmark,
  buildLevelingCohortBenchmark,
  buildZoneLethalityBenchmark,
  COHORT_MIN_SAMPLE_SIZE,
} from "./benchmarks";

describe("chronicle cohort benchmarks (k-anonymity)", () => {
  it("withholds leveling cohort curve when sample size is below 5", () => {
    const benchmark = buildLevelingCohortBenchmark({
      scopeLabel: "Hardcore Warriors",
      rulesetSlug: "hardcore",
      classFile: "WARRIOR",
      characterCurves: Array.from({ length: COHORT_MIN_SAMPLE_SIZE - 1 }, (_, i) => ({
        characterId: `c-${i}`,
        points: [
          { level: 10, playedHours: 4 + i },
          { level: 20, playedHours: 14 + i },
        ],
      })),
    });

    expect(benchmark.sufficient).toBe(false);
    expect(benchmark.sampleSize).toBe(4);
    expect(benchmark.minSampleSize).toBe(5);
    expect(benchmark.curve).toEqual([]);
  });

  it("computes p25/median/p75 leveling pace when >= 5 public characters reach a level", () => {
    const benchmark = buildLevelingCohortBenchmark({
      scopeLabel: "Normal Paladins",
      rulesetSlug: "normal",
      classFile: "PALADIN",
      characterCurves: [
        { characterId: "c1", points: [{ level: 10, playedHours: 3 }, { level: 20, playedHours: 12 }] },
        { characterId: "c2", points: [{ level: 10, playedHours: 4 }, { level: 20, playedHours: 14 }] },
        { characterId: "c3", points: [{ level: 10, playedHours: 5 }, { level: 20, playedHours: 16 }] },
        { characterId: "c4", points: [{ level: 10, playedHours: 6 }, { level: 20, playedHours: 18 }] },
        { characterId: "c5", points: [{ level: 10, playedHours: 7 }] }, // only 4 reach L20
      ],
    });

    expect(benchmark.sufficient).toBe(true);
    expect(benchmark.sampleSize).toBe(5);
    // Only L10 meets the >=5 per-level floor; L20 (n=4) is omitted
    expect(benchmark.curve).toEqual([
      {
        level: 10,
        medianHours: 5,
        p25Hours: 4,
        p75Hours: 6,
        sampleSize: 5,
      },
    ]);
  });

  it("gates zone lethality avgDeathsPerVisitor behind visitors >= 5", () => {
    const res = buildZoneLethalityBenchmark([
      { zone: "The Barrens", visitors: 8, totalDeaths: 4 },
      { zone: "Secret Grove", visitors: 3, totalDeaths: 2 },
    ]);

    expect(res.zones["The Barrens"]).toEqual({
      zone: "The Barrens",
      visitors: 8,
      totalDeaths: 4,
      sufficient: true,
      avgDeathsPerVisitor: 0.5,
    });
    expect(res.zones["Secret Grove"]).toEqual({
      zone: "Secret Grove",
      visitors: 3,
      totalDeaths: 2,
      sufficient: false,
      avgDeathsPerVisitor: null,
    });
  });

  it("computes Hardcore survival milestones & standing percentiles only at n >= 5", () => {
    const under = buildHardcoreSurvivalBenchmark([
      { currentLevel: 12, totalPlayedSeconds: 10_000, hcStatus: "alive", fallenLevel: null },
      { currentLevel: 18, totalPlayedSeconds: 20_000, hcStatus: "fallen", fallenLevel: 18 },
    ]);
    expect(under.sufficient).toBe(false);
    expect(under.milestones).toEqual([]);
    expect(under.characterStanding).toBeNull();

    const full = buildHardcoreSurvivalBenchmark(
      [
        { currentLevel: 12, totalPlayedSeconds: 10_000, hcStatus: "fallen", fallenLevel: 12 },
        { currentLevel: 18, totalPlayedSeconds: 20_000, hcStatus: "fallen", fallenLevel: 18 },
        { currentLevel: 24, totalPlayedSeconds: 40_000, hcStatus: "fallen", fallenLevel: 24 },
        { currentLevel: 35, totalPlayedSeconds: 80_000, hcStatus: "fallen", fallenLevel: 35 },
        { currentLevel: 48, totalPlayedSeconds: 150_000, hcStatus: "fallen", fallenLevel: 48 },
        { currentLevel: 55, totalPlayedSeconds: 220_000, hcStatus: "alive", fallenLevel: null },
      ],
      { currentLevel: 40, totalPlayedSeconds: 120_000 },
    );

    expect(full.sufficient).toBe(true);
    expect(full.sampleSize).toBe(6);
    expect(full.aliveCount).toBe(1);
    expect(full.fallenCount).toBe(5);
    expect(full.medianFallenLevel).toBe(24);
    expect(full.milestones.find((m) => m.level === 20)?.reachedPct).toBe(67);
    expect(full.milestones.find((m) => m.level === 50)?.reachedPct).toBe(17);
    expect(full.characterStanding).toEqual({
      levelPercentile: 67,
      playedPercentile: 67,
    });
  });
});
