import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { CompareClient } from "@/components/compare/compare-client";
import { getDb, schema } from "@/db";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { loadComparisonForCharacterIds } from "@/lib/chronicle/compare-loader";
import {
  CompareNormalizeModeSchema,
  type ComparePresetDto,
} from "@/lib/chronicle/compare-presets-schema";
import {
  loadOwnedRosterCharacters,
  loadPublicShowcaseCharacters,
} from "@/lib/chronicle/load-chronicle";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Multi-Alt Velocity Comparator — Hearth and Trail",
  description:
    "Compare leveling velocity, /played hours, gold curves, and survival efficiency across WoW: Forever characters.",
};

const UUID_SCHEMA = z.string().uuid();

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string; normalize?: string }>;
}) {
  const params = await searchParams;
  const user = await getOptionalSessionUser().catch(() => null);

  const parsedNormalize = CompareNormalizeModeSchema.safeParse(params.normalize);
  const initialNormalizeMode = parsedNormalize.success ? parsedNormalize.data : "none";

  const [owned, showcase, presetRows] = await Promise.all([
    user ? loadOwnedRosterCharacters(user.userId).catch(() => []) : Promise.resolve([]),
    loadPublicShowcaseCharacters(12).catch(() => []),
    user
      ? getDb()
          .select()
          .from(schema.comparePresets)
          .where(eq(schema.comparePresets.userId, user.userId))
          .orderBy(desc(schema.comparePresets.updatedAt))
          .catch(() => [])
      : Promise.resolve([]),
  ]);

  // Merge own roster first + deduplicated public showcase characters
  const seen = new Set<string>();
  const availableCharacters: RosterCharacterSummary[] = [];
  for (const item of [...owned, ...showcase]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      availableCharacters.push(item);
    }
  }

  const requestedIds = (params.ids ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((id) => UUID_SCHEMA.safeParse(id).success)
    .slice(0, 6);

  const defaultIds =
    requestedIds.length > 0
      ? requestedIds
      : availableCharacters.slice(0, Math.min(3, availableCharacters.length)).map((c) => c.id);

  const initialDataset = await loadComparisonForCharacterIds(
    defaultIds,
    user?.userId ?? null,
    { normalizeMode: initialNormalizeMode },
  );

  const resolvedSelectedIds = initialDataset.summaries.map((s) => s.character.id);
  const initialPresets: ComparePresetDto[] = presetRows.map((row) => ({
    id: row.id,
    name: row.name,
    characterIds: row.characterIds,
    normalizeMode: CompareNormalizeModeSchema.safeParse(row.normalizeMode).success
      ? (row.normalizeMode as ComparePresetDto["normalizeMode"])
      : "none",
    showCohortMedian: row.showCohortMedian,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));

  return (
    <CompareClient
      availableCharacters={availableCharacters}
      initialSelectedIds={resolvedSelectedIds}
      initialDataset={initialDataset}
      initialNormalizeMode={initialNormalizeMode}
      initialHasQueryIds={requestedIds.length > 0}
      isAuthenticated={Boolean(user)}
      initialPresets={initialPresets}
    />
  );
}
