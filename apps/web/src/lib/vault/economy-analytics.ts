import type { MoneyCategory } from "@hearth-and-trail/shared/lua-parser";

const VALID_MONEY_CATEGORIES = new Set<MoneyCategory>([
  "vendor",
  "repair",
  "auction_sale",
  "auction_buy",
  "mail",
  "trade",
  "trainer",
  "quest",
  "loot",
  "other",
]);

export interface EconomyLedgerInputRow {
  characterId: string;
  characterName: string;
  category: string | null | undefined;
  subCategory?: string | null;
  deltaCopper: number;
  zoneName?: string | null;
  instanceName?: string | null;
  occurredAt: string; // ISO
  sessionId?: string | null;
}

export interface AuctionTxInputRow {
  characterId: string;
  characterName: string;
  action: "sold" | "won" | "outbid" | "payout" | "buyout" | string;
  itemName?: string | null;
  amountCopper?: number | null;
  occurredAt: string; // ISO
}

export interface ConsumableEventInputRow {
  characterId: string;
  category: string;
  source: string;
  itemName?: string | null;
  instanceName?: string | null;
  occurredAt: string; // ISO
}

export interface NetWorthCharacterPoint {
  characterId: string;
  characterName: string;
  occurredAt: string; // ISO
  moneyCopper: number;
}

export interface CategoryFlowItem {
  category: MoneyCategory;
  label: string;
  copper: number;
  pct: number;
  entryCount: number;
}

export interface ZoneGoldPerHourItem {
  zone: string;
  netCopper: number;
  incomeCopper: number;
  sinkCopper: number;
  estimatedHours: number;
  copperPerHour: number;
  entryCount: number;
}

export interface AhFlipSummary {
  salesCount: number;
  wonCount: number;
  outbidCount: number;
  payoutCopper: number;
  buyoutCopper: number;
  netCopper: number;
  biggestSaleCopper: number;
  recentTransactions: Array<{
    characterName: string;
    action: string;
    itemName: string | null;
    amountCopper: number | null;
    occurredAt: string;
  }>;
}

export interface RaidBurnSummary {
  totalConsumedCount: number;
  totalRepairCopper: number;
  totalConsumableBuyCopper: number;
  raidRunsCount: number;
  avgRepairPerRunCopper: number;
  byCategory: Array<{ category: string; count: number }>;
}

export interface NetWorthSeriesPoint {
  date: string; // YYYY-MM-DD
  totalCopper: number;
  byCharacter: Record<string, number>;
}

export interface EconomyWeeklySummary {
  totalSpentCopper: number;
  totalEarnedCopper: number;
  netCopper: number;
  categoriesUsedCount: number;
  entriesCount: number;
}

export interface EconomyAnalyticsSummary {
  totalIncomeCopper: number;
  totalSinkCopper: number;
  netFlowCopper: number;
  incomeByCategory: CategoryFlowItem[];
  sinksByCategory: CategoryFlowItem[];
  goldPerHourByZone: ZoneGoldPerHourItem[];
  ahSummary: AhFlipSummary;
  raidBurnSummary: RaidBurnSummary;
  netWorthSeries: NetWorthSeriesPoint[];
  weeklySummary: EconomyWeeklySummary;
}

export interface AccountEconomyPayload {
  isSoloPro: boolean;
  hasLedgerEntries: boolean;
  characterNames: Array<{ id: string; name: string; classFile: string }>;
  netWorthSeries: NetWorthSeriesPoint[];
  weeklySummary: EconomyWeeklySummary;
  analytics: Omit<EconomyAnalyticsSummary, "netWorthSeries" | "weeklySummary"> | null;
}

const CATEGORY_LABELS: Record<MoneyCategory, string> = {
  vendor: "Vendor",
  repair: "Gear Repairs",
  auction_sale: "AH Sales",
  auction_buy: "AH Purchases",
  mail: "Mail / COD",
  trade: "Player Trade",
  trainer: "Class Trainer",
  quest: "Quest Rewards",
  loot: "Loot & Drops",
  other: "Other / Legacy",
};

export function normalizeMoneyCategory(
  raw: string | null | undefined,
  deltaCopper: number,
): MoneyCategory {
  if (typeof raw === "string") {
    const lower = raw.trim().toLowerCase() as MoneyCategory;
    if (VALID_MONEY_CATEGORIES.has(lower)) {
      return lower;
    }
  }
  return deltaCopper >= 0 ? "loot" : "other";
}

function toDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toISOString().slice(0, 10);
}

/**
 * Computes categorized cashflow, zone gold/hr, AH P/L, raid consumable burn,
 * stacked net-worth curve, and 7-day teaser stats purely from typed rows.
 */
export function buildEconomyAnalytics(input: {
  ledgerRows: EconomyLedgerInputRow[];
  auctionRows: AuctionTxInputRow[];
  consumableEvents: ConsumableEventInputRow[];
  netWorthPoints: NetWorthCharacterPoint[];
  raidRunsCount: number;
  nowMs?: number;
}): EconomyAnalyticsSummary {
  const nowMs = input.nowMs ?? Date.now();
  const weekAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;

  let totalIncomeCopper = 0;
  let totalSinkCopper = 0;
  let weeklyEarned = 0;
  let weeklySpent = 0;
  let weeklyEntries = 0;
  const weeklyCategories = new Set<MoneyCategory>();

  const incomeBuckets = new Map<MoneyCategory, { copper: number; count: number }>();
  const sinkBuckets = new Map<MoneyCategory, { copper: number; count: number }>();
  const zoneBuckets = new Map<
    string,
    {
      incomeCopper: number;
      sinkCopper: number;
      count: number;
      minMs: number;
      maxMs: number;
    }
  >();

  let totalRepairCopper = 0;
  let totalConsumableBuyCopper = 0;

  for (const row of input.ledgerRows) {
    const delta = Math.round(Number(row.deltaCopper) || 0);
    if (delta === 0) continue;

    const category = normalizeMoneyCategory(row.category, delta);
    const ms = new Date(row.occurredAt).getTime();

    if (delta > 0) {
      totalIncomeCopper += delta;
      const prev = incomeBuckets.get(category) ?? { copper: 0, count: 0 };
      prev.copper += delta;
      prev.count += 1;
      incomeBuckets.set(category, prev);
    } else {
      const abs = Math.abs(delta);
      totalSinkCopper += abs;
      const prev = sinkBuckets.get(category) ?? { copper: 0, count: 0 };
      prev.copper += abs;
      prev.count += 1;
      sinkBuckets.set(category, prev);

      if (category === "repair") {
        totalRepairCopper += abs;
      }
      if (category === "auction_buy" || category === "vendor") {
        totalConsumableBuyCopper += abs;
      }
    }

    if (Number.isFinite(ms) && ms >= weekAgoMs && ms <= nowMs + 60_000) {
      weeklyEntries += 1;
      weeklyCategories.add(category);
      if (delta > 0) weeklyEarned += delta;
      else weeklySpent += Math.abs(delta);
    }

    const zone = row.instanceName?.trim() || row.zoneName?.trim() || "Unknown Zone";
    const zPrev = zoneBuckets.get(zone) ?? {
      incomeCopper: 0,
      sinkCopper: 0,
      count: 0,
      minMs: Number.isFinite(ms) ? ms : nowMs,
      maxMs: Number.isFinite(ms) ? ms : nowMs,
    };
    if (delta > 0) zPrev.incomeCopper += delta;
    else zPrev.sinkCopper += Math.abs(delta);
    zPrev.count += 1;
    if (Number.isFinite(ms)) {
      if (ms < zPrev.minMs) zPrev.minMs = ms;
      if (ms > zPrev.maxMs) zPrev.maxMs = ms;
    }
    zoneBuckets.set(zone, zPrev);
  }

  const incomeByCategory: CategoryFlowItem[] = Array.from(incomeBuckets.entries())
    .map(([category, v]) => ({
      category,
      label: CATEGORY_LABELS[category],
      copper: v.copper,
      pct: totalIncomeCopper > 0 ? Math.round((v.copper / totalIncomeCopper) * 1000) / 10 : 0,
      entryCount: v.count,
    }))
    .sort((a, b) => b.copper - a.copper);

  const sinksByCategory: CategoryFlowItem[] = Array.from(sinkBuckets.entries())
    .map(([category, v]) => ({
      category,
      label: CATEGORY_LABELS[category],
      copper: v.copper,
      pct: totalSinkCopper > 0 ? Math.round((v.copper / totalSinkCopper) * 1000) / 10 : 0,
      entryCount: v.count,
    }))
    .sort((a, b) => b.copper - a.copper);

  const goldPerHourByZone: ZoneGoldPerHourItem[] = Array.from(zoneBuckets.entries())
    .map(([zone, v]) => {
      const spanHours = (v.maxMs - v.minMs) / 3_600_000;
      const estimatedHours = Math.max(0.25, Math.min(24, Math.round(spanHours * 100) / 100));
      const netCopper = v.incomeCopper - v.sinkCopper;
      return {
        zone,
        netCopper,
        incomeCopper: v.incomeCopper,
        sinkCopper: v.sinkCopper,
        estimatedHours,
        copperPerHour: Math.round(netCopper / estimatedHours),
        entryCount: v.count,
      };
    })
    .sort((a, b) => b.copperPerHour - a.copperPerHour)
    .slice(0, 12);

  let salesCount = 0;
  let wonCount = 0;
  let outbidCount = 0;
  let payoutCopper = 0;
  let buyoutCopper = 0;
  let biggestSaleCopper = 0;

  for (const tx of input.auctionRows) {
    const amount =
      typeof tx.amountCopper === "number" && Number.isFinite(tx.amountCopper) && tx.amountCopper > 0
        ? Math.round(tx.amountCopper)
        : 0;
    if (tx.action === "sold") {
      salesCount += 1;
      if (amount > biggestSaleCopper) biggestSaleCopper = amount;
    } else if (tx.action === "won") {
      wonCount += 1;
    } else if (tx.action === "outbid") {
      outbidCount += 1;
    } else if (tx.action === "payout") {
      payoutCopper += amount;
      if (amount > biggestSaleCopper) biggestSaleCopper = amount;
    } else if (tx.action === "buyout") {
      buyoutCopper += amount;
    }
  }

  const recentTransactions = [...input.auctionRows]
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 20)
    .map((tx) => ({
      characterName: tx.characterName,
      action: tx.action,
      itemName: tx.itemName ?? null,
      amountCopper:
        typeof tx.amountCopper === "number" && Number.isFinite(tx.amountCopper)
          ? Math.round(tx.amountCopper)
          : null,
      occurredAt: tx.occurredAt,
    }));

  const consumableCategoryCounts = new Map<string, number>();
  let totalConsumedCount = 0;
  for (const ev of input.consumableEvents) {
    if (ev.source === "use") {
      totalConsumedCount += 1;
      consumableCategoryCounts.set(
        ev.category,
        (consumableCategoryCounts.get(ev.category) ?? 0) + 1,
      );
    }
  }

  const netWorthSeries = buildNetWorthSeries(input.netWorthPoints);

  return {
    totalIncomeCopper,
    totalSinkCopper,
    netFlowCopper: totalIncomeCopper - totalSinkCopper,
    incomeByCategory,
    sinksByCategory,
    goldPerHourByZone,
    ahSummary: {
      salesCount,
      wonCount,
      outbidCount,
      payoutCopper,
      buyoutCopper,
      netCopper: payoutCopper - buyoutCopper,
      biggestSaleCopper,
      recentTransactions,
    },
    raidBurnSummary: {
      totalConsumedCount,
      totalRepairCopper,
      totalConsumableBuyCopper,
      raidRunsCount: input.raidRunsCount,
      avgRepairPerRunCopper:
        input.raidRunsCount > 0 ? Math.round(totalRepairCopper / input.raidRunsCount) : 0,
      byCategory: Array.from(consumableCategoryCounts.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
    },
    netWorthSeries,
    weeklySummary: {
      totalSpentCopper: weeklySpent,
      totalEarnedCopper: weeklyEarned,
      netCopper: weeklyEarned - weeklySpent,
      categoriesUsedCount: weeklyCategories.size,
      entriesCount: weeklyEntries,
    },
  };
}

function buildNetWorthSeries(points: NetWorthCharacterPoint[]): NetWorthSeriesPoint[] {
  if (points.length === 0) return [];

  const sorted = [...points].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const latestByChar = new Map<string, number>();
  const daySnapshots = new Map<string, Record<string, number>>();

  for (const pt of sorted) {
    const copper = Math.max(0, Math.round(Number(pt.moneyCopper) || 0));
    latestByChar.set(pt.characterId, copper);
    const day = toDayKey(pt.occurredAt);
    daySnapshots.set(day, Object.fromEntries(latestByChar.entries()));
  }

  return Array.from(daySnapshots.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-60)
    .map(([date, byCharacter]) => ({
      date,
      totalCopper: Object.values(byCharacter).reduce((sum, v) => sum + v, 0),
      byCharacter,
    }));
}
