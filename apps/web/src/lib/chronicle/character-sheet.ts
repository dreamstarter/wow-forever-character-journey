import type { ChronicleSnapshotDto, StaticItemDto } from "./types";

export interface CharacterSheetTalentNode {
  id: number | null;
  name: string;
  rank: number;
  description: string | null;
}

export interface CharacterSheetTalentTree {
  name: string;
  spentPoints: number;
  talents: CharacterSheetTalentNode[];
}

export interface CharacterSheetProfession {
  name: string;
  tierName: string | null;
  skillPoints: number;
  maxSkillPoints: number;
  recipeCount: number;
}

export interface CharacterSheetReputation {
  id: number | null;
  name: string;
  standingName: string;
  tier: number;
  value: number;
  max: number;
  percent: number;
}

export interface CharacterSheetAchievementEvent {
  id: number | null;
  name: string;
  timestampMs: number;
}

export interface CharacterSheetSummary {
  hasArmoryData: boolean;
  armoryCapturedAt: string | null;
  itemLevel: {
    equipped: number | null;
    average: number | null;
    estimatedEquipped: number | null;
    resolvedSlots: number;
    totalGearSlots: number;
  };
  talents: {
    primarySpecName: string | null;
    splitLabel: string | null;
    totalPoints: number;
    trees: CharacterSheetTalentTree[];
  };
  professions: {
    primaries: CharacterSheetProfession[];
    secondaries: CharacterSheetProfession[];
  };
  reputations: CharacterSheetReputation[];
  achievements: {
    totalQuantity: number | null;
    totalPoints: number | null;
    recentEvents: CharacterSheetAchievementEvent[];
  };
}

const COSMETIC_SLOT_KEYS = new Set(["4", "19"]);

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asPositiveInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.round(value);
  }
  return null;
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  return null;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }
  return null;
}

/**
 * Selects the best Battle.net Armory snapshot (`source === "blizzard_api"`) for a timeline position.
 * Only `blizzard_api` snapshots store `bnetExtras` (professions, reputations, specializations, achievements).
 * Prefers the latest Armory snapshot at or before `activeTimestampMs`, falling back to the newest overall.
 */
export function findLatestArmorySnapshot(
  snapshots: ChronicleSnapshotDto[],
  activeTimestampMs?: number | null,
): ChronicleSnapshotDto | null {
  const armorySnapshots = snapshots.filter((snap) => snap.source === "blizzard_api");
  if (armorySnapshots.length === 0) {
    return null;
  }

  if (typeof activeTimestampMs === "number" && Number.isFinite(activeTimestampMs)) {
    for (let i = armorySnapshots.length - 1; i >= 0; i -= 1) {
      const snapMs = Date.parse(armorySnapshots[i]!.capturedAt);
      if (Number.isFinite(snapMs) && snapMs <= activeTimestampMs + 1000) {
        return armorySnapshots[i]!;
      }
    }
  }

  return armorySnapshots[armorySnapshots.length - 1] ?? null;
}

function parseProfessionList(rawList: unknown): CharacterSheetProfession[] {
  const results: CharacterSheetProfession[] = [];

  for (const item of asArray(rawList)) {
    const rec = asRecord(item);
    if (!rec) continue;

    const profObj = asRecord(rec.profession);
    const profName =
      asNonEmptyString(profObj?.name) ??
      asNonEmptyString(rec.name) ??
      "Unknown Profession";

    const tiers = asArray(rec.tiers)
      .map((t) => asRecord(t))
      .filter((t): t is Record<string, unknown> => t !== null);

    if (tiers.length > 0) {
      // Pick the latest/highest-skill tier so skill progress represents the active cap
      let chosen = tiers[tiers.length - 1]!;
      for (const tier of tiers) {
        const tierMax = asFiniteNumber(tier.max_skill_points) ?? 0;
        const chosenMax = asFiniteNumber(chosen.max_skill_points) ?? 0;
        if (tierMax >= chosenMax) {
          chosen = tier;
        }
      }

      const tierRef = asRecord(chosen.tier);
      const tierName = asNonEmptyString(tierRef?.name);
      const skillPoints = Math.max(0, Math.round(asFiniteNumber(chosen.skill_points) ?? 0));
      const maxSkillPoints = Math.max(
        skillPoints,
        Math.round(asFiniteNumber(chosen.max_skill_points) ?? 0),
      );
      const recipeCount = asArray(chosen.known_recipes).length;

      results.push({
        name: profName,
        tierName: tierName && tierName !== profName ? tierName : null,
        skillPoints,
        maxSkillPoints,
        recipeCount,
      });
      continue;
    }

    const flatSkill = asFiniteNumber(rec.skill_points);
    const flatMax = asFiniteNumber(rec.max_skill_points);
    if (flatSkill !== null || flatMax !== null) {
      const skillPoints = Math.max(0, Math.round(flatSkill ?? 0));
      const maxSkillPoints = Math.max(skillPoints, Math.round(flatMax ?? 0));
      results.push({
        name: profName,
        tierName: null,
        skillPoints,
        maxSkillPoints,
        recipeCount: asArray(rec.known_recipes).length,
      });
    }
  }

  return results;
}

