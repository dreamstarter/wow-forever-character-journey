import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import {
  ensureProfileExists,
  requireSessionUser,
} from "@/lib/auth/resolve-request-user";
import {
  ComparePresetCreateSchema,
  type ComparePresetDto,
} from "@/lib/chronicle/compare-presets-schema";
import { handleApiError, parseJsonBody } from "@/lib/http/api-helpers";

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
    return handleApiError(err, "Failed to load compare presets.");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const parsed = await parseJsonBody(
      request,
      ComparePresetCreateSchema,
      "Invalid preset payload.",
    );
    if (!parsed.ok) return parsed.response;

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
    return handleApiError(err, "Failed to save compare preset.");
  }
}
