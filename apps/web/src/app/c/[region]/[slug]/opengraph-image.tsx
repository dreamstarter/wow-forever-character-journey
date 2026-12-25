import { and, desc, eq } from "drizzle-orm";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getDb, schema } from "@/db";
import { resolveChronicleCharacter } from "@/lib/chronicle/load-chronicle";
import {
  OG_SIZE,
  renderChronicleOgCard,
  renderGenericOgCard,
} from "@/lib/og/chronicle-card";
import { loadCharacterOgSummary, renderImportedRowOgCard } from "@/lib/og/load-og-data";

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
      const { lastZone, summaryStats } = await loadCharacterOgSummary(resolved.character.id);
      return renderChronicleOgCard(resolved.character, lastZone, summaryStats);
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

  return renderImportedRowOgCard(imported, `/c/${regionSlug}/${slug}`);
}