function parseSpecializations(
  bnetSpecsRaw: unknown,
  armoryStats: Record<string, unknown>,
  equipmentSnapshot: ChronicleSnapshotDto | null,
): CharacterSheetSummary["talents"] {
  const specsRoot = asRecord(bnetSpecsRaw);
  const groups = asArray(specsRoot?.specialization_groups)
    .map((g) => asRecord(g))
    .filter((g): g is Record<string, unknown> => g !== null);

  const activeGroup =
    groups.find((g) => g.is_active === true) ?? groups[0] ?? null;

  const rawTrees = asArray(activeGroup?.specializations)
    .map((s) => asRecord(s))
    .filter((s): s is Record<string, unknown> => s !== null);

  const trees: CharacterSheetTalentTree[] = rawTrees.map((tree) => {
    const specObj = asRecord(tree.specialization);
    const name =
      asNonEmptyString(tree.specialization_name) ??
      asNonEmptyString(specObj?.name) ??
      "Specialization";
    const spentPoints = Math.max(0, Math.round(asFiniteNumber(tree.spent_points) ?? 0));

    const talents: CharacterSheetTalentNode[] = [];
    for (const rawTalent of asArray(tree.talents)) {
      const tRec = asRecord(rawTalent);
      if (!tRec) continue;
      const talentRef = asRecord(tRec.talent);
      const tooltipRef = asRecord(tRec.spell_tooltip);
      const spellRef = asRecord(tooltipRef?.spell);
      const talentName =
        asNonEmptyString(talentRef?.name) ?? asNonEmptyString(spellRef?.name);
      if (!talentName) continue;

      talents.push({
        id: asPositiveInt(talentRef?.id),
        name: talentName,
        rank: Math.max(1, Math.round(asFiniteNumber(tRec.talent_rank) ?? 1)),
        description: asNonEmptyString(tooltipRef?.description),
      });
    }

    return {
      name,
      spentPoints,
      talents,
    };
  });

  if (trees.length > 0) {
    const totalPoints = trees.reduce((sum, t) => sum + t.spentPoints, 0);
    let primary: CharacterSheetTalentTree | null = null;
    for (const tree of trees) {
      if (!primary || tree.spentPoints > primary.spentPoints) {
        primary = tree;
      }
    }
    const splitLabel = totalPoints > 0 ? trees.map((t) => t.spentPoints).join(" / ") : null;

    return {
      primarySpecName:
        primary && primary.spentPoints > 0
          ? primary.name
          : asNonEmptyString(armoryStats.activeSpec) ??
            asNonEmptyString(equipmentSnapshot?.talents?.specName),
      splitLabel,
      totalPoints,
      trees,
    };
  }

  const fallbackSpec =
    asNonEmptyString(armoryStats.activeSpec) ??
    asNonEmptyString(equipmentSnapshot?.talents?.specName) ??
    asNonEmptyString(equipmentSnapshot?.talents?.summary);

  const fallbackPoints = Array.isArray(equipmentSnapshot?.talents?.points)
    ? (equipmentSnapshot!.talents.points as unknown[]).filter(
        (p): p is number => typeof p === "number" && Number.isFinite(p),
      )
    : [];

  return {
    primarySpecName: fallbackSpec,
    splitLabel:
      fallbackPoints.length > 0
        ? fallbackPoints.join(" / ")
        : asNonEmptyString(equipmentSnapshot?.talents?.summary),
    totalPoints: fallbackPoints.reduce((acc, n) => acc + Math.max(0, n), 0),
    trees: [],
  };
}

function parseReputations(bnetRepsRaw: unknown): CharacterSheetReputation[] {
  const root = asRecord(bnetRepsRaw);
  const results: CharacterSheetReputation[] = [];

  for (const rawEntry of asArray(root?.reputations)) {
    const entry = asRecord(rawEntry);
    if (!entry) continue;

    const faction = asRecord(entry.faction);
    const standing = asRecord(entry.standing);
    const name = asNonEmptyString(faction?.name);
    if (!name) continue;

    const standingName = asNonEmptyString(standing?.name) ?? "Neutral";
    const tier = Math.round(asFiniteNumber(standing?.tier) ?? 3);
    const max = Math.max(0, Math.round(asFiniteNumber(standing?.max) ?? 0));
    const value = Math.max(0, Math.round(asFiniteNumber(standing?.value) ?? 0));
    const percent = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 100;

    results.push({
      id: asPositiveInt(faction?.id),
      name,
      standingName,
      tier,
      value,
      max,
      percent,
    });
  }

  results.sort((a, b) => {
    if (b.tier !== a.tier) return b.tier - a.tier;
    if (b.value !== a.value) return b.value - a.value;
    return a.name.localeCompare(b.name);
  });

  return results;
}

