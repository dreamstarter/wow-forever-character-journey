import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { requireSessionUser } from "@/lib/auth/resolve-request-user";
import { handleApiError, parseUuidParam } from "@/lib/http/api-helpers";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    const idParsed = parseUuidParam(id, "Invalid preset ID.");
    if (!idParsed.ok) return idParsed.response;

    const db = getDb();
    const [deleted] = await db
      .delete(schema.comparePresets)
      .where(
        and(
          eq(schema.comparePresets.id, idParsed.id),
          eq(schema.comparePresets.userId, user.userId),
        ),
      )
      .returning({ id: schema.comparePresets.id });

    if (!deleted) {
      return NextResponse.json({ error: "Preset not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id: deleted.id });
  } catch (err) {
    return handleApiError(err, "Failed to delete preset.");
  }
}
