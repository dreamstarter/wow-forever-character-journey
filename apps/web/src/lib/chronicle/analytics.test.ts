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
  });

  it("builds deduplicated gold curve with major spend, windfall, and >=50% drop callouts", () => {
    const result = buildChronicleAnalytics(
      [
        {
          eventType: "LOGIN",
          occurredAt: "2026-12-01T10:00:00Z",
          level: 10,
          playedSeconds: 10000,
          moneyCopper: 50000, // 5g
          zoneName: "Stormwind City",
        },
        {
          eventType: "MONEY_DELTA",
          occurredAt: "2026-12-01T11:00:00Z",
          level: 10,
          playedSeconds: 13600,
          moneyCopper: 20000, // -3g (>= 50% drop from 5g)
          zoneName: "Stormwind City",
        },
        {
          eventType: "MONEY_DELTA",
          occurredAt: "2026-12-02T10:00:00Z",
          level: 14,
          playedSeconds: 20000,
          moneyCopper: 520000, // +50g windfall (+500000c)
          zoneName: "Stormwind City",
        },
        {
          eventType: "MONEY_DELTA",
          occurredAt: "2026-12-03T10:00:00Z",
          level: 40,
          playedSeconds: 80000,
          moneyCopper: 70000, // -45g major spend (-450000c)
          zoneName: "Elwynn Forest",
        },
      ],
      [
        {
          capturedAt: "2026-12-01T10:00:00Z",
          level: 10,
          playedSeconds: 10000,
          moneyCopper: 50000, // duplicate timestamp + copper -> deduped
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
  });

  it("aggregates top 10 zones with death counts, 90m gap cap, and 5m minimum per event", () => {
    const events = [
      {
        eventType: "ZONE_CHANGE",
        occurredAt: "2026-12-01T10:00:00Z",
        level: 12,
        playedSeconds: 1000,
        moneyCopper: 100,
        zoneName: "Westfall",
      },
      {
        eventType: "DEATH",
        occurredAt: "2026-12-01T15:00:00Z", // 300m gap -> capped at 90m for Westfall
        level: 12,
        playedSeconds: 2000,
        moneyCopper: 100,
        zoneName: "Westfall",
      },
      // 10 more zones with 0m gaps -> minimum 5m per event
      ...Array.from({ length: 10 }, (_, idx) => ({
        eventType: "ZONE_CHANGE",
        occurredAt: "2026-12-01T15:00:00Z",
        level: 13,
        playedSeconds: 2000,
        moneyCopper: 100,
        zoneName: `Zone ${idx + 1}`,
      })),
    ];

    const result = buildChronicleAnalytics(events, []);
    expect(result.zoneBreakdown).toHaveLength(10);
    expect(result.zoneBreakdown[0]).toEqual({
      zone: "Westfall",
      eventCount: 2,
      deathCount: 1,
      estimatedMinutes: 90,
    });
    expect(result.zoneBreakdown[1]?.estimatedMinutes).toBe(5);
  });
});
