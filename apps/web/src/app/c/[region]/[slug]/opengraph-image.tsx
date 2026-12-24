import { and, desc, eq, sql } from "drizzle-orm";
import { RegionSchema } from "@hearth-and-trail/shared";
import { ExportChroniclePayloadSchema } from "@hearth-and-trail/shared/export-codec";
import { getDb, schema } from "@/db";
import { buildWorkspaceFromImportPayload } from "@/lib/chronicle/import-adapter";
import { resolveChronicleCharacter } from "@/lib/chronicle/load-chronicle";
import {
  OG_SIZE,
  renderChronicleOgCard,
  renderGenericOgCard,
} from "@/lib/og/chronicle-card";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function CanonicalChronicleOgImage({
  params,
}: {
  params: Promise<{ region: string; slug: string }>;
}) {
  const { region: rawRegion, slug: rawSlug } = await params;
  const regionSlug = rawRegion.toLowerCase();
  const slug = rawSlug.toLowerCase();
  const regionParsed = RegionSchema.safeParse(regionSlug);
  const db = getDb();

  if (regionParsed.success) {
    const resolved = await resolveChronicleCharacter({
      lookup: {
        kind: "canonical",
        region: regionParsed.data,
        slug,
      },
      viewerUserId: null,
    });

    if (resolved) {
      const [latestEvent] = await db
        .select({ zoneName: schema.journeyEvents.zoneName })
        .from(schema.journeyEvents)
        .where(eq(schema.journeyEvents.characterId, resolved.character.id))
        .orderBy(desc(schema.journeyEvents.occurredAt))
        .limit(1);

      const [counts] = await db
        .select({
          totalDeaths: sql<number>`count(*) filter (where ${schema.journeyEvents.eventType} = 'DEATH')::int`,
          bossKills: sql<number>`count(*) filter (where ${schema.journeyEvents.eventType} = 'BOSS_KILL')::int`,
        })
        .from(schema.journeyEvents)
        .where(eq(schema.journeyEvents.characterId, resolved.character.id));

      return renderChronicleOgCard(resolved.character, latestEvent?.zoneName ?? null, {
        totalDeaths: counts?.totalDeaths ?? 0,
        bossKills: counts?.bossKills ?? 0,
      });
    }
  }

  const [imported] = await db
    .select()
    .from(schema.importedChronicles)
    .where(
      and(
        eq(schema.importedChronicles.realmSlug, regionSlug),
        eq(schema.importedChronicles.characterSlug, slug),
      ),
    )
    .orderBy(desc(schema.importedChronicles.createdAt))
    .limit(1);

  if (!imported) {
    return renderGenericOgCard("Private Chronicle");
  }

  const parsed = ExportChroniclePayloadSchema.safeParse(imported.payload);
  if (!parsed.success) {
    return renderGenericOgCard("Chronicle Unavailable");
  }

  const workspace = buildWorkspaceFromImportPayload(parsed.data, {
    importId: imported.shortId,
    sharePath: `/c/${regionSlug}/${slug}`,
    createdAt: imported.createdAt.toISOString(),
  });

  return renderChronicleOgCard(workspace.character, imported.lastZone, {
    totalDeaths: imported.totalDeaths,
    bossKills: imported.bossKills,
    topLootName: imported.topLootName,
    topLootQuality: imported.topLootQuality,
  });
}
