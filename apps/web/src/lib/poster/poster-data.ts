import type { ChronicleWorkspacePayload } from "@/lib/chronicle/types";

export interface PosterAllyEntry {
  name: string;
  classFile: string;
  guild: string | null;
  count: number;
}

export interface PosterBossEntry {
  name: string;
  instanceName: string | null;
  level: number;
}

export interface PosterLootEntry {
  name: string;
  quality: number;
  level: number;
}

export interface JourneyPosterData {
  characterName: string;
  classFile: string;
  raceFile: string;
  faction: string;
  region: string;
  rulesetSlug: string;
  guildName: string | null;
  level: number;
  totalPlayedSeconds: number;
  currentMoneyCopper: number;
  isHardcore: boolean;
  isFallen: boolean;
  fallenZone: string | null;
  fallenKiller: string | null;
  totalDeaths: number;
  totalBossKills: number;
  routeStops: Array<{ zone: string; level: number }>;
  topAllies: PosterAllyEntry[];
  topBosses: PosterBossEntry[];
  iconicLoot: PosterLootEntry[];
}

function qualityToNumber(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.min(5, Math.floor(raw)));
  }
  if (typeof raw === "string") {
    switch (raw.toUpperCase()) {
      case "LEGENDARY":
        return 5;
      case "EPIC":
        return 4;
      case "RARE":
        return 3;
      case "UNCOMMON":
        return 2;
      default:
        return 1;
    }
  }
  return 1;
}

/**
 * Extracts curated Level 1–60 infographic metrics from a full Chronicle workspace.
 */
export function buildJourneyPosterData(
  workspace: ChronicleWorkspacePayload,
): JourneyPosterData {
  const c = workspace.character;
  const sortedEvents = [...workspace.events].sort(
    (a, b) => (Date.parse(a.occurredAt) || 0) - (Date.parse(b.occurredAt) || 0),
  );

  const routeStops: Array<{ zone: string; level: number }> = [];
  const seenZones = new Set<string>();
  const allyCounts = new Map<string, PosterAllyEntry>();
  const bosses: PosterBossEntry[] = [];
  const seenBosses = new Set<string>();
  const lootMap = new Map<string, PosterLootEntry>();
  let totalDeaths = 0;
  let totalBossKills = 0;

  for (const ev of sortedEvents) {
    const zoneLabel = ev.zoneName ?? ev.instanceName;
    if (zoneLabel && !seenZones.has(zoneLabel) && routeStops.length < 10) {
      seenZones.add(zoneLabel);
      routeStops.push({ zone: zoneLabel, level: ev.level });
    }

    if (ev.eventType === "DEATH") {
      totalDeaths += 1;
    }

    if (ev.eventType === "BOSS_KILL") {
      totalBossKills += 1;
      const bossName =
        (typeof ev.payload?.encounterName === "string" && ev.payload.encounterName.trim()) ||
        ev.note ||
        "Boss Encounter";
      if (!seenBosses.has(bossName)) {
        seenBosses.add(bossName);
        bosses.push({
          name: bossName,
          instanceName: ev.instanceName,
          level: ev.level,
        });
      }
    }

    if (Array.isArray(ev.payload?.party)) {
      for (const rawMember of ev.payload.party) {
        if (!rawMember || typeof rawMember !== "object") continue;
        const m = rawMember as { name?: string; class?: string; guild?: string };
        const name = typeof m.name === "string" ? m.name.trim() : "";
        if (!name) continue;
        const existing = allyCounts.get(name);
        if (existing) {
          existing.count += 1;
        } else {
          allyCounts.set(name, {
            name,
            classFile: typeof m.class === "string" ? m.class.toUpperCase() : "UNKNOWN",
            guild: typeof m.guild === "string" ? m.guild : null,
            count: 1,
          });
        }
      }
    }

    if (ev.eventType === "RARE_DROP" || ev.eventType === "LOOT") {
      const itemId = typeof ev.payload?.itemId === "number" ? ev.payload.itemId : null;
      const cached = itemId ? workspace.staticItems[itemId] : undefined;
      const itemName =
        cached?.name ??
        (typeof ev.payload?.itemName === "string" && ev.payload.itemName.trim()) ??
        ev.note?.trim() ??
        "";
      if (itemName) {
        const quality = qualityToNumber(cached?.quality ?? ev.payload?.quality);
        const existing = lootMap.get(itemName);
        if (!existing || quality > existing.quality) {
          lootMap.set(itemName, { name: itemName, quality, level: ev.level });
        }
      }
    }
  }

  const topAllies = Array.from(allyCounts.values())
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 6);

  const iconicLoot = Array.from(lootMap.values())
    .sort((a, b) => b.quality - a.quality || b.level - a.level)
    .slice(0, 6);

  const isFallen = c.isHardcore && c.hcStatus === "fallen";

  return {
    characterName: `${c.firstName} ${c.surname}`.trim(),
    classFile: c.classFile,
    raceFile: c.raceFile,
    faction: c.faction,
    region: c.region,
    rulesetSlug: c.rulesetSlug,
    guildName: c.guildName ?? null,
    level: isFallen && c.fallenLevel ? c.fallenLevel : c.currentLevel,
    totalPlayedSeconds: c.totalPlayedSeconds,
    currentMoneyCopper: c.currentMoneyCopper,
    isHardcore: c.isHardcore,
    isFallen,
    fallenZone: c.fallenZone,
    fallenKiller: c.fallenKiller,
    totalDeaths,
    totalBossKills,
    routeStops,
    topAllies,
    topBosses: bosses.slice(0, 6),
    iconicLoot,
  };
}
