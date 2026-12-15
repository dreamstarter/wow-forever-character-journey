import type { Metadata } from "next";
import { z } from "zod";
import { CompareClient } from "@/components/compare/compare-client";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { loadComparisonForCharacterIds } from "@/lib/chronicle/compare-loader";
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
  searchParams: Promise<{ ids?: string }>;
}) {
  const params = await searchParams;
  const user = await getOptionalSessionUser().catch(() => null);

  const [owned, showcase] = await Promise.all([
    user ? loadOwnedRosterCharacters(user.userId).catch(() => []) : Promise.resolve([]),
    loadPublicShowcaseCharacters(12).catch(() => []),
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
  );

  const resolvedSelectedIds = initialDataset.summaries.map((s) => s.character.id);

  return (
    <CompareClient
      availableCharacters={availableCharacters}
      initialSelectedIds={resolvedSelectedIds}
      initialDataset={initialDataset}
    />
  );
}
