import { describe, expect, it } from "vitest";
import { buildEconomyAnalytics, normalizeMoneyCategory } from "./economy-analytics";

describe("economy-analytics", () => {
  it("normalizes unknown legacy categories based on delta sign", () => {
    expect(normalizeMoneyCategory("repair", -1000)).toBe("repair");
    expect(normalizeMoneyCategory("AUCTION_SALE", 5000)).toBe("auction_sale");
    expect(normalizeMoneyCategory(undefined, 2500)).toBe("loot");
    expect(normalizeMoneyCategory(null, -2500)).toBe("other");
  });

  it("aggregates income vs sinks, zone gold/hr, AH P/L, raid burn, and weekly teaser", () => {
    const nowMs = Date.parse("2026-12-25T18:00:00Z");
    const result = buildEconomyAnalytics({
      nowMs,
      raidRunsCount: 2,
      ledgerRows: [
        {
          characterId: "c1",
          characterName: "Lunicide",
          category: "auction_sale",
          deltaCopper: 950_000,
          zoneName: "Ironforge",
          occurredAt: "2026-12-24T12:00:00Z",
        },
        {
          characterId: "c1",
          characterName: "Lunicide",
          category: "repair",
          deltaCopper: -120_000,
          zoneName: "Molten Core",
          instanceName: "Molten Core",
          occurredAt: "2026-12-24T22:00:00Z",
        },
        {
          characterId: "c1",
          characterName: "Lunicide",
          category: undefined,
          deltaCopper: 300_000,
          zoneName: "Winterspring",
          occurredAt: "2026-12-25T10:00:00Z",
        },
        {
          characterId: "c1",
          characterName: "Lunicide",
          category: "quest",
          deltaCopper: 50_000,
          zoneName: "Winterspring",
          occurredAt: "2026-12-25T12:00:00Z",
        },
        {
          characterId: "c1",
          characterName: "Lunicide",
          category: "vendor",
          deltaCopper: -80_000,
          zoneName: "Ironforge",
          occurredAt: "2026-12-01T12:00:00Z", // outside 7d window
        },
      ],
      auctionRows: [
        {
          characterId: "c1",
          characterName: "Lunicide",
          action: "sold",
          itemName: "Flask of Supreme Power",
          occurredAt: "2026-12-24T11:55:00Z",
        },
        {
          characterId: "c1",
          characterName: "Lunicide",
          action: "payout",
          amountCopper: 950_000,
          occurredAt: "2026-12-24T12:00:00Z",
        },
        {
          characterId: "c1",
          characterName: "Lunicide",
          action: "buyout",
          amountCopper: 250_000,
          occurredAt: "2026-12-23T12:00:00Z",
        },
      ],
      consumableEvents: [
        {
          characterId: "c1",
          category: "flask",
          source: "use",
          itemName: "Flask of Supreme Power",
          instanceName: "Molten Core",
          occurredAt: "2026-12-24T20:00:00Z",
        },
        {
          characterId: "c1",
          category: "potion",
          source: "use",
          itemName: "Major Mana Potion",
          instanceName: "Molten Core",
          occurredAt: "2026-12-24T20:30:00Z",
        },
      ],
      netWorthPoints: [
        {
          characterId: "c1",
          characterName: "Lunicide",
          occurredAt: "2026-12-24T12:00:00Z",
          moneyCopper: 5_000_000,
        },
        {
          characterId: "c2",
          characterName: "Lunastalker",
          occurredAt: "2026-12-24T13:00:00Z",
          moneyCopper: 2_000_000,
        },
        {
          characterId: "c1",
          characterName: "Lunicide",
          occurredAt: "2026-12-25T12:00:00Z",
          moneyCopper: 5_350_000,
        },
      ],
    });

    expect(result.totalIncomeCopper).toBe(1_300_000);
    expect(result.totalSinkCopper).toBe(200_000);
    expect(result.netFlowCopper).toBe(1_100_000);
    expect(result.incomeByCategory[0]?.category).toBe("auction_sale");
    expect(result.sinksByCategory[0]?.category).toBe("repair");
    expect(result.ahSummary.salesCount).toBe(1);
    expect(result.ahSummary.netCopper).toBe(700_000);
    expect(result.ahSummary.biggestSaleCopper).toBe(950_000);
    expect(result.raidBurnSummary.totalConsumedCount).toBe(2);
    expect(result.raidBurnSummary.avgRepairPerRunCopper).toBe(60_000);
    expect(result.weeklySummary).toEqual({
      totalEarnedCopper: 1_300_000,
      totalSpentCopper: 120_000,
      netCopper: 1_180_000,
      categoriesUsedCount: 4,
      entriesCount: 4,
    });
    expect(result.netWorthSeries).toHaveLength(2);
    expect(result.netWorthSeries[0]?.totalCopper).toBe(7_000_000);
    expect(result.netWorthSeries[1]?.totalCopper).toBe(7_350_000);
  });
});
