import type { Metadata } from "next";
import type { ChronicleCharacterDto } from "@/lib/chronicle/types";
import {
  formatClassName,
  formatPlayed,
  formatRaceName,
  getRulesetBadge,
} from "@/lib/format/wow";

export const OG_CACHE_CONTROL =
  "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";

/**
 * Generates a deterministic short cache-busting query token (`?v=`) that shifts
 * automatically whenever a character levels up, logs `/played`, or falls in Hardcore.
 */
export function buildChronicleOgVersion(
  character: Pick<
    ChronicleCharacterDto,
    "currentLevel" | "hcStatus" | "totalPlayedSeconds" | "fallenAt" | "lastAddonSyncAt"
  >,
): string {
  const level = character.currentLevel;
  const status = character.hcStatus === "fallen" ? "f" : "a";
  const playedMins = Math.floor((character.totalPlayedSeconds ?? 0) / 60);
  const tsIso = character.fallenAt ?? character.lastAddonSyncAt ?? "";
  const tsSec = tsIso ? Math.floor((Date.parse(tsIso) || 0) / 1000) : 0;
  return `${level}-${status}-${playedMins}-${tsSec}`;
}

/**
 * Builds rich, cache-safe OpenGraph & Twitter metadata for Chronicle pages.
 */
export function buildChronicleMetadata(
  character: ChronicleCharacterDto,
  options: { lastZone?: string | null; canonicalPath: string },
): Metadata {
  const isFallen = character.isHardcore && character.hcStatus === "fallen";
  const effectiveLevel =
    isFallen && character.fallenLevel ? character.fallenLevel : character.currentLevel;
  const rulesetLabel = getRulesetBadge(character.rulesetSlug).label;
  const className = formatClassName(character.classFile);
  const raceName = formatRaceName(character.raceFile);
  const played = formatPlayed(character.totalPlayedSeconds);
  const fallenTag = isFallen ? " [Fallen Hardcore]" : "";

  const title = `${character.firstName} ${character.surname} (Lv ${effectiveLevel} ${className})${fallenTag} — Hearth and Trail`;

  const description = isFallen
    ? `Fallen at Level ${effectiveLevel} in ${character.fallenZone || options.lastZone || "Azeroth"} (Slain by ${character.fallenKiller || "Unknown"}) • ${raceName} ${className} • ${played} survived on WoW: Forever (${character.region.toUpperCase()} ${rulesetLabel}).`
    : `Level ${effectiveLevel} ${raceName} ${className} • ${options.lastZone || "Azeroth"} • ${played} /played • ${character.region.toUpperCase()} ${rulesetLabel} Chronicle on WoW: Forever.`;

  const version = buildChronicleOgVersion(character);
  const ogImageUrl = `${options.canonicalPath}/opengraph-image?v=${encodeURIComponent(version)}`;

  return {
    title,
    description,
    openGraph: {
      type: "website",
      title,
      description,
      siteName: "Hearth and Trail",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${character.firstName} ${character.surname} Chronicle Card`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}
