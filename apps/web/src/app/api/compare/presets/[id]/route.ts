import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  requireSessionUser,
  UnauthorizedError,
} from "@/lib/auth/resolve-request-user";

const UUID_SCHEMA = z.string().uuid();

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;
    if (!UUID_SCHEMA.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid preset ID." }, { status: 400 });
    }

    const db = getDb();
    const [deleted] = await db
      .delete(schema.comparePresets)
      .where(
        and(
          eq(schema.comparePresets.id, id),
          eq(schema.comparePresets.userId, user.userId),
        ),
      )
      .returning({ id: schema.comparePresets.id });

    if (!deleted) {
      return NextResponse.json({ error: "Preset not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id: deleted.id });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to delete preset." }, { status: 500 });
  }
}
