import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { requireSyncAuth } from "@/lib/auth/resolve-request-user";
import { handleApiError, parseJsonBody } from "@/lib/http/api-helpers";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { verifyScreenshotUploadAccess } from "@/lib/sync/screenshot-guard";

const SignScreenshotSchema = z.object({
  characterId: z.string().uuid(),
  eventId: z.string().uuid().optional(),
  eventHash: z.string().regex(/^[a-f0-9]{64}$/),
  originalFilename: z.string().min(1).max(255),
  contentType: z.enum(["image/webp", "image/jpeg", "image/png"]),
});

const CONTENT_TYPE_EXT: Record<"image/webp" | "image/jpeg" | "image/png", string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

export async function POST(request: Request) {
  try {
    const user = await requireSyncAuth(request);
    const parsed = await parseJsonBody(
      request,
      SignScreenshotSchema,
      "Invalid screenshot sign request.",
    );
    if (!parsed.ok) return parsed.response;

    const ext = CONTENT_TYPE_EXT[parsed.data.contentType];
    const storagePath = `${user.userId}/${parsed.data.characterId}/${parsed.data.eventHash}.${ext}`;
    const db = getDb();

    const access = await verifyScreenshotUploadAccess({
      db,
      userId: user.userId,
      characterId: parsed.data.characterId,
      eventId: parsed.data.eventId,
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

    const admin = createAdminSupabaseClient();
    const { data, error } = await admin.storage
      .from("screenshots")
      .createSignedUploadUrl(storagePath, { upsert: true });

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to generate signed upload URL." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      storagePath,
      signedUrl: data.signedUrl,
      token: data.token,
    });
  } catch (err) {
    return handleApiError(err, "Failed to sign screenshot upload.");
  }
}
