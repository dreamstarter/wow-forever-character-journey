import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  ensureProfileExists,
  requireSessionUser,
  UnauthorizedError,
} from "@/lib/auth/resolve-request-user";

const ReportSchema = z.object({
  characterId: z.string().uuid("Valid character ID required."),
  reason: z.enum([
    "impossible_pace",
    "tampered_played",
    "armory_mismatch",
    "other",
  ]),
  details: z.string().trim().max(500).optional(),
});

const AUTO_FLAG_REPORT_THRESHOLD = 3;

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await request.json().catch(() => null);
    const parsed = ReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid report payload.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    await ensureProfileExists(
      db,
      user.userId,
      user.displayName ?? user.email?.split("@")[0],
    );

    const [target] = await db
      .select({
        id: schema.characters.id,
        isPublic: schema.characters.isPublic,
        leaderboardOptIn: schema.characters.leaderboardOptIn,
      })
      .from(schema.characters)
      .where(eq(schema.characters.id, parsed.data.characterId))
      .limit(1);

    if (!target || !target.isPublic || !target.leaderboardOptIn) {
      return NextResponse.json(
        { error: "Leaderboard entry not found." },
        { status: 404 },
      );
    }

    const [inserted] = await db
      .insert(schema.leaderboardReports)
      .values({
        characterId: parsed.data.characterId,
        reporterUserId: user.userId,
        reason: parsed.data.reason,
        details: parsed.data.details || null,
      })
      .onConflictDoNothing({
        target: [
          schema.leaderboardReports.characterId,
          schema.leaderboardReports.reporterUserId,
        ],
      })
      .returning({ id: schema.leaderboardReports.id });

    if (!inserted) {
      return NextResponse.json(
        { error: "You have already reported this leaderboard entry." },
        { status: 409 },
      );
    }

    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.leaderboardReports)
      .where(eq(schema.leaderboardReports.characterId, parsed.data.characterId));

    const totalReports = Number(countRow?.count ?? 1);
    let autoFlagged = false;
    if (totalReports >= AUTO_FLAG_REPORT_THRESHOLD) {
      await db
        .update(schema.characters)
        .set({
          moderationStatus: "flagged",
          moderationNote: `Auto-flagged for review after ${totalReports} community anomaly reports.`,
        })
        .where(
          and(
            eq(schema.characters.id, parsed.data.characterId),
            eq(schema.characters.moderationStatus, "active"),
          ),
        );
      autoFlagged = true;
    }

    return NextResponse.json(
      { reported: true, totalReports, autoFlagged },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Failed to submit leaderboard report." },
      { status: 500 },
    );
  }
}
