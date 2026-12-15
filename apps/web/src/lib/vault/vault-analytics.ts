import type { StaticItemDto } from "@/lib/chronicle/types";
import {
  getItemQualityMeta,
  getWowheadItemUrl,
  PAPER_DOLL_SLOT_LABELS,
  type ItemQualityKey,
} from "@/lib/format/wow";
import type {
  VaultCharacterSummaryDto,
  VaultContainerDto,
  VaultItemLocation,
} from "./types";

const QUALITY_RANK: Record<ItemQualityKey, number> = {
  poor: 0,
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
};

export interface UnifiedVaultItem {
  id: string;
  characterId: string;
  characterName: string;
  classFile: string;
  region: string;
  chroniclePath: string;
  location: VaultItemLocation;
  locationLabel: string;
  bagId: number | null;
  slotId: number;
  itemId: number;
  count: number;
  name: string;
  qualityKey: ItemQualityKey;
  qualityRank: number;
  qualityColor: string;
  qualityLabel: string;
  itemLevel: number | null;
  inventoryType: string | null;
  iconUrl: string | null;
  wowheadUrl: string;
  isBound: boolean;
}

export interface DuplicateVaultItemGroup {
  itemId: number;
  name: string;
  qualityKey: ItemQualityKey;
  qualityRank: number;
  qualityColor: string;
  itemLevel: number | null;
  inventoryType: string | null;
  iconUrl: string | null;
  wowheadUrl: string;
  isGear: boolean;
  totalCount: number;
  distinctCharacters: number;
  occurrences: UnifiedVaultItem[];
}

export interface CapacityAlert {
  severity: "warning" | "info";
  message: string;
}

export interface CharacterCapacityGapReport {
  characterId: string;
  characterName: string;
  classFile: string;
  currentLevel: number;
  chroniclePath: string;
  hasVaultData: boolean;
  bagsTotalSlots: number;
  bagsUsedSlots: number;
  bagsFreeSlots: number;
  bagsFillPercent: number;
  bankTotalSlots: number;
  bankUsedSlots: number;
  bankFreeSlots: number;
  bankFillPercent: number;
  bankCapturedAt: string | null;
  equippedBagsCount: number;
  containers: VaultContainerDto[];
  alerts: CapacityAlert[];
}

export interface VaultTimelineChartRow {
  timestamp: string;
  tsMs: number;
  label: string;
  [characterKey: string]: string | number;
}

export function buildUnifiedItemEntries(
  characters: VaultCharacterSummaryDto[],
  staticItems: Record<number, StaticItemDto>,
): UnifiedVaultItem[] {
  const entries: UnifiedVaultItem[] = [];

  for (const char of characters) {
    const charName = `${char.firstName} ${char.surname}`.trim();
    const containerNameByKey = new Map<string, string>();
    for (const c of char.containers) {
      containerNameByKey.set(`${c.scope}:${c.bagId}`, c.name);
    }

    for (const item of char.items) {
      const staticMeta = staticItems[item.itemId];
      const name = staticMeta?.name ?? item.name ?? `Item #${item.itemId}`;
      const qualityMeta = getItemQualityMeta(staticMeta?.quality ?? item.quality ?? undefined);
      const itemLevel = staticMeta?.itemLevel ?? item.itemLevel ?? null;
      const inventoryType = staticMeta?.inventoryType ?? null;

      let locationLabel: string;
      if (item.container === "equipped") {
        locationLabel = `Equipped • ${PAPER_DOLL_SLOT_LABELS[item.slotId] ?? `Slot ${item.slotId}`}`;
      } else {
        const cName =
          item.bagId !== null
            ? containerNameByKey.get(`${item.container}:${item.bagId}`)
            : undefined;
        const scopeText = item.container === "bank" ? "Bank" : "Bags";
        locationLabel = cName
          ? `${scopeText} • ${cName} #${item.slotId}`
          : `${scopeText} #${item.slotId}`;
      }

      entries.push({
        id: `${char.characterId}:${item.container}:${item.bagId ?? "eq"}:${item.slotId}:${item.itemId}`,
        characterId: char.characterId,
        characterName: charName,
        classFile: char.classFile,
        region: char.region,
        chroniclePath: char.chroniclePath,
        location: item.container,
        locationLabel,
        bagId: item.bagId,
        slotId: item.slotId,
        itemId: item.itemId,
        count: Math.max(1, item.count),
        name,
        qualityKey: qualityMeta.key,
        qualityRank: QUALITY_RANK[qualityMeta.key],
        qualityColor: qualityMeta.color,
        qualityLabel: qualityMeta.label,
        itemLevel,
        inventoryType,
        iconUrl: staticMeta?.iconUrl ?? null,
        wowheadUrl: getWowheadItemUrl(item.itemId),
        isBound: item.isBound,
      });
    }
  }

  entries.sort((a, b) => {
    if (b.qualityRank !== a.qualityRank) return b.qualityRank - a.qualityRank;
    if ((b.itemLevel ?? 0) !== (a.itemLevel ?? 0)) return (b.itemLevel ?? 0) - (a.itemLevel ?? 0);
    return a.name.localeCompare(b.name);
  });

  return entries;
}

