export interface CopperBreakdown {
  gold: number;
  silver: number;
  copper: number;
}

export interface RulesetBadgeStyle {
  label: string;
  bg: string;
  text: string;
  border: string;
}

export type ItemQualityKey =
  | "poor"
  | "common"
  | "uncommon"
  | "rare"
  | "epic"
  | "legendary";

export interface ItemQualityMeta {
  key: ItemQualityKey;
  label: string;
  color: string;
}

export const CLASS_COLORS: Record<string, string> = {
  WARRIOR: "#C69B6D",
  PALADIN: "#F48CBA",
  HUNTER: "#AAD372",
  ROGUE: "#FFF468",
  PRIEST: "#FFFFFF",
  SHAMAN: "#0070DD",
  MAGE: "#3FC7EB",
  WARLOCK: "#8788EE",
  DRUID: "#FF7C0A",
};

export const CLASSIC_CLASS_FILES = [
  "WARRIOR",
  "PALADIN",
  "HUNTER",
  "ROGUE",
  "PRIEST",
  "SHAMAN",
  "MAGE",
  "WARLOCK",
  "DRUID",
] as const;

export const RULESET_OPTIONS = [
  { slug: "normal", label: "Normal" },
  { slug: "pvp", label: "PvP" },
  { slug: "rp", label: "RP" },
  { slug: "rp-pvp", label: "RP-PvP" },
  { slug: "hardcore", label: "Hardcore" },
] as const;

const FALLBACK_CLASS_COLOR = "#F1EDE4";

export const RULESET_BADGES: Record<string, RulesetBadgeStyle> = {
  normal: {
    label: "Normal",
    bg: "#1E3A5F",
    text: "#BFDBFE",
    border: "#3B82F6",
  },
  rp: {
    label: "RP",
    bg: "#1E3A5F",
    text: "#BFDBFE",
    border: "#60A5FA",
  },
  pvp: {
    label: "PvP",
    bg: "#9A3412",
    text: "#FED7AA",
    border: "#EA580C",
  },
  "rp-pvp": {
    label: "RP-PvP",
    bg: "#9A3412",
    text: "#FED7AA",
    border: "#F97316",
  },
  hardcore: {
    label: "Hardcore",
    bg: "#B91C1C",
    text: "#FECACA",
    border: "#EF4444",
  },
};

export const ITEM_QUALITY_META: Record<string, ItemQualityMeta> = {
  poor: { key: "poor", label: "Poor", color: "#9D9D9D" },
  "0": { key: "poor", label: "Poor", color: "#9D9D9D" },
  common: { key: "common", label: "Common", color: "#FFFFFF" },
  "1": { key: "common", label: "Common", color: "#FFFFFF" },
  uncommon: { key: "uncommon", label: "Uncommon", color: "#1EFF00" },
  "2": { key: "uncommon", label: "Uncommon", color: "#1EFF00" },
  rare: { key: "rare", label: "Rare", color: "#0070DD" },
  "3": { key: "rare", label: "Rare", color: "#0070DD" },
  epic: { key: "epic", label: "Epic", color: "#A335EE" },
  "4": { key: "epic", label: "Epic", color: "#A335EE" },
  legendary: { key: "legendary", label: "Legendary", color: "#FF8000" },
  "5": { key: "legendary", label: "Legendary", color: "#FF8000" },
};

export const PAPER_DOLL_SLOT_LABELS: Record<number, string> = {
  1: "Head",
  2: "Neck",
  3: "Shoulder",
  4: "Shirt",
  5: "Chest",
  6: "Waist",
  7: "Legs",
  8: "Feet",
  9: "Wrist",
  10: "Hands",
  11: "Finger 1",
  12: "Finger 2",
  13: "Trinket 1",
  14: "Trinket 2",
  15: "Back",
  16: "Main Hand",
  17: "Off Hand",
  18: "Ranged / Relic",
  19: "Tabard",
};

export const PAPER_DOLL_LEFT_SLOTS = [1, 2, 3, 15, 5, 4, 19, 9] as const;
export const PAPER_DOLL_RIGHT_SLOTS = [10, 6, 7, 8, 11, 12, 13, 14] as const;
export const PAPER_DOLL_BOTTOM_SLOTS = [16, 17, 18] as const;

