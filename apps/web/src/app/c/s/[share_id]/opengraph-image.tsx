import { desc, eq, sql } from "drizzle-orm";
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

export default async function ShareChronicleOgImage({
  params,
}: {
  params: Promise<{ share_id: string }>;
}) {
  const { share_id } = await params;

  const resolved = await resolveChronicleCharacter({
    lookup: {
      kind: "share",
      shareId: share_id,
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
