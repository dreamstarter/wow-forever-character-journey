import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireSessionUser, UnauthorizedError } from "@/lib/auth/resolve-request-user";

const NoteBodySchema = z.object({
  note: z.string().trim().max(500, "Journal note must be 500 characters or fewer.").nullable(),
});

const UUID_SCHEMA = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireSessionUser();
    const { id } = await context.params;

    if (!UUID_SCHEMA.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const parsed = NoteBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request body.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const [existing] = await db
      .select({
        eventId: schema.journeyEvents.id,
        ownerId: schema.characters.userId,
      })
      .from(schema.journeyEvents)
      .innerJoin(schema.characters, eq(schema.journeyEvents.characterId, schema.characters.id))
      .where(
        and(eq(schema.journeyEvents.id, id), eq(schema.characters.userId, user.userId)),
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const nextNote = parsed.data.note && parsed.data.note.length > 0 ? parsed.data.note : null;

    const [updated] = await db
      .update(schema.journeyEvents)
      .set({ note: nextNote })
      .where(eq(schema.journeyEvents.id, id))
      .returning({
        id: schema.journeyEvents.id,
        note: schema.journeyEvents.note,
      });

    return NextResponse.json({ event: updated });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to save journal note." }, { status: 500 });
  }
}
