import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { requireSessionUser } from "@/lib/auth/resolve-request-user";
import { hydrateCharacterFromBattleNet } from "@/lib/battlenet/hydration";
import { handleApiError, parseRegionParam } from "@/lib/http/api-helpers";

export async function POST(
  request: Request,
  context: { params: Promise<{ region: string; slug: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { region: rawRegion, slug } = await context.params;
    const regionParsed = parseRegionParam(rawRegion);
    if (!regionParsed.ok) return regionParsed.response;

    const body = (await request.json().catch(() => ({}))) as { force?: boolean };
    const db = getDb();
    const [owned] = await db
      .select({ id: schema.characters.id })
      .from(schema.characters)
      .where(
        and(
          eq(schema.characters.userId, user.userId),
          eq(schema.characters.region, regionParsed.region),
          eq(schema.characters.slug, slug.toLowerCase()),
        ),
      )
      .limit(1);

    if (!owned) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }

    const result = await hydrateCharacterFromBattleNet(owned.id, {
      force: Boolean(body?.force),
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, "Failed to refresh character from Battle.net.");
  }
}
