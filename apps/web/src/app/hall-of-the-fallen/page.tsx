import type { Metadata } from "next";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import {
  HallOfTheFallenClient,
  type FallenEntryDto,
} from "@/components/hall/hall-of-the-fallen-client";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { loadHardcoreCohortOverview } from "@/lib/chronicle/benchmarks-loader";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const metadata: Metadata = {
  title: "Hall of the Fallen — Hearth and Trail",
  description:
    "Hardcore memorials honoring fallen World of Warcraft: Forever heroes, their final moments, killer attributions, and level milestones.",
  openGraph: {
    title: "Hall of the Fallen — Hearth and Trail",
    description:
      "Hardcore memorials honoring fallen World of Warcraft: Forever heroes, their final moments, and survival journeys.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Hall of the Fallen — Hearth and Trail",
    description:
      "Hardcore memorials honoring fallen World of Warcraft: Forever heroes and their final moments.",
  },
};

export const dynamic = "force-dynamic";

export default async function HallOfTheFallenPage() {
  const user = await getOptionalSessionUser().catch(() => null);
  const db = getDb();

  const publicDirectoryPredicate = and(
    eq(schema.characters.isPublic, true),
    eq(schema.characters.allowDirectoryListing, true),
  )!;
  const visibilityPredicate = user
    ? or(publicDirectoryPredicate, eq(schema.characters.userId, user.userId))!
    : publicDirectoryPredicate;

  const [fallenRows, cohortOverview] = await Promise.all([
    db
      .select()
      .from(schema.characters)
      .where(
        and(
          eq(schema.characters.isHardcore, true),
          eq(schema.characters.hcStatus, "fallen"),
          visibilityPredicate,
        ),
      )
      .orderBy(sql`${schema.characters.fallenAt} DESC NULLS LAST`, desc(schema.characters.createdAt))
      .limit(24),
    loadHardcoreCohortOverview().catch(() => null),
  ]);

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
  const initialEntries: FallenEntryDto[] = await Promise.all(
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
        id: row.id,
        shareId: row.shareId,
        region: row.region,
        firstName: row.firstName,
        surname: row.surname,
        slug: row.slug,
        classFile: row.classFile,
        raceFile: row.raceFile,
        faction: row.faction,
        fallenAt: row.fallenAt ? row.fallenAt.toISOString() : null,
        fallenLevel: row.fallenLevel,
        fallenZone: row.fallenZone,
        fallenKiller: row.fallenKiller,
        fallenEpitaph: row.fallenEpitaph,
        currentLevel: row.currentLevel,
        totalPlayedSeconds: row.totalPlayedSeconds,
        isPublic: row.isPublic,
        bnetVerifiedOwner: row.bnetVerifiedOwner,
        avatarUrl: row.avatarUrl,
        chroniclePath,
        deathScreenshotUrl,
        deathCaption: shotMeta?.caption ?? null,
      };
    }),
  );

  return (
    <HallOfTheFallenClient
      isAuthenticated={Boolean(user)}
      initialEntries={initialEntries}
      cohortOverview={cohortOverview}
    />
  );
}
