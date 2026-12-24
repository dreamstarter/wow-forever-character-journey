import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { RegionSchema } from "@hearth-and-trail/shared";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { normalizeFactionSlug } from "@/lib/community/slugs";

const ClaimSchema = z.object({
  region: RegionSchema,
  faction: z.string().min(1),
  guildSlug: z.string().min(1).max(120),
});

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await request.json().catch(() => null);
    const parsed = ClaimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid guild claim payload.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const region = parsed.data.region;
    const faction = normalizeFactionSlug(parsed.data.faction);
    const guildSlug = parsed.data.guildSlug.toLowerCase();
    const db = getDb();

    // Verify authenticated user owns a character in this guild
    const [ownedChar] = await db
      .select({
        id: schema.characters.id,
        guildName: schema.characters.guildName,
      })
      .from(schema.characters)
      .where(
        and(
          eq(schema.characters.userId, user.userId),
          eq(schema.characters.region, region),
          sql`lower(${schema.characters.faction}) = ${faction}`,
          eq(schema.characters.guildSlug, guildSlug),
        ),
      )
      .limit(1);

    if (!ownedChar) {
      return NextResponse.json(
        { error: "You must own a synced character in this guild to claim its Guild Museum." },
        { status: 403 },
      );
    }

    const [existing] = await db
      .select({ id: schema.guildMuseums.id })
      .from(schema.guildMuseums)
      .where(
        and(
          eq(schema.guildMuseums.region, region),
          eq(schema.guildMuseums.faction, faction),
          eq(schema.guildMuseums.guildSlug, guildSlug),
        ),
      )
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { error: "This Guild Museum has already been claimed.", museumId: existing.id },
        { status: 409 },
      );
    }

    const [created] = await db
      .insert(schema.guildMuseums)
      .values({
        region,
        faction,
        guildSlug,
        guildName: ownedChar.guildName ?? guildSlug,
        ownerUserId: user.userId,
        planTier: "free",
      })
      .returning({ id: schema.guildMuseums.id });

    await db.insert(schema.guildMuseumMembers).values({
      guildMuseumId: created!.id,
      userId: user.userId,
      role: "gm",
    });

    return NextResponse.json({ museumId: created!.id }, { status: 201 });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to claim Guild Museum." }, { status: 500 });
  }
}
