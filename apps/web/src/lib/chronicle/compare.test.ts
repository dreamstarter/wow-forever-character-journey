import { describe, expect, it } from "vitest";
import {
  buildComparisonDataset,
  COHORT_MEDIAN_SERIES_KEY,
  type CompareCharacterMeta,
} from "./compare";

function makeMeta(
  id: string,
  firstName: string,
  overrides?: Partial<CompareCharacterMeta>,
): CompareCharacterMeta {
  return {
    id,
    shareId: `share-${id}`,
    region: "us",
    firstName,
    surname: "Moonweaver",
    slug: `${firstName.toLowerCase()}-moonweaver`,
    rulesetSlug: "normal",
    isHardcore: false,
    hcStatus: "alive",
    classFile: "PALADIN",
    raceFile: "Scourge",
    faction: "Horde",
    currentLevel: 20,
    currentMoneyCopper: 50000,
    totalPlayedSeconds: 72000,
    isPublic: true,
    bnetVerifiedOwner: true,
    avatarUrl: null,
    ...overrides,
  };
}

describe("buildComparisonDataset", () => {
  it("merges multi-alt leveling, gold, data quality, and k-anonymous cohort medians", () => {
    const charA = makeMeta("char-a", "Lunicide", {
      currentLevel: 12,
      currentMoneyCopper: 250000,
      totalPlayedSeconds: 36000,
    });
    const charB = makeMeta("char-b", "Bramblestep", {
      rulesetSlug: "hardcore",
      isHardcore: true,
      hcStatus: "fallen",
      classFile: "HUNTER",
      currentLevel: 11,
      currentMoneyCopper: 90000,
      totalPlayedSeconds: 18000,
    });

    const dataset = buildComparisonDataset(
      [
        {
          character: charA,
          events: [
            {
              eventType: "LEVEL_UP",
              occurredAt: "2026-12-10T10:00:00Z",
              level: 10,
              playedSeconds: 18000,
              moneyCopper: 120000,
              zoneName: "Tirisfal Glades",
            },
            {
              eventType: "LEVEL_UP",
              occurredAt: "2026-12-10T12:00:00Z",
              level: 11,
              playedSeconds: 25200,
              moneyCopper: 180000,
              zoneName: "Silverpine Forest",
            },
            {
              eventType: "LEVEL_UP",
              occurredAt: "2026-12-10T15:00:00Z",
              level: 12,
              playedSeconds: 36000,
              moneyCopper: 250000,
              zoneName: "The Barrens",
            },
            {
              eventType: "DEATH",
              occurredAt: "2026-12-10T14:00:00Z",
              level: 11,
              playedSeconds: 32000,
              moneyCopper: 210000,
              zoneName: "Silverpine Forest",
            },
          ],
          snapshots: [],
        },
        {
          character: charB,
          events: [
            {
              eventType: "LEVEL_UP",
              occurredAt: "2026-12-11T10:00:00Z",
              level: 10,
              playedSeconds: 14400,
              moneyCopper: 80000,
              zoneName: "Mulgore",
            },
            {
              eventType: "LEVEL_UP",
              occurredAt: "2026-12-11T11:00:00Z",
              level: 11,
              playedSeconds: 18000,
              moneyCopper: 90000,
              zoneName: "The Barrens",
            },
          ],
          snapshots: [],
        },
      ],
      {
        scopeLabel: "Normal • Paladins",
        rulesetSlug: "normal",
        classFile: "PALADIN",
        sampleSize: 7,
        minSampleSize: 5,
        sufficient: true,
        curve: [
          { level: 10, medianHours: 4.5, p25Hours: 3.8, p75Hours: 5.2, sampleSize: 7 },
          { level: 11, medianHours: 6.2, p25Hours: 5.5, p75Hours: 7.4, sampleSize: 6 },
        ],
      },
    );

    expect(dataset.summaries).toHaveLength(2);
    expect(dataset.levelingOverlay).toEqual([
      { level: 10, "char-a": 5, "char-b": 4, [COHORT_MEDIAN_SERIES_KEY]: 4.5 },
      { level: 11, "char-a": 7, "char-b": 5, [COHORT_MEDIAN_SERIES_KEY]: 6.2 },
      { level: 12, "char-a": 10 },
    ]);
    expect(dataset.goldOverlay).toEqual([
      { level: 10, "char-a": 12, "char-b": 8 },
      { level: 11, "char-a": 21, "char-b": 9 },
      { level: 12, "char-a": 25 },
    ]);

    const sumA = dataset.summaries[0]!;
    expect(sumA.avgHoursPerLevel).toBeCloseTo(10 / 12, 2);
    expect(sumA.deathCount).toBe(1);
    expect(sumA.fastestLevel).toEqual({ level: 11, hours: 2 });
    expect(sumA.slowestLevel).toEqual({ level: 12, hours: 3 });
    expect(sumA.earnedGoldPerHour).toBe(2.6); // 13g over 5h
    expect(sumA.playedCoveragePct).toBe(100);
    expect(sumA.hasSparsePlayed).toBe(false);

    // Fallen Hardcore character counts at least 1 death even without raw DEATH event row
    const sumB = dataset.summaries[1]!;
    expect(sumB.deathCount).toBe(1);
  });

  it("omits cohort median line when sampleSize < 5 and handles zero-event characters", () => {
    const emptyChar = makeMeta("char-empty", "Quiet", {
      currentLevel: 1,
      currentMoneyCopper: 0,
      totalPlayedSeconds: 0,
    });
    const dataset = buildComparisonDataset(
      [{ character: emptyChar, events: [], snapshots: [] }],
      {
        scopeLabel: "Normal • Paladins",
        rulesetSlug: "normal",
        classFile: "PALADIN",
        sampleSize: 3,
        minSampleSize: 5,
        sufficient: false,
        curve: [{ level: 10, medianHours: 5, p25Hours: 4, p75Hours: 6, sampleSize: 3 }],
      },
    );

    expect(dataset.summaries[0]?.avgHoursPerLevel).toBeNull();
    expect(dataset.summaries[0]?.fastestLevel).toBeNull();
    expect(dataset.summaries[0]?.earnedGoldPerHour).toBeNull();
    expect(dataset.levelingOverlay).toEqual([]);
    expect(dataset.goldOverlay).toEqual([{ level: 1, "char-empty": 0 }]);
    expect(dataset.cohortBenchmark?.sufficient).toBe(false);
  });
});
