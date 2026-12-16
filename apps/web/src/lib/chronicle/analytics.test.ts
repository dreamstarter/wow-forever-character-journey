import { describe, expect, it } from "vitest";
import { buildChronicleAnalytics } from "./analytics";

describe("buildChronicleAnalytics", () => {
  it("builds monotonic leveling curve preferring earliest LEVEL_UP per level and snapshot fallback", () => {
    const result = buildChronicleAnalytics(
      [
        {
          eventType: "LEVEL_UP",
          occurredAt: "2026-12-01T12:00:00Z",
          level: 2,
          playedSeconds: 900, // 0.25h
          moneyCopper: 100,
          zoneName: "Northshire Valley",
        },
        {
          eventType: "LEVEL_UP",
          occurredAt: "2026-12-01T12:15:00Z",
          level: 2, // duplicate later level 2 should be ignored
          playedSeconds: 1800,
          moneyCopper: 150,
          zoneName: "Elwynn Forest",
        },
        {
          eventType: "LEVEL_UP",
          occurredAt: "2026-12-01T14:00:00Z",
          level: 4,
          playedSeconds: 1800, // lower than level 3 snapshot -> clamped monotonic
          moneyCopper: 500,
          zoneName: "Elwynn Forest",
        },
      ],
      [
        {
          capturedAt: "2026-12-01T13:00:00Z",
          level: 3,
          playedSeconds: 2700, // 0.75h fallback for missing level 3
          moneyCopper: 300,
          zoneName: "Elwynn Forest",
        },
        {
          capturedAt: "2026-12-01T15:00:00Z",
          level: 5,
          playedSeconds: null, // ignored
          moneyCopper: 700,
          zoneName: "Westfall",
        },
      ],
    );

    expect(result.levelingCurve).toEqual([
      {
        level: 2,
        playedHours: 0.25,
        deltaHours: 0.25,
        zone: "Northshire Valley",
        occurredAt: "2026-12-01T12:00:00Z",
      },
      {
        level: 3,
        playedHours: 0.75,
        deltaHours: 0.5,
        zone: "Elwynn Forest",
        occurredAt: "2026-12-01T13:00:00Z",
      },
      {
        level: 4,
        playedHours: 0.75,
        deltaHours: 0,
        zone: "Elwynn Forest",
        occurredAt: "2026-12-01T14:00:00Z",
      },
    ]);
    expect(result.dataQuality.playedCoveragePct).toBe(100);
    expect(result.dataQuality.hasSparsePlayed).toBe(false);
  });

  it("builds deduplicated gold curve with callouts and computes earned vs net gold/hr from /played", () => {
    const result = buildChronicleAnalytics(
      [
        {
          eventType: "LOGIN",
          occurredAt: "2026-12-01T10:00:00Z",
          level: 10,
          playedSeconds: 10_000,
          moneyCopper: 50_000, // 5g
          zoneName: "Stormwind City",
        },
        {
          eventType: "MONEY_DELTA",
          occurredAt: "2026-12-01T11:00:00Z",
          level: 10,
          playedSeconds: 13_600, // +1.0h
          moneyCopper: 20_000, // -3g (>= 50% drop from 5g)
          zoneName: "Stormwind City",
        },
        {
          eventType: "MONEY_DELTA",
          occurredAt: "2026-12-02T10:00:00Z",
          level: 14,
          playedSeconds: 20_800, // +2.0h (3.0h total)
          moneyCopper: 520_000, // +50g windfall (+500000c)
          zoneName: "Stormwind City",
        },
        {
          eventType: "MONEY_DELTA",
          occurredAt: "2026-12-03T10:00:00Z",
          level: 40,
          playedSeconds: 24_400, // +1.0h (4.0h total span)
          moneyCopper: 70_000, // -45g major spend (-450000c)
          zoneName: "Elwynn Forest",
        },
      ],
      [
        {
          capturedAt: "2026-12-01T10:00:00Z",
          level: 10,
          playedSeconds: 10_000,
          moneyCopper: 50_000, // duplicate timestamp + copper -> deduped
          zoneName: "Stormwind City",
        },
      ],
    );

    expect(result.goldCurve).toHaveLength(4);
    expect(result.goldCurve[0]?.callout).toBeUndefined();
    expect(result.goldCurve[1]?.callout).toBe("Major Spend (-3g)");
    expect(result.goldCurve[2]?.callout).toBe("Windfall (+50g)");
    expect(result.goldCurve[3]?.callout).toBe("Major Spend (-45g)");
    expect(result.goldCurve[3]?.goldValue).toBe(7);

    // Total span: 10,000 -> 24,400 = 14,400s = 4.00h
    // Earned = +50g -> 12.5 g/hr; Net = +2g -> 0.5 g/hr
    expect(result.goldRates.trackedPlayedHours).toBe(4);
    expect(result.goldRates.earnedGoldPerHour).toBe(12.5);
    expect(result.goldRates.netGoldPerHour).toBe(0.5);
    expect(result.goldRates.byLevelBracket.length).toBeGreaterThanOrEqual(2);
  });

  it("prioritizes /played zone dwell deltas over wall-clock gaps and computes death exposure", () => {
    const events = [
      {
        eventType: "ZONE_CHANGE",
        occurredAt: "2026-12-01T10:00:00Z",
        level: 12,
        playedSeconds: 1000,
        moneyCopper: 10_000,
        zoneName: "Westfall",
      },
      {
        eventType: "DEATH",
        occurredAt: "2026-12-01T15:00:00Z", // 5h wall-clock offline gap, but only 1,000s (~17m) /played!
        level: 12,
        playedSeconds: 2000,
        moneyCopper: 10_000,
        zoneName: "Westfall",
      },
      {
        eventType: "ZONE_CHANGE",
        occurredAt: "2026-12-01T15:20:00Z",
        level: 13,
        playedSeconds: 3200, // +1200s (20m) before leaving Westfall -> 2200s total = 37m
        moneyCopper: 25_000, // +1.5g in Westfall
        zoneName: "Duskwood",
      },
    ];

    const result = buildChronicleAnalytics(events, []);
    const westfall = result.zoneBreakdown.find((z) => z.zone === "Westfall");
    expect(westfall).toMatchObject({
      zone: "Westfall",
      eventCount: 2,
      deathCount: 1,
      estimatedMinutes: 37,
      playedMinutes: 37,
      timeSource: "played",
      goldDeltaCopper: 15_000,
    });
    expect(westfall?.deathsPerHour).toBeCloseTo(60 / 37, 1);

    expect(result.deathExposure.totalDeaths).toBe(1);
    expect(result.deathExposure.overallDeathsPerHour).toBeCloseTo(1 / (2200 / 3600), 1);
    expect(result.deathExposure.byLevelBracket[0]?.deathCount).toBe(1);
  });

  it("falls back cleanly to bounded wall-clock estimation when /played anchors are absent", () => {
    const events = [
      {
        eventType: "ZONE_CHANGE",
        occurredAt: "2026-12-01T10:00:00Z",
        level: 12,
        playedSeconds: null,
        moneyCopper: 100,
        zoneName: "Westfall",
      },
      {
        eventType: "DEATH",
        occurredAt: "2026-12-01T15:00:00Z", // 300m gap -> capped at 90m fallback
        level: 12,
        playedSeconds: null,
        moneyCopper: 100,
        zoneName: "Westfall",
      },
      ...Array.from({ length: 10 }, (_, idx) => ({
        eventType: "ZONE_CHANGE",
        occurredAt: "2026-12-01T15:00:00Z",
        level: 13,
        playedSeconds: null,
        moneyCopper: 100,
        zoneName: `Zone ${idx + 1}`,
      })),
    ];

    const result = buildChronicleAnalytics(events, []);
    expect(result.zoneBreakdown).toHaveLength(10);
    expect(result.zoneBreakdown[0]).toMatchObject({
      zone: "Westfall",
      eventCount: 2,
      deathCount: 1,
      estimatedMinutes: 90,
      playedMinutes: 0,
      timeSource: "estimated",
    });
    expect(result.zoneBreakdown[1]?.estimatedMinutes).toBe(5);
    expect(result.dataQuality.hasSparsePlayed).toBe(true);
    expect(result.dataQuality.playedCoveragePct).toBe(0);
  });
});
