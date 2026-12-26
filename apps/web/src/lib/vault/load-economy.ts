import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  buildEconomyAnalytics,
  type AccountEconomyPayload,
  type AuctionTxInputRow,
  type ConsumableEventInputRow,
  type EconomyLedgerInputRow,
  type NetWorthCharacterPoint,
} from "./economy-analytics";

/**
 * Loads owner-only economy ledger data for the private Account Vault.
 * Strictly gated server-side: Free users receive only their net-worth curve + 7-day teaser summary.
 */
export async function loadAccountEconomy(
  userId: string,
  isSoloPro: boolean,
): Promise<AccountEconomyPayload> {
  const db = getDb();

  const characterRows = await db
    .select({
      id: schema.characters.id,
      firstName: schema.characters.firstName,
      surname: schema.characters.surname,
      classFile: schema.characters.classFile,
      currentMoneyCopper: schema.characters.currentMoneyCopper,
      lastAddonSyncAt: schema.characters.lastAddonSyncAt,
      createdAt: schema.characters.createdAt,
    })
    .from(schema.characters)
    .where(eq(schema.characters.userId, userId));

  const characterNames = characterRows.map((c) => ({
    id: c.id,
    name: `${c.firstName}-${c.surname}`,
    classFile: c.classFile,
  }));
  const nameById = new Map(characterNames.map((c) => [c.id, c.name]));
  const charIds = characterRows.map((c) => c.id);

  if (charIds.length === 0) {
    const empty = buildEconomyAnalytics({
      ledgerRows: [],
      auctionRows: [],
      consumableEvents: [],
      netWorthPoints: [],
      raidRunsCount: 0,
    });
    return {
      isSoloPro,
      hasLedgerEntries: false,
      characterNames,
      netWorthSeries: empty.netWorthSeries,
      weeklySummary: empty.weeklySummary,
      analytics: isSoloPro
        ? {
            totalIncomeCopper: empty.totalIncomeCopper,
            totalSinkCopper: empty.totalSinkCopper,
            netFlowCopper: empty.netFlowCopper,
            incomeByCategory: empty.incomeByCategory,
            sinksByCategory: empty.sinksByCategory,
            goldPerHourByZone: empty.goldPerHourByZone,
            ahSummary: empty.ahSummary,
            raidBurnSummary: empty.raidBurnSummary,
          }
        : null,
    };
  }

  const [ledgerDbRows, auctionDbRows, snapshotMoneyRows, consumableDbRows, runDbRows] =
    await Promise.all([
      db
        .select()
        .from(schema.economyLedgerEntries)
        .where(eq(schema.economyLedgerEntries.userId, userId))
        .orderBy(desc(schema.economyLedgerEntries.occurredAt))
        .limit(2000)
        .catch(() => []),
      isSoloPro
        ? db
            .select()
            .from(schema.auctionTransactions)
            .where(eq(schema.auctionTransactions.userId, userId))
            .orderBy(desc(schema.auctionTransactions.occurredAt))
            .limit(500)
            .catch(() => [])
        : Promise.resolve([]),
      db
        .select({
          characterId: schema.characterSnapshots.characterId,
          capturedAt: schema.characterSnapshots.capturedAt,
          moneyCopper: schema.characterSnapshots.moneyCopper,
        })
        .from(schema.characterSnapshots)
        .where(inArray(schema.characterSnapshots.characterId, charIds))
        .orderBy(asc(schema.characterSnapshots.capturedAt))
        .limit(1500)
        .catch(() => []),
      isSoloPro
        ? db
            .select({
              characterId: schema.journeyEvents.characterId,
              occurredAt: schema.journeyEvents.occurredAt,
              instanceName: schema.journeyEvents.instanceName,
              payload: schema.journeyEvents.payload,
            })
            .from(schema.journeyEvents)
            .where(
              and(
                inArray(schema.journeyEvents.characterId, charIds),
                eq(schema.journeyEvents.eventType, "CONSUMABLE_SPEND"),
              ),
            )
            .orderBy(desc(schema.journeyEvents.occurredAt))
            .limit(1000)
            .catch(() => [])
        : Promise.resolve([]),
      isSoloPro
        ? db
            .select({ id: schema.instanceRuns.id })
            .from(schema.instanceRuns)
            .where(inArray(schema.instanceRuns.characterId, charIds))
            .catch(() => [])
        : Promise.resolve([]),
    ]);

  let ledgerRows: EconomyLedgerInputRow[] = ledgerDbRows.map((row) => ({
    characterId: row.characterId,
    characterName: nameById.get(row.characterId) ?? "Unknown",
    category: row.category,
    subCategory: row.subCategory,
    deltaCopper: row.deltaCopper,
    zoneName: row.zoneName,
    instanceName: row.instanceName,
    occurredAt: row.occurredAt.toISOString(),
    sessionId: row.sessionId,
  }));

  // Backfill seamlessly from legacy MONEY_DELTA journey_events when dedicated ledger table is empty
  if (ledgerRows.length === 0) {
    const legacyMoneyEvents = await db
      .select({
        characterId: schema.journeyEvents.characterId,
        occurredAt: schema.journeyEvents.occurredAt,
        zoneName: schema.journeyEvents.zoneName,
        instanceName: schema.journeyEvents.instanceName,
        payload: schema.journeyEvents.payload,
      })
      .from(schema.journeyEvents)
      .where(
        and(
          inArray(schema.journeyEvents.characterId, charIds),
          eq(schema.journeyEvents.eventType, "MONEY_DELTA"),
        ),
      )
      .orderBy(desc(schema.journeyEvents.occurredAt))
      .limit(1500)
      .catch(() => []);

    ledgerRows = legacyMoneyEvents
      .map((ev): EconomyLedgerInputRow | null => {
        const p = ev.payload ?? {};
        const delta =
          typeof p.deltaCopper === "number" && Number.isFinite(p.deltaCopper)
            ? Math.round(p.deltaCopper)
            : 0;
        if (delta === 0) return null;
        return {
          characterId: ev.characterId,
          characterName: nameById.get(ev.characterId) ?? "Unknown",
          category: typeof p.category === "string" ? p.category : null,
          subCategory: typeof p.subCategory === "string" ? p.subCategory : null,
          deltaCopper: delta,
          zoneName: ev.zoneName,
          instanceName: ev.instanceName,
          occurredAt: ev.occurredAt.toISOString(),
          sessionId: typeof p.sessionId === "string" ? p.sessionId : null,
        };
      })
      .filter((x): x is EconomyLedgerInputRow => x !== null);
  }

  const auctionRows: AuctionTxInputRow[] = auctionDbRows.map((row) => ({
    characterId: row.characterId,
    characterName: nameById.get(row.characterId) ?? "Unknown",
    action: row.action,
    itemName: row.itemName,
    amountCopper: row.amountCopper,
    occurredAt: row.occurredAt.toISOString(),
  }));

  const consumableEvents: ConsumableEventInputRow[] = consumableDbRows.map((ev) => {
    const p = ev.payload ?? {};
    return {
      characterId: ev.characterId,
      category: typeof p.category === "string" ? p.category : "other",
      source: typeof p.source === "string" ? p.source : "use",
      itemName: typeof p.itemName === "string" ? p.itemName : null,
      instanceName: ev.instanceName,
      occurredAt: ev.occurredAt.toISOString(),
    };
  });

  const netWorthPoints: NetWorthCharacterPoint[] = [];
  for (const snap of snapshotMoneyRows) {
    if (typeof snap.moneyCopper === "number" && snap.moneyCopper >= 0) {
      netWorthPoints.push({
        characterId: snap.characterId,
        characterName: nameById.get(snap.characterId) ?? "Unknown",
        occurredAt: snap.capturedAt.toISOString(),
        moneyCopper: snap.moneyCopper,
      });
    }
  }
  for (const char of characterRows) {
    const ts = char.lastAddonSyncAt ?? char.createdAt;
    netWorthPoints.push({
      characterId: char.id,
      characterName: nameById.get(char.id) ?? "Unknown",
      occurredAt: ts.toISOString(),
      moneyCopper: Math.max(0, char.currentMoneyCopper ?? 0),
    });
  }

  const computed = buildEconomyAnalytics({
    ledgerRows,
    auctionRows,
    consumableEvents,
    netWorthPoints,
    raidRunsCount: runDbRows.length,
  });

  return {
    isSoloPro,
    hasLedgerEntries: ledgerRows.length > 0,
    characterNames,
    netWorthSeries: computed.netWorthSeries,
    weeklySummary: computed.weeklySummary,
    analytics: isSoloPro
      ? {
          totalIncomeCopper: computed.totalIncomeCopper,
          totalSinkCopper: computed.totalSinkCopper,
          netFlowCopper: computed.netFlowCopper,
          incomeByCategory: computed.incomeByCategory,
          sinksByCategory: computed.sinksByCategory,
          goldPerHourByZone: computed.goldPerHourByZone,
          ahSummary: computed.ahSummary,
          raidBurnSummary: computed.raidBurnSummary,
        }
      : null,
  };
}
