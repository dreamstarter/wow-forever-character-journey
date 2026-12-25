export const PUBLIC_HANDLE_REGEX = /^[a-z0-9][a-z0-9_-]{2,29}$/;

export const RESERVED_PUBLIC_HANDLES = new Set([
  "admin",
  "api",
  "auth",
  "c",
  "g",
  "u",
  "compare",
  "combat-logs",
  "hall-of-the-fallen",
  "leaderboards",
  "login",
  "settings",
  "sync",
  "vault",
  "status",
  "health",
]);

/**
 * Converts arbitrary display names or faction labels into a lowercase kebab-case slug.
 */
export function slugifyIdentifier(name: string, fallback = "unknown"): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}

/**
 * Converts an in-game or Armory guild name into a clean URL-safe realmless guild slug.
 */
export function slugifyGuildName(name: string): string {
  return slugifyIdentifier(name, "adventurers");
}

/**
 * Normalizes a character's faction string to `"alliance" | "horde" | "neutral"`.
 */
export function normalizeFactionSlug(
  faction: string | null | undefined,
): "alliance" | "horde" | "neutral" {
  const lower = (faction ?? "").trim().toLowerCase();
  if (lower.includes("horde")) return "horde";
  if (lower.includes("alliance")) return "alliance";
  return "neutral";
}

/**
 * Builds the canonical realmless Guild Chronicle path `/g/[region]/[faction]/[guild_slug]`.
 */
export function buildGuildChroniclePath(
  region: string,
  faction: string,
  guildSlug: string,
): string {
  return `/g/${region.toLowerCase()}/${normalizeFactionSlug(faction)}/${guildSlug.toLowerCase()}`;
}

/**
 * Validates and normalizes an opt-in user public roster handle (`/u/[handle]`).
 */
export function validatePublicHandle(
  raw: string,
): { ok: true; handle: string } | { ok: false; error: string } {
  const normalized = raw.trim().toLowerCase();
  if (!PUBLIC_HANDLE_REGEX.test(normalized)) {
    return {
      ok: false,
      error:
        "Handle must be 3–30 characters using lowercase letters, numbers, hyphens, or underscores.",
    };
  }
  if (RESERVED_PUBLIC_HANDLES.has(normalized)) {
    return {
      ok: false,
      error: "That handle is reserved by Hearth and Trail.",
    };
  }
  return { ok: true, handle: normalized };
}
