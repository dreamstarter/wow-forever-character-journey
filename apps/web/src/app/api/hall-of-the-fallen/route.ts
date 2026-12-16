import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope") ?? "all";
    const sort = url.searchParams.get("sort") ?? "date";
    const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "24", 10);
    const rawOffset = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 50) : 24;
    const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

    const user = await getOptionalSessionUser();
    const db = getDb();

    const publicDirectoryPredicate = and(
      eq(schema.characters.isPublic, true),
      eq(schema.characters.allowDirectoryListing, true),
    )!;
    let visibilityPredicate = publicDirectoryPredicate;
    if (scope === "mine") {
      if (!user) {
        return NextResponse.json({ entries: [], total: 0, limit, offset });
      }
      visibilityPredicate = eq(schema.characters.userId, user.userId);
    } else if (scope === "all" && user) {
      visibilityPredicate = or(
        publicDirectoryPredicate,
        eq(schema.characters.userId, user.userId),
      )!;
    }

    const baseCondition = and(
      eq(schema.characters.isHardcore, true),
      eq(schema.characters.hcStatus, "fallen"),
      visibilityPredicate,
    );

    const orderClauses =
      sort === "level"
        ? [
            sql`${schema.characters.fallenLevel} DESC NULLS LAST`,
            desc(schema.characters.currentLevel),
            sql`${schema.characters.fallenAt} DESC NULLS LAST`,
          ]
        : sort === "played"
          ? [
              desc(schema.characters.totalPlayedSeconds),
              sql`${schema.characters.fallenAt} DESC NULLS LAST`,
            ]
          : [
              sql`${schema.characters.fallenAt} DESC NULLS LAST`,
              desc(schema.characters.createdAt),
            ];

    const fallenRows = await db
      .select({
        id: schema.characters.id,
        shareId: schema.characters.shareId,
        region: schema.characters.region,
        firstName: schema.characters.firstName,
        surname: schema.characters.surname,
        slug: schema.characters.slug,
        classFile: schema.characters.classFile,
        raceFile: schema.characters.raceFile,
        faction: schema.characters.faction,
        fallenAt: schema.characters.fallenAt,
        fallenEventId: schema.characters.fallenEventId,
        fallenLevel: schema.characters.fallenLevel,
        fallenZone: schema.characters.fallenZone,
        fallenKiller: schema.characters.fallenKiller,
        fallenEpitaph: schema.characters.fallenEpitaph,
        currentLevel: schema.characters.currentLevel,
        totalPlayedSeconds: schema.characters.totalPlayedSeconds,
        isPublic: schema.characters.isPublic,
        bnetVerifiedOwner: schema.characters.bnetVerifiedOwner,
        avatarUrl: schema.characters.avatarUrl,
      })
      .from(schema.characters)
      .where(baseCondition)
      .orderBy(...orderClauses)
      .limit(limit)
      .offset(offset);

    const eventIds = fallenRows
      .map((row) => row.fallenEventId)
      .filter((id): id is string => Boolean(id));

    const screenshotMap = new Map<string, { storagePath: string; caption: string | null }>();
    if (eventIds.length > 0) {
      const shots = await db
        .select({
          eventId: schema.screenshots.eventId,
          storagePath: schema.screenshots.storagePath,
          caption: schema.screenshots.caption,
        })
        .from(schema.screenshots)
        .where(inArray(schema.screenshots.eventId, eventIds));

      for (const shot of shots) {
        if (shot.eventId && !screenshotMap.has(shot.eventId)) {
          screenshotMap.set(shot.eventId, {
            storagePath: shot.storagePath,
            caption: shot.caption,
          });
        }
      }
    }

    const admin = screenshotMap.size > 0 ? createAdminSupabaseClient() : null;
    const entries = await Promise.all(
      fallenRows.map(async (row) => {
        const shotMeta = row.fallenEventId ? screenshotMap.get(row.fallenEventId) : undefined;
        let deathScreenshotUrl: string | null = null;
        if (shotMeta && admin) {
          const { data } = await admin.storage
            .from("screenshots")
            .createSignedUrl(shotMeta.storagePath, 3600);
          deathScreenshotUrl = data?.signedUrl ?? null;
        }

        const chroniclePath =
          row.isPublic && row.bnetVerifiedOwner
            ? `/c/${row.region}/${row.slug}`
            : `/c/s/${row.shareId}`;

        return {
          ...row,
          chroniclePath,
          deathScreenshotUrl,
          deathCaption: shotMeta?.caption ?? null,
        };
      }),
    );

    return NextResponse.json({
      entries,
      limit,
      offset,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Failed to load Hall of the Fallen.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
