export type PlanTier = "free" | "solo_pro";

export const PROFILE_THEMES = [
  "standard",
  "parchment",
  "dark_fantasy",
  "class_themed",
] as const;

export type ProfileTheme = (typeof PROFILE_THEMES)[number];

export function isProfileTheme(value: unknown): value is ProfileTheme {
  return typeof value === "string" && (PROFILE_THEMES as readonly string[]).includes(value);
}

export function parseProfileTheme(
  value: unknown,
  fallback: ProfileTheme = "standard",
): ProfileTheme {
  return isProfileTheme(value) ? value : fallback;
}

export const FREE_TIER_MAX_CHARACTERS = 1;
export const FREE_TIER_MAX_SCREENSHOTS = 20;
export const SOLO_PRO_PRICE_CENTS = 500;
export const KEEPSAKE_POSTER_PRICE_CENTS = 1200;
export const GUILD_MUSEUM_PRICE_CENTS = 1200;
export const FREE_GUILD_MAX_ALBUMS = 3;
export const FREE_GUILD_MAX_PHOTOS_PER_ALBUM = 10;

export interface ProfileThemeOption {
  id: ProfileTheme;
  label: string;
  description: string;
  requiresPro: boolean;
  swatchBg: string;
  swatchAccent: string;
}

export const PROFILE_THEME_OPTIONS: ProfileThemeOption[] = [
  {
    id: "standard",
    label: "Standard Obsidian",
    description: "Classic Hearth and Trail obsidian & antique brass.",
    requiresPro: false,
    swatchBg: "#0b0e14",
    swatchAccent: "#e5b85c",
  },
  {
    id: "parchment",
    label: "Archivist Parchment",
    description: "Warm museum ledger with sepia ink and gilded bronze accents.",
    requiresPro: true,
    swatchBg: "#1e1710",
    swatchAccent: "#d9a441",
  },
  {
    id: "dark_fantasy",
    label: "Twilight Citadel",
    description: "Deep amethyst-obsidian ambiance with arcane violet highlights.",
    requiresPro: true,
    swatchBg: "#110d1b",
    swatchAccent: "#a78bfa",
  },
  {
    id: "class_themed",
    label: "Class Hall",
    description: "Dynamically tinted to match your character's WoW class color.",
    requiresPro: true,
    swatchBg: "#0f1522",
    swatchAccent: "#38bdf8",
  },
];
