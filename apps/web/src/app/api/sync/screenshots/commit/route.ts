import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireSyncAuth } from "@/lib/auth/resolve-request-user";
import { handleApiError, parseJsonBody } from "@/lib/http/api-helpers";
import { verifyScreenshotUploadAccess } from "@/lib/sync/screenshot-guard";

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
    const parsed = await parseJsonBody(
      request,
      CommitScreenshotSchema,
      "Invalid screenshot commit request.",
    );
    if (!parsed.ok) return parsed.response;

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
    const access = await verifyScreenshotUploadAccess({
      db,
      userId: user.userId,
      characterId,
      eventId,
      storagePath,
    });
    if (!access.ok) {
      return NextResponse.json(
        {
          error: access.error,
          ...(access.upgradeUrl ? { upgradeUrl: access.upgradeUrl } : {}),
        },
        { status: access.status },
      );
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
    return handleApiError(err, "Failed to commit screenshot metadata.");
  }
}
