import { desc, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const db = getDb();

    const characters = await db
      .select()
      .from(schema.characters)
      .where(eq(schema.characters.userId, user.userId))
      .orderBy(desc(schema.characters.lastAddonSyncAt), desc(schema.characters.currentLevel));

    const charIds = characters.map((c) => c.id);
    const eventCounts = new Map<string, number>();
    const snapshotCounts = new Map<string, number>();
    const screenshotCounts = new Map<string, number>();

    if (charIds.length > 0) {
      const [evRows, snapRows, shotRows] = await Promise.all([
        db
          .select({
            characterId: schema.journeyEvents.characterId,
            count: sql<number>`count(*)::int`,
          })
          .from(schema.journeyEvents)
          .where(inArray(schema.journeyEvents.characterId, charIds))
          .groupBy(schema.journeyEvents.characterId),
        db
          .select({
            characterId: schema.characterSnapshots.characterId,
            count: sql<number>`count(*)::int`,
          })
          .from(schema.characterSnapshots)
          .where(inArray(schema.characterSnapshots.characterId, charIds))
          .groupBy(schema.characterSnapshots.characterId),
        db
          .select({
            characterId: schema.screenshots.characterId,
            count: sql<number>`count(*)::int`,
          })
          .from(schema.screenshots)
          .where(inArray(schema.screenshots.characterId, charIds))
          .groupBy(schema.screenshots.characterId),
      ]);

      for (const r of evRows) eventCounts.set(r.characterId, r.count);
      for (const r of snapRows) snapshotCounts.set(r.characterId, r.count);
      for (const r of shotRows) screenshotCounts.set(r.characterId, r.count);
    }

    const recentSyncRuns = await db
      .select()
      .from(schema.syncRuns)
      .where(eq(schema.syncRuns.userId, user.userId))
      .orderBy(desc(schema.syncRuns.createdAt))
      .limit(10);

    return NextResponse.json({
      characters: characters.map((char) => ({
        ...char,
        counts: {
          events: eventCounts.get(char.id) ?? 0,
          snapshots: snapshotCounts.get(char.id) ?? 0,
          screenshots: screenshotCounts.get(char.id) ?? 0,
        },
      })),
      recentSyncRuns,
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load characters." }, { status: 500 });
  }
}
