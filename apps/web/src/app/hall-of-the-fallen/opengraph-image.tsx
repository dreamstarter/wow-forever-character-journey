import { and, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { OG_SIZE, renderFallenHallOgCard } from "@/lib/og/chronicle-card";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function HallOfTheFallenOgImage() {
  try {
    const db = getDb();
    const fallenCondition = and(
      eq(schema.characters.isHardcore, true),
      eq(schema.characters.hcStatus, "fallen"),
      eq(schema.characters.isPublic, true),
    );

    const [countRows, latestRows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.characters)
        .where(fallenCondition),
      db
        .select({
          firstName: schema.characters.firstName,
          surname: schema.characters.surname,
          fallenLevel: schema.characters.fallenLevel,
          currentLevel: schema.characters.currentLevel,
          fallenZone: schema.characters.fallenZone,
        })
        .from(schema.characters)
        .where(fallenCondition)
        .orderBy(desc(schema.characters.fallenAt))
        .limit(1),
    ]);

    const latest = latestRows[0];
    return renderFallenHallOgCard({
      totalFallen: countRows[0]?.count ?? 0,
      latestHeroName: latest ? `${latest.firstName} ${latest.surname}`.trim() : undefined,
      latestHeroLevel: latest ? (latest.fallenLevel ?? latest.currentLevel) : null,
      latestHeroZone: latest?.fallenZone ?? null,
    });
  } catch {
    return renderFallenHallOgCard({ totalFallen: 0 });
  }
}
