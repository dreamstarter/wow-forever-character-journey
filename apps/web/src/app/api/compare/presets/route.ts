import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import {
  ensureProfileExists,
  requireSessionUser,
  UnauthorizedError,
} from "@/lib/auth/resolve-request-user";
import {
  ComparePresetCreateSchema,
  type ComparePresetDto,
} from "@/lib/chronicle/compare-presets-schema";

const MAX_PRESETS_PER_USER = 20;

function serializePreset(
  row: typeof schema.comparePresets.$inferSelect,
): ComparePresetDto {
  return {
    id: row.id,
    name: row.name,
    characterIds: row.characterIds,
    normalizeMode: row.normalizeMode as ComparePresetDto["normalizeMode"],
    showCohortMedian: row.showCohortMedian,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET() {
  try {
    const user = await requireSessionUser();
    const db = getDb();

    const rows = await db
      .select()
      .from(schema.comparePresets)
      .where(eq(schema.comparePresets.userId, user.userId))
      .orderBy(desc(schema.comparePresets.updatedAt));

    return NextResponse.json({ presets: rows.map(serializePreset) });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to load compare presets." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await request.json().catch(() => null);
    const parsed = ComparePresetCreateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid preset payload.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    await ensureProfileExists(
      db,
      user.userId,
      user.displayName ?? user.email?.split("@")[0],
    );

    const existing = await db
      .select({ id: schema.comparePresets.id })
      .from(schema.comparePresets)
      .where(eq(schema.comparePresets.userId, user.userId));

    if (existing.length >= MAX_PRESETS_PER_USER) {
      return NextResponse.json(
        {
          error: `Preset limit reached (${MAX_PRESETS_PER_USER} max). Delete an older preset first.`,
        },
        { status: 400 },
      );
    }

    const dedupedIds = Array.from(new Set(parsed.data.characterIds)).slice(0, 6);
    const [created] = await db
      .insert(schema.comparePresets)
      .values({
        userId: user.userId,
        name: parsed.data.name,
        characterIds: dedupedIds,
        normalizeMode: parsed.data.normalizeMode,
        showCohortMedian: parsed.data.showCohortMedian,
      })
      .returning();

    if (!created) {
      return NextResponse.json({ error: "Failed to save preset." }, { status: 500 });
    }

    return NextResponse.json({ preset: serializePreset(created) }, { status: 201 });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to save compare preset." }, { status: 500 });
  }
}
