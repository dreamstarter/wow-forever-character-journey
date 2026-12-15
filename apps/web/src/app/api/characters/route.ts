import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { loadOwnedRosterCharacters } from "@/lib/chronicle/load-chronicle";
import { loadUserSyncTokenHealth } from "@/lib/sync/token-health";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const db = getDb();

    const [characters, recentSyncRuns, tokenHealth] = await Promise.all([
      loadOwnedRosterCharacters(user.userId),
      db
        .select()
        .from(schema.syncRuns)
        .where(eq(schema.syncRuns.userId, user.userId))
        .orderBy(desc(schema.syncRuns.createdAt))
        .limit(10),
      loadUserSyncTokenHealth(user.userId),
    ]);

    return NextResponse.json({
      characters,
      recentSyncRuns,
      tokenHealth,
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load characters." }, { status: 500 });
  }
}