export function searchVaultItems(
  entries: UnifiedVaultItem[],
  filters: {
    query?: string;
    characterId?: string;
    location?: "all" | VaultItemLocation;
    minQualityRank?: number;
  },
): UnifiedVaultItem[] {
  const q = filters.query?.trim().toLowerCase() ?? "";
  const charFilter = filters.characterId && filters.characterId !== "all" ? filters.characterId : null;
  const locFilter = filters.location && filters.location !== "all" ? filters.location : null;
  const minRank = filters.minQualityRank ?? 0;

  return entries.filter((entry) => {
    if (charFilter && entry.characterId !== charFilter) return false;
    if (locFilter && entry.location !== locFilter) return false;
    if (entry.qualityRank < minRank) return false;
    if (q) {
      const matchesName = entry.name.toLowerCase().includes(q);
      const matchesId = String(entry.itemId) === q || `#${entry.itemId}` === q;
      const matchesChar = entry.characterName.toLowerCase().includes(q);
      if (!matchesName && !matchesId && !matchesChar) return false;
    }
    return true;
  });
}

function isLikelyGearItem(occurrences: UnifiedVaultItem[]): boolean {
  return occurrences.some(
    (o) =>
      o.location === "equipped" ||
      Boolean(o.inventoryType && o.inventoryType !== "NON_EQUIPPABLE") ||
      (o.qualityRank >= 2 && (o.itemLevel ?? 0) > 1),
  );
}

export function findDuplicateItems(
  entries: UnifiedVaultItem[],
  mode: "all" | "multi_alt" | "gear" = "all",
): DuplicateVaultItemGroup[] {
  const byItem = new Map<number, UnifiedVaultItem[]>();
  for (const entry of entries) {
    const list = byItem.get(entry.itemId);
    if (list) {
      list.push(entry);
    } else {
      byItem.set(entry.itemId, [entry]);
    }
  }

  const groups: DuplicateVaultItemGroup[] = [];
  for (const [itemId, occurrences] of byItem.entries()) {
    // Only surface duplicates held in 2+ distinct slots/locations/characters
    if (occurrences.length < 2) continue;

    const distinctCharacters = new Set(occurrences.map((o) => o.characterId)).size;
    if (mode === "multi_alt" && distinctCharacters < 2) continue;

    const isGear = isLikelyGearItem(occurrences);
    if (mode === "gear" && !isGear) continue;

    const first = occurrences[0]!;
    const totalCount = occurrences.reduce((sum, o) => sum + o.count, 0);

    groups.push({
      itemId,
      name: first.name,
      qualityKey: first.qualityKey,
      qualityRank: first.qualityRank,
      qualityColor: first.qualityColor,
      itemLevel: first.itemLevel,
      inventoryType: first.inventoryType,
      iconUrl: first.iconUrl,
      wowheadUrl: first.wowheadUrl,
      isGear,
      totalCount,
      distinctCharacters,
      occurrences,
    });
  }

  groups.sort((a, b) => {
    if (b.distinctCharacters !== a.distinctCharacters) {
      return b.distinctCharacters - a.distinctCharacters;
    }
    if (b.qualityRank !== a.qualityRank) return b.qualityRank - a.qualityRank;
    return b.totalCount - a.totalCount;
  });

  return groups;
}

