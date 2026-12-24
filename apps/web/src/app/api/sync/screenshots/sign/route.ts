import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { requireSyncAuth, UnauthorizedError } from "@/lib/auth/resolve-request-user";
import { getUserEntitlements } from "@/lib/billing/entitlements";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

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
    const body = await request.json().catch(() => null);
    const parsed = SignScreenshotSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid screenshot sign request.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const [character] = await db
      .select({ id: schema.characters.id, userId: schema.characters.userId })
      .from(schema.characters)
      .where(
        and(
          eq(schema.characters.id, parsed.data.characterId),
          eq(schema.characters.userId, user.userId),
        ),
      )
      .limit(1);

    if (!character) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }

    if (parsed.data.eventId) {
      const [event] = await db
        .select({ id: schema.journeyEvents.id })
        .from(schema.journeyEvents)
        .where(
          and(
            eq(schema.journeyEvents.id, parsed.data.eventId),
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

    const ext = CONTENT_TYPE_EXT[parsed.data.contentType];
    const storagePath = `${user.userId}/${character.id}/${parsed.data.eventHash}.${ext}`;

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
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to sign screenshot upload." }, { status: 500 });
  }
}
