import { describe, expect, it } from "vitest";
import type { ChronicleCharacterDto } from "@/lib/chronicle/types";
import { buildChronicleMetadata, buildChronicleOgVersion } from "./og-meta";

function makeCharacter(
  overrides?: Partial<ChronicleCharacterDto>,
): ChronicleCharacterDto {
  return {
    id: "char-1",
    shareId: "11111111-1111-4111-8111-111111111111",
    region: "us",
    firstName: "Bramblestep",
    surname: "Wildpaw",
    slug: "bramblestep-wildpaw",
    rulesetSlug: "hardcore",
    isHardcore: true,
    hcStatus: "alive",
    fallenAt: null,
    fallenEventId: null,
    fallenLevel: null,
    fallenZone: null,
    fallenKiller: null,
    fallenEpitaph: null,
    classFile: "HUNTER",
    raceFile: "Tauren",
    faction: "Horde",
    currentLevel: 34,
    currentMoneyCopper: 420_000,
    totalPlayedSeconds: 90_000,
    isPublic: true,
    allowDirectoryListing: true,
    guildOptIn: false,
    leaderboardOptIn: false,
    guildName: null,
    guildSlug: null,
    guildRank: null,
    bnetVerifiedOwner: true,
    avatarUrl: null,
    renderUrl: null,
    bnetSyncStatus: "synced",
    lastAddonSyncAt: "2026-12-15T10:00:00Z",
    lastBnetSyncAt: null,
    ...overrides,
  };
}

describe("OG metadata and cache-busting tokens", () => {
  it("shifts version token on level-up or Hardcore death", () => {
    const alive = makeCharacter();
    const leveled = makeCharacter({ currentLevel: 35 });
    const fallen = makeCharacter({
      hcStatus: "fallen",
      fallenAt: "2026-12-15T12:00:00Z",
    });

    expect(buildChronicleOgVersion(alive)).not.toBe(buildChronicleOgVersion(leveled));
    expect(buildChronicleOgVersion(alive)).not.toBe(buildChronicleOgVersion(fallen));
  });

  it("embeds fallen killer, zone, /played, and ?v= image URL in metadata", () => {
    const fallen = makeCharacter({
      hcStatus: "fallen",
      fallenLevel: 34,
      fallenZone: "Desolace",
      fallenKiller: "Kolk",
      fallenAt: "2026-12-15T12:00:00Z",
    });

    const meta = buildChronicleMetadata(fallen, {
      lastZone: "Desolace",
      canonicalPath: "/c/us/bramblestep-wildpaw",
    });

    expect(String(meta.title)).toContain("[Fallen Hardcore]");
    expect(meta.description).toContain("Desolace");
    expect(meta.description).toContain("Kolk");
    expect(meta.description).toContain("25h 0m");
    const imgs = meta.openGraph?.images as Array<{ url: string }>;
    expect(imgs[0]?.url).toMatch(/^\/c\/us\/bramblestep-wildpaw\/opengraph-image\?v=/);
  });
});
