import { desc, eq } from "drizzle-orm";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getDb, schema } from "@/db";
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
  const { region: rawRegion, slug } = await params;
  const regionParsed = RegionSchema.safeParse(rawRegion.toLowerCase());
  if (!regionParsed.success) {
    return renderGenericOgCard("Chronicle Not Found");
  }

  const resolved = await resolveChronicleCharacter({
    lookup: {
      kind: "canonical",
      region: regionParsed.data,
      slug: slug.toLowerCase(),
    },
    viewerUserId: null,
  });

  if (!resolved) {
    return renderGenericOgCard("Private Chronicle");
  }

  const db = getDb();
  const [latestEvent] = await db
    .select({ zoneName: schema.journeyEvents.zoneName })
    .from(schema.journeyEvents)
    .where(eq(schema.journeyEvents.characterId, resolved.character.id))
    .orderBy(desc(schema.journeyEvents.occurredAt))
    .limit(1);

  return renderChronicleOgCard(resolved.character, latestEvent?.zoneName ?? null);
}
