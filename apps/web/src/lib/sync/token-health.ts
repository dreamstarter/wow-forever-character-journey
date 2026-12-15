import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SyncTokenHealthSummary } from "./diagnostics";

/**
 * Computes active/revoked Personal Sync Token counts for the Sync Center diagnostic panel
 * without ever querying or returning raw secret hashes.
 */
export async function loadUserSyncTokenHealth(
  userId: string,
): Promise<SyncTokenHealthSummary> {
  const db = getDb();
  const rows = await db
    .select({
      revokedAt: schema.syncTokens.revokedAt,
      lastUsedAt: schema.syncTokens.lastUsedAt,
    })
    .from(schema.syncTokens)
    .where(eq(schema.syncTokens.userId, userId));

  let activeCount = 0;
  let revokedCount = 0;
  let latestUsedMs: number | null = null;

  for (const row of rows) {
    if (row.revokedAt === null) {
      activeCount += 1;
    } else {
      revokedCount += 1;
    }
    if (row.lastUsedAt) {
      const ms = row.lastUsedAt.getTime();
      if (latestUsedMs === null || ms > latestUsedMs) {
        latestUsedMs = ms;
      }
    }
  }

  return {
    activeCount,
    revokedCount,
    lastUsedAt: latestUsedMs !== null ? new Date(latestUsedMs).toISOString() : null,
  };
}
