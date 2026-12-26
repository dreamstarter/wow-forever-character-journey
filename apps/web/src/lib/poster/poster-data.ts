import {
  getLevelBracketColor,
  projectZoneCoordToContinent,
  simplifyTrailPoints,
} from "@hearth-and-trail/shared/coords";
import { parseItemQualityRank } from "@/lib/format/wow";
import { extractCloseCallEntries } from "@/lib/chronicle/survival-reel";
import type { ChronicleBreadcrumbDto, ChronicleWorkspacePayload } from "@/lib/chronicle/types";

export interface PosterTrailSegment {
  d: string;
  color: string;
}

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
  closeCallCount: number;
  lowestCloseCallHpPct: number | null;
  trailPointCount: number;
  trailSvgSegments: PosterTrailSegment[];
  routeStops: Array<{ zone: string; level: number }>;
  topAllies: PosterAllyEntry[];
  topBosses: PosterBossEntry[];
  iconicLoot: PosterLootEntry[];
  trophies: Array<{ kind: "mount" | "pet" | "title"; name: string }>;
  milestones: Array<{ label: string; level: number }>;
}

function qualityToNumber(raw: unknown): number {
  return parseItemQualityRank(raw, 5);
}

function buildTrailSvgSegments(
  breadcrumbs: readonly ChronicleBreadcrumbDto[],
): PosterTrailSegment[] {
  if (breadcrumbs.length < 2) {
    return [];
  }

  interface ProjectedPoint2D {
    x: number;
    y: number;
    mapId: number;
    continent: string;
    tsMs: number;
    level: number;
  }

  const projected: ProjectedPoint2D[] = [];
  for (const bc of breadcrumbs) {
    const pt = projectZoneCoordToContinent(bc.mapId, bc.x, bc.y);
    if (!pt) continue;
    projected.push({
      x: pt.continentX,
      y: pt.continentY,
      mapId: bc.mapId,
      continent: pt.continent,
      tsMs: Date.parse(bc.recordedAt) || 0,
      level: bc.level,
    });
  }

  if (projected.length < 2) {
    return [];
  }

  const continentCounts = new Map<string, number>();
  for (const pt of projected) {
    continentCounts.set(pt.continent, (continentCounts.get(pt.continent) ?? 0) + 1);
  }
  const primaryContinent =
    Array.from(continentCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    projected[0]!.continent;

  const filtered = projected.filter((pt) => pt.continent === primaryContinent);
  if (filtered.length < 2) {
    return [];
  }

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const pt of filtered) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const width = 1000;
  const height = 220;
  const padX = 28;
  const padY = 24;
  const spanX = Math.max(10, maxX - minX);
  const spanY = Math.max(10, maxY - minY);
  const scale = Math.min((width - padX * 2) / spanX, (height - padY * 2) / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;

  const toCanvas = (pt: ProjectedPoint2D) => ({
    x: Number((offsetX + (pt.x - minX) * scale).toFixed(1)),
    y: Number((offsetY + (pt.y - minY) * scale).toFixed(1)),
    level: pt.level,
  });

  const GAP_MS = 20 * 60 * 1000;
  const rawSegments: ProjectedPoint2D[][] = [];
  let current: ProjectedPoint2D[] = [filtered[0]!];

  for (let i = 1; i < filtered.length; i += 1) {
    const prev = filtered[i - 1]!;
    const curr = filtered[i]!;
    if (curr.mapId !== prev.mapId || Math.abs(curr.tsMs - prev.tsMs) > GAP_MS) {
      if (current.length > 1) rawSegments.push(current);
      current = [curr];
    } else {
      current.push(curr);
    }
  }
  if (current.length > 1) rawSegments.push(current);

  const output: PosterTrailSegment[] = [];
  for (const seg of rawSegments) {
    const simplified = simplifyTrailPoints(seg, 1.5).map(toCanvas);
    if (simplified.length < 2) continue;
    const d = simplified
      .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x} ${pt.y}`)
      .join(" ");
    const midLevel = simplified[Math.floor(simplified.length / 2)]?.level ?? 1;
    output.push({ d, color: getLevelBracketColor(midLevel) });
  }

  return output;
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
  const closeCalls = extractCloseCallEntries(workspace.events, []);
  const breadcrumbs = workspace.breadcrumbs ?? [];
  const trailSvgSegments = buildTrailSvgSegments(breadcrumbs);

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
    closeCallCount: closeCalls.length,
    lowestCloseCallHpPct: closeCalls[0]?.hpPct ?? null,
    trailPointCount: breadcrumbs.length,
    trailSvgSegments,
    routeStops,
    topAllies,
    topBosses: bosses.slice(0, 6),
    iconicLoot,
    trophies: (workspace.extras?.trophies.items ?? []).slice(0, 6).map((t) => ({
      kind: t.kind,
      name: t.name.replace("%s", "").trim() || t.name,
    })),
    milestones: (workspace.extras?.skillMilestones ?? []).slice(0, 6).map((m) => ({
      label: m.label,
      level: m.level,
    })),
  };
}
