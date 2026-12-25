import { and, eq } from "drizzle-orm";
import { schema, type getDb } from "@/db";

export type GuildMuseumRole = "gm" | "officer" | "member";
type GuildMuseumRow = typeof schema.guildMuseums.$inferSelect;
type DbClient = ReturnType<typeof getDb>;

/**
 * Resolves a signed-in user's role within a claimed Guild Museum without leaking secrets.
 */
export async function resolveGuildMuseumRole(
  db: DbClient,
  museum: { id: string; ownerUserId: string },
  userId: string,
): Promise<GuildMuseumRole | null> {
  if (museum.ownerUserId === userId) {
    return "gm";
  }

  const [memberRow] = await db
    .select({ role: schema.guildMuseumMembers.role })
    .from(schema.guildMuseumMembers)
    .where(
      and(
        eq(schema.guildMuseumMembers.guildMuseumId, museum.id),
        eq(schema.guildMuseumMembers.userId, userId),
      ),
    )
    .limit(1);

  if (
    memberRow?.role === "gm" ||
    memberRow?.role === "officer" ||
    memberRow?.role === "member"
  ) {
    return memberRow.role;
  }

  return null;
}

/**
 * Loads a Guild Museum and verifies the user is the owner/GM or an officer.
 */
export async function requireGuildMuseumOfficer(
  db: DbClient,
  guildMuseumId: string,
  userId: string,
  forbiddenMessage = "Only the GM or an officer can manage this Guild Museum.",
): Promise<
  | { ok: true; museum: GuildMuseumRow; role: "gm" | "officer" }
  | { ok: false; status: 404 | 403; error: string }
> {
  const [museum] = await db
    .select()
    .from(schema.guildMuseums)
    .where(eq(schema.guildMuseums.id, guildMuseumId))
    .limit(1);

  if (!museum) {
    return { ok: false, status: 404, error: "Guild museum not found." };
  }

  const role = await resolveGuildMuseumRole(db, museum, userId);
  if (role !== "gm" && role !== "officer") {
    return { ok: false, status: 403, error: forbiddenMessage };
  }

  return { ok: true, museum, role };
}
