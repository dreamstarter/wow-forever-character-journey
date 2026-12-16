import { getLevelBracket } from "@hearth-and-trail/shared/coords";
import type { ChronicleEventDto, ChronicleScreenshotDto } from "./types";

export interface RouteChapter {
  id: string;
  kind: "dungeon" | "zone";
  title: string;
  levelRange: { min: number; max: number };
  bracketColor: string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number | null;
  durationSource: "played" | "wall_clock" | "none";
  questCount: number;
  totalQuestXp: number;
  totalQuestMoneyCopper: number;
  lootCount: number;
  notableLootEvents: ChronicleEventDto[];
  levelUps: number[];
  deathCount: number;
  screenshots: ChronicleScreenshotDto[];
  anchorEventId: string;
  events: ChronicleEventDto[];
}

const DUNGEON_GAP_MS = 4 * 60 * 60 * 1000;
const ZONE_BRACKET_GAP_MS = 6 * 60 * 60 * 1000;
const MAX_PLAYED_CHAPTER_DELTA_SEC = 12 * 3600;
const MAX_WALL_CLOCK_CHAPTER_MINUTES = 240;

function parseIsoMs(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isDungeonEvent(ev: ChronicleEventDto): boolean {
  return ev.instanceId !== null || Boolean(ev.instanceName?.trim());
}

function getDungeonKey(ev: ChronicleEventDto): string {
  const name = ev.instanceName?.trim().toLowerCase() ?? "";
  if (ev.instanceId !== null) {
    return `${ev.instanceId}:${name}`;
  }
  return name;
}

function readPositivePayloadNumber(
  payload: Record<string, unknown> | undefined,
  key: string,
): number {
  if (!payload) return 0;
  const raw = payload[key];
  const val = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round(val);
}

function finalizeChapter(
  index: number,
  kind: "dungeon" | "zone",
  title: string,
  events: ChronicleEventDto[],
  screenshotByEventId: ReadonlyMap<string, ChronicleScreenshotDto>,
): RouteChapter {
  let minLevel = Number.POSITIVE_INFINITY;
  let maxLevel = Number.NEGATIVE_INFINITY;
  let questCount = 0;
  let totalQuestXp = 0;
  let totalQuestMoneyCopper = 0;
  const notableLootEvents: ChronicleEventDto[] = [];
  const levelUps: number[] = [];
  let deathCount = 0;
  const screenshots: ChronicleScreenshotDto[] = [];
  const seenShotIds = new Set<string>();
  let anchorEventId = events[0]!.id;
  let foundCoordsAnchor = false;

  const playedSamples: number[] = [];

  for (const ev of events) {
    if (ev.level < minLevel) minLevel = ev.level;
    if (ev.level > maxLevel) maxLevel = ev.level;

    if (!foundCoordsAnchor && ev.coordX !== null && ev.coordY !== null) {
      anchorEventId = ev.id;
      foundCoordsAnchor = true;
    }

    if (ev.playedSeconds !== null && Number.isFinite(ev.playedSeconds)) {
      playedSamples.push(ev.playedSeconds);
    }

    if (ev.eventType === "QUEST_TURN_IN") {
      questCount += 1;
      totalQuestXp += readPositivePayloadNumber(ev.payload, "xpReward");
      totalQuestMoneyCopper += readPositivePayloadNumber(ev.payload, "moneyReward");
    } else if (ev.eventType === "LOOT") {
      notableLootEvents.push(ev);
    } else if (ev.eventType === "LEVEL_UP") {
      levelUps.push(ev.level);
    } else if (ev.eventType === "DEATH") {
      deathCount += 1;
    }

    const shot = screenshotByEventId.get(ev.id);
    if (shot && !seenShotIds.has(shot.id)) {
      seenShotIds.add(shot.id);
      screenshots.push(shot);
    }
  }

  const startedAt = events[0]!.occurredAt;
  const endedAt = events[events.length - 1]!.occurredAt;
  const startMs = parseIsoMs(startedAt);
  const endMs = parseIsoMs(endedAt);

  let durationMinutes: number | null = null;
  let durationSource: RouteChapter["durationSource"] = "none";

  if (playedSamples.length >= 2) {
    const firstPlayed = playedSamples[0]!;
    const lastPlayed = playedSamples[playedSamples.length - 1]!;
    const deltaPlayed = lastPlayed - firstPlayed;
    if (deltaPlayed > 0 && deltaPlayed <= MAX_PLAYED_CHAPTER_DELTA_SEC) {
      durationMinutes = Math.max(1, Math.round(deltaPlayed / 60));
      durationSource = "played";
    }
  }

  if (durationSource === "none" && events.length >= 2 && endMs > startMs) {
    const wallMins = Math.min(
      MAX_WALL_CLOCK_CHAPTER_MINUTES,
      Math.round((endMs - startMs) / 60000),
    );
    if (wallMins > 0) {
      durationMinutes = wallMins;
      durationSource = "wall_clock";
    }
  }

  const safeMin = Number.isFinite(minLevel) ? minLevel : 1;
  const safeMax = Number.isFinite(maxLevel) ? maxLevel : safeMin;

  return {
    id: `chapter-${index}-${kind}-${events[0]!.id}`,
    kind,
    title,
    levelRange: { min: safeMin, max: safeMax },
    bracketColor: getLevelBracket(safeMin).color,
    startedAt,
    endedAt,
    durationMinutes,
    durationSource,
    questCount,
    totalQuestXp,
    totalQuestMoneyCopper,
    lootCount: notableLootEvents.length,
    notableLootEvents,
    levelUps,
    deathCount,
    screenshots,
    anchorEventId,
    events,
  };
}

/**
 * Groups filtered Chronicle events into semantic open-world zone runs and dungeon visits
 * while summarizing quest XP/copper rewards, notable loot, level-ups, deaths, and screenshots.
 */
export function buildRouteChapters(
  events: ChronicleEventDto[],
  screenshots: ChronicleScreenshotDto[],
): RouteChapter[] {
  if (events.length === 0) {
    return [];
  }

  const ordered = [...events].sort(
    (a, b) => parseIsoMs(a.occurredAt) - parseIsoMs(b.occurredAt),
  );

  const screenshotByEventId = new Map<string, ChronicleScreenshotDto>();
  for (const shot of screenshots) {
    if (shot.eventId && !screenshotByEventId.has(shot.eventId)) {
      screenshotByEventId.set(shot.eventId, shot);
    }
  }

  const chapters: RouteChapter[] = [];
  let activeKind: "dungeon" | "zone" | null = null;
  let activeTitle = "";
  let activeKey = "";
  let activeEvents: ChronicleEventDto[] = [];

  function flushActive() {
    if (activeEvents.length === 0 || !activeKind) return;
    chapters.push(
      finalizeChapter(
        chapters.length,
        activeKind,
        activeTitle,
        activeEvents,
        screenshotByEventId,
      ),
    );
    activeEvents = [];
  }

  for (const ev of ordered) {
    const dungeon = isDungeonEvent(ev);
    const prev = activeEvents[activeEvents.length - 1] ?? null;

    if (!activeKind) {
      activeKind = dungeon ? "dungeon" : "zone";
      activeTitle = dungeon
        ? ev.instanceName?.trim() || `Instance #${ev.instanceId}`
        : ev.zoneName?.trim() || "Azeroth";
      activeKey = dungeon ? getDungeonKey(ev) : activeTitle.toLowerCase();
      activeEvents = [ev];
      continue;
    }

    if (dungeon) {
      const nextKey = getDungeonKey(ev);
      const gapMs = prev ? parseIsoMs(ev.occurredAt) - parseIsoMs(prev.occurredAt) : 0;
      const shouldSplit =
        activeKind !== "dungeon" || nextKey !== activeKey || gapMs > DUNGEON_GAP_MS;

      if (shouldSplit) {
        flushActive();
        activeKind = "dungeon";
        activeTitle = ev.instanceName?.trim() || `Instance #${ev.instanceId}`;
        activeKey = nextKey;
        activeEvents = [ev];
      } else {
        activeEvents.push(ev);
      }
      continue;
    }

    // Open-world zone event
    if (activeKind === "dungeon") {
      flushActive();
      activeKind = "zone";
      activeTitle = ev.zoneName?.trim() || "Azeroth";
      activeKey = activeTitle.toLowerCase();
      activeEvents = [ev];
      continue;
    }

    const evZone = ev.zoneName?.trim() ?? "";
    const evZoneKey = evZone.toLowerCase();
    const gapMs = prev ? parseIsoMs(ev.occurredAt) - parseIsoMs(prev.occurredAt) : 0;
    const bracketChanged = prev
      ? getLevelBracket(ev.level).key !== getLevelBracket(prev.level).key
      : false;

    const zoneChanged =
      evZone.length > 0 && activeKey !== "azeroth" && evZoneKey !== activeKey;
    const coldZoneUpgrade = evZone.length > 0 && activeKey === "azeroth";
    const sessionBracketSplit = gapMs > ZONE_BRACKET_GAP_MS && bracketChanged;

    if (zoneChanged || sessionBracketSplit) {
      flushActive();
      activeKind = "zone";
      activeTitle = evZone || activeTitle || "Azeroth";
      activeKey = activeTitle.toLowerCase();
      activeEvents = [ev];
    } else {
      if (coldZoneUpgrade) {
        activeTitle = evZone;
        activeKey = evZoneKey;
      }
      activeEvents.push(ev);
    }
  }

  flushActive();
  return chapters;
}
