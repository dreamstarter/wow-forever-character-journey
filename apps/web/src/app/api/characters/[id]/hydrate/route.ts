import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { hydrateCharacterFromBattleNet } from "@/lib/battlenet/hydration";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as { force?: boolean };

    const db = getDb();
    const [owned] = await db
      .select({ id: schema.characters.id })
      .from(schema.characters)
      .where(and(eq(schema.characters.id, id), eq(schema.characters.userId, user.userId)))
      .limit(1);

    if (!owned) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }

    const result = await hydrateCharacterFromBattleNet(owned.id, {
      force: Boolean(body?.force),
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json(
      {
        error: "Failed to hydrate character from Battle.net.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
