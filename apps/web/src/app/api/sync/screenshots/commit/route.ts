import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireSyncAuth, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { getUserEntitlements } from "@/lib/billing/entitlements";

const CommitScreenshotSchema = z.object({
  characterId: z.string().uuid(),
  eventId: z.string().uuid().nullable().optional(),
  storagePath: z.string().min(1).max(512),
  originalFilename: z.string().min(1).max(255),
  capturedAt: z.union([z.string().datetime(), z.number().int().nonnegative()]),
  width: z.number().int().positive().max(8192).optional(),
  height: z.number().int().positive().max(8192).optional(),
  caption: z.string().max(500).optional(),
  syncRunId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireSyncAuth(request);
    const body = await request.json().catch(() => null);
    const parsed = CommitScreenshotSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid screenshot commit request.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { characterId, eventId, storagePath, originalFilename, width, height, caption, syncRunId } =
      parsed.data;

    const expectedPrefix = `${user.userId}/${characterId}/`;
    if (!storagePath.startsWith(expectedPrefix) || storagePath.includes("..")) {
      return NextResponse.json(
        { error: "Storage path does not match authenticated user and character scope." },
        { status: 403 },
      );
    }

    const db = getDb();
    const [character] = await db
      .select({ id: schema.characters.id })
      .from(schema.characters)
      .where(
        and(eq(schema.characters.id, characterId), eq(schema.characters.userId, user.userId)),
      )
      .limit(1);

    if (!character) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }

    if (eventId) {
      const [event] = await db
        .select({ id: schema.journeyEvents.id })
        .from(schema.journeyEvents)
        .where(
          and(
            eq(schema.journeyEvents.id, eventId),
            eq(schema.journeyEvents.characterId, character.id),
          ),
        )
        .limit(1);

      if (!event) {
        return NextResponse.json(
          { error: "Event does not belong to target character." },
          { status: 400 },
        );
      }
    }

    // Allow overwriting an existing screenshot path without counting against the Free tier cap.
    const [existingShot] = await db
      .select({ id: schema.screenshots.id })
      .from(schema.screenshots)
      .where(eq(schema.screenshots.storagePath, storagePath))
      .limit(1);

    if (!existingShot) {
      const entitlements = await getUserEntitlements(user.userId);
      if (!entitlements.canUploadScreenshot) {
        return NextResponse.json(
          {
            error:
              "Free tier limit reached (20 cloud screenshots). Upgrade to Solo Pro for unlimited HD screenshot storage.",
            upgradeUrl: "/pricing",
          },
          { status: 402 },
        );
      }
    }

    const capturedAtDate =
      typeof parsed.data.capturedAt === "number"
        ? new Date(parsed.data.capturedAt * 1000)
        : new Date(parsed.data.capturedAt);

    const [screenshot] = await db
      .insert(schema.screenshots)
      .values({
        characterId,
        eventId: eventId ?? null,
        storagePath,
        originalFilename,
        capturedAt: capturedAtDate,
        width: width ?? null,
        height: height ?? null,
        caption: caption ?? null,
      })
      .onConflictDoUpdate({
        target: schema.screenshots.storagePath,
        set: {
          eventId: eventId ?? null,
          originalFilename,
          capturedAt: capturedAtDate,
          width: width ?? null,
          height: height ?? null,
          caption: caption ?? null,
        },
      })
      .returning();

    if (syncRunId) {
      await db
        .update(schema.syncRuns)
        .set({
          screenshotsUploaded: sql`${schema.syncRuns.screenshotsUploaded} + 1`,
        })
        .where(
          and(eq(schema.syncRuns.id, syncRunId), eq(schema.syncRuns.userId, user.userId)),
        );
    }

    return NextResponse.json({ screenshot });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to commit screenshot metadata." }, { status: 500 });
  }
}
