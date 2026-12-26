import { and, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

export interface CollectionRarityLookupItem {
  kind: "mount" | "pet" | "title";
  collectionId: number;
}

const RARITY_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export function makeCollectionRarityKey(
  kind: "mount" | "pet" | "title",
  collectionId: number,
): string {
  return `${kind}:${collectionId}`;
}

/**
 * Recomputes platform-wide `collection_rarity_stats` from `character_collections`.
 * Safe to invoke on cache miss/staleness; swallows errors so reads degrade cleanly.
 */
async function refreshCollectionRarityStats(): Promise<void> {
  const db = getDb();
  const [totalRow] = await db
    .select({
      total: sql<number>`count(distinct ${schema.characterCollections.characterId})::int`,
    })
    .from(schema.characterCollections);

  const totalCharacters = totalRow?.total ?? 0;
  if (totalCharacters <= 0) {
    return;
  }

  const aggregated = await db
    .select({
      kind: schema.characterCollections.kind,
      collectionId: schema.characterCollections.collectionId,
      name: sql<string>`max(${schema.characterCollections.name})`,
      ownerCount: sql<number>`count(distinct ${schema.characterCollections.characterId})::int`,
    })
    .from(schema.characterCollections)
    .groupBy(schema.characterCollections.kind, schema.characterCollections.collectionId);

  const now = new Date();
  for (const row of aggregated) {
    const pct = Number(Math.min(100, Math.max(0, (row.ownerCount / totalCharacters) * 100)).toFixed(2));
    await db
      .insert(schema.collectionRarityStats)
      .values({
        kind: row.kind,
        collectionId: row.collectionId,
        name: row.name,
        ownerCount: row.ownerCount,
        totalCharacters,
        rarityPct: pct.toFixed(2),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          schema.collectionRarityStats.kind,
          schema.collectionRarityStats.collectionId,
        ],
        set: {
          name: row.name,
          ownerCount: row.ownerCount,
          totalCharacters,
          rarityPct: pct.toFixed(2),
          updatedAt: now,
        },
      });
  }
}

/**
 * Returns a map of `"${kind}:${collectionId}" -> rarityPct (0..100)` using cached
 * `collection_rarity_stats` (refreshed automatically if empty or older than 6 hours).
 */
export async function loadCollectionRarityMap(
  items: readonly CollectionRarityLookupItem[],
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (items.length === 0) {
    return result;
  }

  try {
    const db = getDb();
    const ids = Array.from(new Set(items.map((it) => it.collectionId)));
    const kinds = Array.from(new Set(items.map((it) => it.kind)));

    let rows = await db
      .select()
      .from(schema.collectionRarityStats)
      .where(
        and(
          inArray(schema.collectionRarityStats.kind, kinds),
          inArray(schema.collectionRarityStats.collectionId, ids),
        ),
      );

    const newestUpdatedAt = rows.reduce((maxMs, r) => {
      const ms = r.updatedAt.getTime();
      return ms > maxMs ? ms : maxMs;
    }, 0);

    if (rows.length === 0 || Date.now() - newestUpdatedAt > RARITY_CACHE_TTL_MS) {
      await refreshCollectionRarityStats();
      rows = await db
        .select()
        .from(schema.collectionRarityStats)
        .where(
          and(
            inArray(schema.collectionRarityStats.kind, kinds),
            inArray(schema.collectionRarityStats.collectionId, ids),
          ),
        );
    }

    for (const row of rows) {
      const pct = Number.parseFloat(row.rarityPct);
      if (Number.isFinite(pct)) {
        result.set(makeCollectionRarityKey(row.kind as "mount" | "pet" | "title", row.collectionId), pct);
      }
    }
  } catch {
    // Degrade cleanly if table does not exist yet or query fails
  }

  return result;
}