/**
 * Splits an integer copper amount (clamped >= 0) into gold, silver, and copper.
 */
export function splitCopper(copper: number): CopperBreakdown {
  const safeTotal = Math.floor(
    Math.max(0, Number.isFinite(copper) ? copper : 0),
  );
  const gold = Math.floor(safeTotal / 10000);
  const silver = Math.floor((safeTotal % 10000) / 100);
  const remCopper = safeTotal % 100;

  return { gold, silver, copper: remCopper };
}

/**
 * Formats an integer copper amount into human-readable `"Xg YYs ZZc"` text.
 */
export function formatCopperText(copper: number): string {
  const { gold, silver, copper: remCopper } = splitCopper(copper);

  if (gold > 0) {
    return `${gold}g ${String(silver).padStart(2, "0")}s ${String(remCopper).padStart(2, "0")}c`;
  }
  if (silver > 0) {
    return `${silver}s ${String(remCopper).padStart(2, "0")}c`;
  }
  return `${remCopper}c`;
}

/**
 * Formats `/played` seconds into `"Xh Ym"`, `"Ym"`, or `"< 1m"`.
 */
export function formatPlayed(seconds: number): string {
  const safeSeconds = Math.floor(
    Math.max(0, Number.isFinite(seconds) ? seconds : 0),
  );
  if (safeSeconds < 60) {
    return "< 1m";
  }

  const totalMinutes = Math.floor(safeSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes}m`;
  }
  return `${hours}h ${minutes}m`;
}

/**
 * Returns the Classic hex color for a WoW class file token (e.g. `"PALADIN"`).
 */
export function getClassColor(classFile: string): string {
  const normalized = classFile.trim().toUpperCase();
  return CLASS_COLORS[normalized] ?? FALLBACK_CLASS_COLOR;
}

function toTitleCaseWords(words: string[]): string {
  return words
    .filter((word) => word.length > 0)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Formats a class file token (e.g. `"PALADIN"`) into display text (`"Paladin"`).
 */
export function formatClassName(classFile: string): string {
  const trimmed = classFile.trim();
  if (!trimmed) {
    return "Unknown";
  }
  const spaced = trimmed.replace(/([a-z])([A-Z])/g, "$1 $2");
  return toTitleCaseWords(spaced.split(/[_\s-]+/));
}

/**
 * Formats a race file token (e.g. `"NightElf"` or `"NIGHT_ELF"`) into display text (`"Night Elf"`).
 */
export function formatRaceName(raceFile: string): string {
  const trimmed = raceFile.trim();
  if (!trimmed) {
    return "Unknown";
  }
  const spaced = trimmed.replace(/([a-z])([A-Z])/g, "$1 $2");
  return toTitleCaseWords(spaced.split(/[_\s-]+/));
}

/**
 * Resolves badge colors and label for a WoW: Forever ruleset slug.
 */
export function getRulesetBadge(slug: string): RulesetBadgeStyle {
  const normalized = slug.trim().toLowerCase();
  if (normalized === "rppvp") {
    return RULESET_BADGES["rp-pvp"]!;
  }
  return RULESET_BADGES[normalized] ?? RULESET_BADGES.normal!;
}

/**
 * Resolves item quality label and hex color from string or numeric quality values.
 */
export function getItemQualityMeta(
  quality: string | number | null | undefined,
): ItemQualityMeta {
  if (quality === null || quality === undefined) {
    return ITEM_QUALITY_META.common!;
  }
  const key = String(quality).trim().toLowerCase();
  return ITEM_QUALITY_META[key] ?? ITEM_QUALITY_META.common!;
}

const QUALITY_NAME_TO_RANK: Record<string, number> = {
  POOR: 0,
  COMMON: 1,
  UNCOMMON: 2,
  RARE: 3,
  EPIC: 4,
  LEGENDARY: 5,
  ARTIFACT: 6,
  HEIRLOOM: 7,
};

/**
 * Parses numeric or string item quality into an integer rank clamped to `[0, maxRank]`.
 */
export function parseItemQualityRank(raw: unknown, maxRank = 5): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.min(maxRank, Math.floor(raw)));
  }
  if (typeof raw === "string") {
    const rank = QUALITY_NAME_TO_RANK[raw.trim().toUpperCase()];
    if (rank !== undefined) {
      return Math.min(maxRank, rank);
    }
  }
  return 1;
}

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

const MEDIUM_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function parseDateValue(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatShortDate(
  value: string | number | Date | null | undefined,
  fallback = "—",
): string {
  const date = parseDateValue(value);
  return date ? SHORT_DATE_FORMATTER.format(date) : fallback;
}

export function formatMediumDate(
  value: string | number | Date | null | undefined,
  fallback = "—",
): string {
  const date = parseDateValue(value);
  return date ? MEDIUM_DATE_FORMATTER.format(date) : fallback;
}

export function formatDateTime(
  value: string | number | Date | null | undefined,
  fallback = "—",
): string {
  const date = parseDateValue(value);
  return date ? DATE_TIME_FORMATTER.format(date) : fallback;
}

export interface ReputationStandingStyle {
  text: string;
  bar: string;
  badgeClass: string;
}

const REPUTATION_STANDING_STYLES: Record<number, ReputationStandingStyle> = {
  1: { text: "#F87171", bar: "#991B1B", badgeClass: "bg-red-950/70 text-red-300 border-red-800/60" },
  2: { text: "#F87171", bar: "#B91C1C", badgeClass: "bg-red-950/70 text-red-300 border-red-800/60" },
  3: { text: "#FB923C", bar: "#C2410C", badgeClass: "bg-orange-950/60 text-orange-300 border-orange-800/60" },
  4: { text: "#FACC15", bar: "#A16207", badgeClass: "bg-amber-950/50 text-amber-200 border-amber-800/50" },
  5: { text: "#86EFAC", bar: "#15803D", badgeClass: "bg-emerald-950/50 text-emerald-300 border-emerald-800/50" },
  6: { text: "#34D399", bar: "#059669", badgeClass: "bg-emerald-950/60 text-emerald-300 border-emerald-700/60" },
  7: { text: "#2DD4BF", bar: "#0D9488", badgeClass: "bg-cyan-950/60 text-cyan-300 border-cyan-700/60" },
  8: { text: "#FDE047", bar: "#D4AF37", badgeClass: "bg-amber-900/50 text-amber-200 border-amber-600/70" },
};

const STANDING_NAME_TO_ID: Record<string, number> = {
  hated: 1,
  hostile: 2,
  unfriendly: 3,
  neutral: 4,
  friendly: 5,
  honored: 6,
  revered: 7,
  exalted: 8,
};

export function getReputationStandingStyle(
  standingOrId: string | number | null | undefined,
): ReputationStandingStyle {
  const id =
    typeof standingOrId === "number"
      ? Math.min(8, Math.max(1, Math.floor(standingOrId)))
      : (STANDING_NAME_TO_ID[(standingOrId ?? "neutral").trim().toLowerCase()] ?? 4);
  return REPUTATION_STANDING_STYLES[id] ?? REPUTATION_STANDING_STYLES[4]!;
}

/**
 * Returns the canonical public Chronicle path if verified & public, otherwise
 * returns the private/unverified share link `/c/s/[shareId]`.
 */
export function getChronicleSharePath(char: {
  region: string;
  slug: string;
  shareId: string;
  isPublic: boolean;
  bnetVerifiedOwner: boolean;
}): string {
  if (char.isPublic && char.bnetVerifiedOwner) {
    return `/c/${char.region.toLowerCase()}/${char.slug}`;
  }
  return `/c/s/${char.shareId}`;
}

/**
 * Returns the Wowhead Forever URL for a WoW item ID.
 */
export function getWowheadItemUrl(itemId: number): string {
  return `https://www.wowhead.com/forever/item=${itemId}`;
}

/**
 * Returns the Wowhead Forever URL for a WoW achievement ID.
 */
export function getWowheadAchievementUrl(achievementId: number): string {
  return `https://www.wowhead.com/forever/achievement=${achievementId}`;
}