function parseAchievements(
  bnetAchRaw: unknown,
  armoryStats: Record<string, unknown>,
): CharacterSheetSummary["achievements"] {
  const root = asRecord(bnetAchRaw);
  const totalQuantity = asFiniteNumber(root?.total_quantity);
  const totalPoints =
    asFiniteNumber(root?.total_points) ?? asFiniteNumber(armoryStats.achievementPoints);

  const recentEvents: CharacterSheetAchievementEvent[] = [];
  for (const rawEvent of asArray(root?.recent_events)) {
    const rec = asRecord(rawEvent);
    if (!rec) continue;
    const ach = asRecord(rec.achievement);
    const name = asNonEmptyString(ach?.name);
    const timestampMs = asFiniteNumber(rec.timestamp);
    if (!name || timestampMs === null || timestampMs <= 0) continue;

    recentEvents.push({
      id: asPositiveInt(ach?.id),
      name,
      timestampMs,
    });
  }

  recentEvents.sort((a, b) => b.timestampMs - a.timestampMs);

  return {
    totalQuantity: totalQuantity !== null ? Math.max(0, Math.round(totalQuantity)) : null,
    totalPoints: totalPoints !== null ? Math.max(0, Math.round(totalPoints)) : null,
    recentEvents: recentEvents.slice(0, 6),
  };
}

function computeEstimatedItemLevel(
  equipmentSnapshot: ChronicleSnapshotDto | null,
  staticItems: Record<number, StaticItemDto>,
): {
  estimatedEquipped: number | null;
  resolvedSlots: number;
  totalGearSlots: number;
} {
  if (!equipmentSnapshot?.equipment) {
    return { estimatedEquipped: null, resolvedSlots: 0, totalGearSlots: 0 };
  }

  let totalGearSlots = 0;
  let resolvedSlots = 0;
  let sumItemLevel = 0;

  for (const [slotKey, equipped] of Object.entries(equipmentSnapshot.equipment)) {
    if (COSMETIC_SLOT_KEYS.has(slotKey)) continue;
    if (!equipped || typeof equipped.itemId !== "number" || equipped.itemId <= 0) continue;

    totalGearSlots += 1;
    const ilvl = staticItems[equipped.itemId]?.itemLevel ?? equipped.itemLevel ?? null;
    if (typeof ilvl === "number" && Number.isFinite(ilvl) && ilvl > 0) {
      resolvedSlots += 1;
      sumItemLevel += ilvl;
    }
  }

  return {
    estimatedEquipped: resolvedSlots > 0 ? Math.round(sumItemLevel / resolvedSlots) : null,
    resolvedSlots,
    totalGearSlots,
  };
}

/**
 * Normalizes Battle.net Forever `bnetExtras` / `stats` and local equipment snapshots into
 * a structured Character Sheet summary for the Paper-Doll tab.
 */
export function extractCharacterSheetSummary({
  armorySnapshot,
  equipmentSnapshot,
  staticItems,
}: {
  armorySnapshot: ChronicleSnapshotDto | null;
  equipmentSnapshot: ChronicleSnapshotDto | null;
  staticItems: Record<number, StaticItemDto>;
}): CharacterSheetSummary {
  const bnetExtras = asRecord(armorySnapshot?.bnetExtras) ?? {};
  const armoryStats = asRecord(armorySnapshot?.stats) ?? {};

  const profRoot = asRecord(bnetExtras.professions);
  const primaries = parseProfessionList(profRoot?.primaries);
  const secondaries = parseProfessionList(profRoot?.secondaries);
  const reputations = parseReputations(bnetExtras.reputations);
  const talents = parseSpecializations(
    bnetExtras.specializations,
    armoryStats,
    equipmentSnapshot,
  );
  const achievements = parseAchievements(bnetExtras.achievements, armoryStats);

  const estimated = computeEstimatedItemLevel(equipmentSnapshot, staticItems);
  const equipped = asPositiveInt(armoryStats.equippedItemLevel);
  const average = asPositiveInt(armoryStats.averageItemLevel);

  const hasArmoryData = Boolean(
    armorySnapshot &&
      (talents.trees.length > 0 ||
        primaries.length > 0 ||
        secondaries.length > 0 ||
        reputations.length > 0 ||
        achievements.totalQuantity !== null ||
        achievements.recentEvents.length > 0 ||
        equipped !== null ||
        average !== null),
  );

  return {
    hasArmoryData,
    armoryCapturedAt: armorySnapshot?.capturedAt ?? null,
    itemLevel: {
      equipped,
      average,
      estimatedEquipped: estimated.estimatedEquipped,
      resolvedSlots: estimated.resolvedSlots,
      totalGearSlots: estimated.totalGearSlots,
    },
    talents,
    professions: {
      primaries,
      secondaries,
    },
    reputations,
    achievements,
  };
}
