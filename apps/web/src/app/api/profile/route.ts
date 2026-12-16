import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  ensureProfileExists,
  requireSessionUser,
  UnauthorizedError,
} from "@/lib/auth/resolve-request-user";
import { validatePublicHandle } from "@/lib/community/slugs";

const UpdateProfileSchema = z
  .object({
    publicHandle: z.string().nullable().optional(),
    publicRosterEnabled: z.boolean().optional(),
    publicBio: z
      .string()
      .trim()
      .max(240, "Public bio must be 240 characters or fewer.")
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.publicHandle !== undefined ||
      data.publicRosterEnabled !== undefined ||
      data.publicBio !== undefined,
    { message: "Provide publicHandle, publicRosterEnabled, or publicBio." },
  );

export async function GET() {
  try {
    const user = await requireSessionUser();
    const db = getDb();

    const [profile] = await db
      .select({
        displayName: schema.profiles.displayName,
        publicHandle: schema.profiles.publicHandle,
        publicRosterEnabled: schema.profiles.publicRosterEnabled,
        publicBio: schema.profiles.publicBio,
        bnetBattletag: schema.profiles.bnetBattletag,
      })
      .from(schema.profiles)
      .where(eq(schema.profiles.id, user.userId))
      .limit(1);

    return NextResponse.json({
      profile: profile ?? {
        displayName: user.displayName ?? null,
        publicHandle: null,
        publicRosterEnabled: false,
        publicBio: null,
        bnetBattletag: null,
      },
    });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load profile." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await request.json().catch(() => null);
    const parsed = UpdateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid profile payload.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    await ensureProfileExists(
      db,
      user.userId,
      user.displayName ?? user.email?.split("@")[0],
    );

    const [current] = await db
      .select({
        publicHandle: schema.profiles.publicHandle,
        publicRosterEnabled: schema.profiles.publicRosterEnabled,
      })
      .from(schema.profiles)
      .where(eq(schema.profiles.id, user.userId))
      .limit(1);

    let nextHandle = current?.publicHandle ?? null;
    if (parsed.data.publicHandle !== undefined) {
      if (parsed.data.publicHandle === null || parsed.data.publicHandle.trim() === "") {
        nextHandle = null;
      } else {
        const checked = validatePublicHandle(parsed.data.publicHandle);
        if (!checked.ok) {
          return NextResponse.json({ error: checked.error }, { status: 400 });
        }
        nextHandle = checked.handle;
      }
    }

    const nextEnabled =
      parsed.data.publicRosterEnabled !== undefined
        ? parsed.data.publicRosterEnabled
        : (current?.publicRosterEnabled ?? false);

    if (nextEnabled && !nextHandle) {
      return NextResponse.json(
        { error: "Choose a valid public handle before enabling your public roster URL." },
        { status: 400 },
      );
    }

    const updateSet: Partial<typeof schema.profiles.$inferInsert> = {
      publicHandle: nextHandle,
      publicRosterEnabled: nextHandle ? nextEnabled : false,
    };

    if (parsed.data.publicBio !== undefined) {
      updateSet.publicBio =
        parsed.data.publicBio && parsed.data.publicBio.length > 0
          ? parsed.data.publicBio
          : null;
    }

    const [updated] = await db
      .update(schema.profiles)
      .set(updateSet)
      .where(eq(schema.profiles.id, user.userId))
      .returning({
        displayName: schema.profiles.displayName,
        publicHandle: schema.profiles.publicHandle,
        publicRosterEnabled: schema.profiles.publicRosterEnabled,
        publicBio: schema.profiles.publicBio,
        bnetBattletag: schema.profiles.bnetBattletag,
      });

    return NextResponse.json({ profile: updated });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    const code = (err as { code?: string } | null)?.code;
    if (code === "23505") {
      return NextResponse.json(
        { error: "That public roster handle is already taken." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Failed to update profile." }, { status: 500 });
  }
}
