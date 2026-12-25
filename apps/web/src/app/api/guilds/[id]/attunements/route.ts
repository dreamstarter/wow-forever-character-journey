import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { isGuildMuseumSubscriptionActive } from "@/lib/billing/entitlements";
import { enrichRosterRows } from "@/lib/chronicle/load-chronicle";
import { resolveGuildMuseumRole } from "@/lib/guild/authorization";
import {
  loadGuildAttunements,
  loadOptedInGuildMembersForMuseum,
} from "@/lib/guild/utility-loaders";
import { handleApiError, parseUuidParam } from "@/lib/http/api-helpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const idParsed = parseUuidParam(id, "Invalid guild museum ID.");
    if (!idParsed.ok) return idParsed.response;

    const db = getDb();
    const [museum] = await db
      .select()
      .from(schema.guildMuseums)
      .where(eq(schema.guildMuseums.id, idParsed.id))
      .limit(1);

    if (!museum) {
      return NextResponse.json({ error: "Guild Museum not found." }, { status: 404 });
    }

    const user = await getOptionalSessionUser().catch(() => null);
    if (museum.isPrivate) {
      const role = user ? await resolveGuildMuseumRole(db, museum, user.userId) : null;
      if (!role) {
        return NextResponse.json({ error: "Private Guild Museum." }, { status: 403 });
      }
    }

    const isMuseumPro = isGuildMuseumSubscriptionActive(museum);
    const memberRows = await loadOptedInGuildMembersForMuseum(db, museum);
    const members = await enrichRosterRows(memberRows);
    const attunements = await loadGuildAttunements(
      db,
      members.map((m) => m.id),
      members,
      isMuseumPro,
    );

    return NextResponse.json(attunements);
  } catch (err) {
    return handleApiError(err, "Failed to load guild attunement matrix.");
  }
}