export function analyzeCapacityGaps(
  characters: VaultCharacterSummaryDto[],
): CharacterCapacityGapReport[] {
  return characters.map((char) => {
    const characterName = `${char.firstName} ${char.surname}`.trim();
    const bagsFillPercent =
      char.bagsTotalSlots > 0
        ? Math.min(100, Math.round((char.bagsUsedSlots / char.bagsTotalSlots) * 100))
        : 0;
    const bankFillPercent =
      char.bankTotalSlots > 0
        ? Math.min(100, Math.round((char.bankUsedSlots / char.bankTotalSlots) * 100))
        : 0;

    const bagContainers = char.containers.filter((c) => c.scope === "bags" && c.bagId > 0);
    const alerts: CapacityAlert[] = [];

    if (!char.hasVaultData) {
      alerts.push({
        severity: "info",
        message: "Run /hat vault (v0.4.0+) in game and sync to inspect bag & bank slots.",
      });
    } else {
      if (bagContainers.length < 4) {
        alerts.push({
          severity: "warning",
          message: `Only ${bagContainers.length}/4 extra bag slots equipped — empty bag slot(s) available.`,
        });
      }

      const smallBags = bagContainers.filter((c) => c.totalSlots <= 10);
      if (char.currentLevel >= 20 && smallBags.length > 0) {
        alerts.push({
          severity: "warning",
          message: `${smallBags.length} small bag(s) (<= 10 slots) at Level ${char.currentLevel} — upgrade to 14–16 slot bags.`,
        });
      }

      if (bagsFillPercent >= 85) {
        alerts.push({
          severity: "warning",
          message: `Personal bags are ${bagsFillPercent}% full (${char.bagsFreeSlots} free slots remaining).`,
        });
      }

      if (char.bankTotalSlots === 0) {
        alerts.push({
          severity: "info",
          message: "Bank not yet scanned — open a banker once in game so HearthAndTrail caches your bank.",
        });
      } else if (bankFillPercent >= 85) {
        alerts.push({
          severity: "warning",
          message: `Bank storage is ${bankFillPercent}% full (${char.bankFreeSlots} free slots left).`,
        });
      }
    }

    return {
      characterId: char.characterId,
      characterName,
      classFile: char.classFile,
      currentLevel: char.currentLevel,
      chroniclePath: char.chroniclePath,
      hasVaultData: char.hasVaultData,
      bagsTotalSlots: char.bagsTotalSlots,
      bagsUsedSlots: char.bagsUsedSlots,
      bagsFreeSlots: char.bagsFreeSlots,
      bagsFillPercent,
      bankTotalSlots: char.bankTotalSlots,
      bankUsedSlots: char.bankUsedSlots,
      bankFreeSlots: char.bankFreeSlots,
      bankFillPercent,
      bankCapturedAt: char.bankCapturedAt,
      equippedBagsCount: bagContainers.length,
      containers: char.containers,
      alerts,
    };
  });
}

function buildStepSeries(
  points: Array<{ timestamp: string; seriesKey: string; value: number }>,
): { rows: VaultTimelineChartRow[]; seriesKeys: string[] } {
  const sorted = [...points].sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp),
  );
  const seriesKeys = Array.from(new Set(sorted.map((p) => p.seriesKey)));
  const runningValues: Record<string, number> = {};
  const byTs = new Map<number, VaultTimelineChartRow>();

  for (const pt of sorted) {
    const ms = Date.parse(pt.timestamp);
    if (!Number.isFinite(ms)) continue;
    runningValues[pt.seriesKey] = pt.value;
    const d = new Date(ms);
    const label = `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
    byTs.set(ms, {
      timestamp: pt.timestamp,
      tsMs: ms,
      label,
      ...runningValues,
    });
  }

  return {
    rows: Array.from(byTs.values()).sort((a, b) => a.tsMs - b.tsMs),
    seriesKeys,
  };
}

export function buildCurrencyTimelineSeries(
  characters: VaultCharacterSummaryDto[],
  currencyId: number,
): { rows: VaultTimelineChartRow[]; seriesKeys: string[] } {
  const points: Array<{ timestamp: string; seriesKey: string; value: number }> = [];
  for (const char of characters) {
    const label = `${char.firstName} ${char.surname}`.trim();
    for (const h of char.currencyHistory) {
      if (h.currencyId === currencyId) {
        points.push({
          timestamp: h.capturedAt,
          seriesKey: label,
          value: h.quantity,
        });
      }
    }
  }
  return buildStepSeries(points);
}

export function buildProfessionTimelineSeries(
  characters: VaultCharacterSummaryDto[],
  professionName: string,
): { rows: VaultTimelineChartRow[]; seriesKeys: string[] } {
  const points: Array<{ timestamp: string; seriesKey: string; value: number }> = [];
  for (const char of characters) {
    const label = `${char.firstName} ${char.surname}`.trim();
    for (const h of char.professionHistory) {
      if (h.professionName === professionName) {
        points.push({
          timestamp: h.capturedAt,
          seriesKey: label,
          value: h.skillPoints,
        });
      }
    }
  }
  return buildStepSeries(points);
}
