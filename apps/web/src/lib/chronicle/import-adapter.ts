import type {
  ExportChroniclePayload,
  ExportEvent,
  ExportSnapshot,
} from "@hearth-and-trail/shared/export-codec";
import { normalizeRulesetSlug } from "@hearth-and-trail/shared/vault";
import { getItemQualityMeta, parseItemQualityRank } from "@/lib/format/wow";
import { buildChronicleAnalytics } from "./analytics";
import { computeSurvivalLuckIndex, extractCloseCallEntries } from "./survival-reel";
import type {
  ChronicleBreadcrumbDto,
  ChronicleCharacterDto,
  ChronicleEventDto,
  ChronicleSnapshotDto,
  ChronicleWorkspacePayload,
  StaticItemDto,
} from "./types";

export interface ImportedChronicleSummaryStats {
  totalDeaths: number;
  bossKills: number;
  rareDrops: number;
  topLootName: string | null;
  topLootQuality: number | null;
  lastZone: string | null;
}

function parseQualityNumber(raw: unknown): number {
  return parseItemQualityRank(raw, 7);
}

function splitCharacterName(meta: ExportChroniclePayload["meta"]): {
  firstName: string;
  surname: string;
} {
  if (meta.firstName && meta.surname) {
    return { firstName: meta.firstName, surname: meta.surname };
  }
  const dashIdx = meta.name.indexOf("-");
  if (dashIdx > 0 && dashIdx < meta.name.length - 1) {
    return {
      firstName: meta.name.slice(0, dashIdx),
      surname: meta.name.slice(dashIdx + 1),
    };
  }
  const spaceIdx = meta.name.indexOf(" ");
  if (spaceIdx > 0 && spaceIdx < meta.name.length - 1) {
    return {
      firstName: meta.name.slice(0, spaceIdx),
      surname: meta.name.slice(spaceIdx + 1),
    };
  }
  return {
    firstName: meta.name,
    surname: meta.realm ?? "Forever",
  };
}

/**
 * Computes summary statistics used for `/import` diagnostics, `imported_chronicles`
 * indexed columns, and rich Discord/Reddit OpenGraph cards.
 */
export function computeImportSummaryStats(
  payload: ExportChroniclePayload,
): ImportedChronicleSummaryStats {
  let totalDeaths = 0;
  let bossKills = 0;
  let rareDrops = 0;
  let topLootName: string | null = null;
  let topLootQuality = -1;
  let lastZone: string | null = null;

  for (const ev of payload.events) {
    if (ev.type === "DEATH") totalDeaths += 1;
    if (ev.type === "BOSS_KILL") bossKills += 1;
    if (ev.type === "RARE_DROP") rareDrops += 1;

    if (ev.type === "RARE_DROP" || ev.type === "LOOT") {
      const q = parseQualityNumber(ev.payload?.quality);
      const name =
        (typeof ev.payload?.itemName === "string" && ev.payload.itemName.trim()) ||
        (ev.note?.trim() ?? "");
      if (name && q >= topLootQuality) {
        topLootQuality = q;
        topLootName = name;
      }
    }

    if (ev.zone && ev.zone.trim()) {
      lastZone = ev.zone.trim();
    } else if (ev.instName && ev.instName.trim()) {
      lastZone = ev.instName.trim();
    }
  }

  return {
    totalDeaths,
    bossKills,
    rareDrops,
    topLootName,
    topLootQuality: topLootQuality >= 0 ? topLootQuality : null,
    lastZone,
  };
}

function mapExportEventToDto(ev: ExportEvent, importId: string): ChronicleEventDto {
  const payloadObj: Record<string, unknown> = { ...(ev.payload ?? {}) };
  if (ev.targetID !== undefined && payloadObj.targetId === undefined) {
    payloadObj.targetId = ev.targetID;
  }
  if (ev.itemID !== undefined && payloadObj.itemId === undefined) {
    payloadObj.itemId = ev.itemID;
  }
  if (ev.party && ev.party.length > 0 && payloadObj.party === undefined) {
    payloadObj.party = ev.party;
  }
  if (ev.shotHint && payloadObj.screenshotHint === undefined) {
    payloadObj.screenshotHint = ev.shotHint;
  }

  return {
    id: `${importId}-ev-${ev.id}`,
    eventHash: `import-${importId}-${ev.id}`,
    eventType: ev.type,
    occurredAt: new Date(ev.ts * 1000).toISOString(),
    level: ev.lvl,
    playedSeconds: ev.played ?? null,
    moneyCopper: ev.money ?? null,
    mapId: ev.mapID ?? null,
    coordX: ev.x ?? null,
    coordY: ev.y ?? null,
    zoneName: ev.zone ?? null,
    subzoneName: ev.subzone ?? null,
    instanceId: ev.instID ?? null,
    instanceName: ev.instName ?? null,
    payload: payloadObj,
    note: ev.note ?? null,
  };
}

function mapExportSnapshotToDto(
  snap: ExportSnapshot,
  importId: string,
): ChronicleSnapshotDto {
  return {
    id: `${importId}-snap-${snap.id}`,
    source: "addon",
    reason: snap.reason,
    capturedAt: new Date(snap.ts * 1000).toISOString(),
    level: snap.lvl,
    playedSeconds: snap.played ?? null,
    moneyCopper: snap.money ?? null,
    mapId: snap.mapID ?? null,
    coordX: snap.x ?? null,
    coordY: snap.y ?? null,
    zoneName: snap.zone ?? null,
    instanceId: snap.instID ?? null,
    instanceName: snap.instName ?? null,
    equipment: snap.equipment ?? {},
    talents: {},
    stats: {},
    bnetExtras: {},
  };
}

/**
 * Synthesizes chronological timeline keyframes from events whenever an import payload
 * lacks dense snapshots so the Level 1–60 Time Machine scrubber always replays smoothly.
 */
function buildScrubberSnapshots(
  payload: ExportChroniclePayload,
  events: ChronicleEventDto[],
  importId: string,
): ChronicleSnapshotDto[] {
  const realSnapshots = (payload.snapshots ?? []).map((s) =>
    mapExportSnapshotToDto(s, importId),
  );

  if (realSnapshots.length >= 6 || events.length === 0) {
    return realSnapshots;
  }

  const keyframeEvents = events.filter(
    (ev, idx) =>
      idx === 0 ||
      idx === events.length - 1 ||
      ev.eventType === "LEVEL_UP" ||
      ev.eventType === "BOSS_KILL" ||
      ev.eventType === "DEATH" ||
      ev.eventType === "ZONE_FIRST" ||
      ev.eventType === "RARE_DROP",
  );

  const merged: ChronicleSnapshotDto[] = [...realSnapshots];
  const existingKeys = new Set(
    merged.map((s) => `${s.level}:${Math.floor((Date.parse(s.capturedAt) || 0) / 1000)}`),
  );

  for (const ev of keyframeEvents) {
    const sec = Math.floor((Date.parse(ev.occurredAt) || 0) / 1000);
    const key = `${ev.level}:${sec}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);

    merged.push({
      id: `${importId}-kf-${ev.id}`,
      source: "addon",
      reason: ev.eventType,
      capturedAt: ev.occurredAt,
      level: ev.level,
      playedSeconds: ev.playedSeconds,
      moneyCopper: ev.moneyCopper,
      mapId: ev.mapId,
      coordX: ev.coordX,
      coordY: ev.coordY,
      zoneName: ev.zoneName,
      instanceId: ev.instanceId,
      instanceName: ev.instanceName,
      equipment: {},
      talents: {},
      stats: {},
      bnetExtras: {},
    });
  }

  merged.sort((a, b) => (Date.parse(a.capturedAt) || 0) - (Date.parse(b.capturedAt) || 0));
  return merged;
}

/**
 * Converts a decoded `HT1:` Chronicle export payload into the full
 * `ChronicleWorkspacePayload` consumed by `ChronicleWorkspaceClient`.
 */
export function buildWorkspaceFromImportPayload(
  payload: ExportChroniclePayload,
  options: { sharePath: string; importId: string; createdAt?: string },
): ChronicleWorkspacePayload {
  const { firstName, surname } = splitCharacterName(payload.meta);
  const rulesetSlug = normalizeRulesetSlug(
    String(payload.meta.ruleset ?? "Normal"),
    payload.meta.isHardcore,
  );
  const isHardcore = payload.meta.isHardcore || rulesetSlug === "hardcore";

  const sortedEvents = [...payload.events]
    .sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.id - b.id))
    .map((ev) => mapExportEventToDto(ev, options.importId));

  const snapshots = buildScrubberSnapshots(payload, sortedEvents, options.importId);

  const deathEvent = sortedEvents.find((ev) => ev.eventType === "DEATH") ?? null;
  const isFallen = isHardcore && deathEvent !== null;

  const latestEvent = sortedEvents[sortedEvents.length - 1] ?? null;
  const maxEventLevel = sortedEvents.reduce((max, ev) => Math.max(max, ev.level), 1);
  const effectiveLevel = Math.max(payload.meta.level ?? 1, maxEventLevel);
  const maxPlayed = sortedEvents.reduce(
    (max, ev) => Math.max(max, ev.playedSeconds ?? 0),
    payload.meta.played ?? 0,
  );
  const latestMoney = latestEvent?.moneyCopper ?? payload.meta.money ?? 0;

  const staticItems: Record<number, StaticItemDto> = {};
  for (const ev of payload.events) {
    if (ev.itemID && (ev.type === "RARE_DROP" || ev.type === "LOOT")) {
      const qNum = parseQualityNumber(ev.payload?.quality);
      const name =
        (typeof ev.payload?.itemName === "string" && ev.payload.itemName.trim()) ||
        ev.note?.trim() ||
        `Item #${ev.itemID}`;
      staticItems[ev.itemID] = {
        itemId: ev.itemID,
        name,
        quality:
          qNum === 6
            ? "ARTIFACT"
            : qNum === 7
              ? "HEIRLOOM"
              : getItemQualityMeta(qNum).label.toUpperCase(),
        itemLevel: null,
        inventoryType: null,
        iconUrl: null,
        tooltipData: {},
      };
    }
  }

  const character: ChronicleCharacterDto = {
    id: `import-${options.importId}`,
    shareId: options.importId,
    region: payload.meta.region,
    firstName,
    surname,
    slug: (payload.meta.slug ?? payload.meta.name).toLowerCase(),
    rulesetSlug,
    isHardcore,
    hcStatus: isFallen ? "fallen" : "alive",
    fallenAt: isFallen && deathEvent ? deathEvent.occurredAt : null,
    fallenEventId: isFallen && deathEvent ? deathEvent.id : null,
    fallenLevel: isFallen && deathEvent ? deathEvent.level : null,
    fallenZone: isFallen && deathEvent ? deathEvent.zoneName : null,
    fallenKiller:
      isFallen && deathEvent && typeof deathEvent.payload?.killerName === "string"
        ? deathEvent.payload.killerName
        : isFallen
          ? "Unknown"
          : null,
    fallenEpitaph: null,
    classFile: (payload.meta.class || "UNKNOWN").toUpperCase(),
    raceFile: payload.meta.race || "UNKNOWN",
    faction: payload.meta.faction || "Neutral",
    currentLevel: effectiveLevel,
    currentMoneyCopper: latestMoney,
    totalPlayedSeconds: maxPlayed,
    isPublic: true,
    allowDirectoryListing: false,
    guildOptIn: false,
    leaderboardOptIn: false,
    guildName: payload.meta.guild ?? null,
    guildSlug: null,
    guildRank: null,
    bnetVerifiedOwner: false,
    avatarUrl: null,
    renderUrl: null,
    bnetSyncStatus: "pending",
    profileTheme: "standard",
    lastAddonSyncAt: options.createdAt ?? (latestEvent?.occurredAt ?? new Date().toISOString()),
    lastBnetSyncAt: null,
  };

  const analytics = buildChronicleAnalytics(sortedEvents, snapshots);
  const breadcrumbs: ChronicleBreadcrumbDto[] = (payload.breadcrumbs ?? []).map(
    ([mapId, x, y, ts, level]) => ({
      mapId,
      x,
      y,
      recordedAt: new Date(ts * 1000).toISOString(),
      level,
    }),
  );
  const closeCallEntries = extractCloseCallEntries(sortedEvents, []);

  return {
    character,
    isOwner: false,
    canonicalAllowed: false,
    sharePath: options.sharePath,
    events: sortedEvents,
    totalEvents: sortedEvents.length,
    screenshots: [],
    snapshots,
    staticItems,
    analytics,
    breadcrumbs,
    trailMeta: {
      totalBreadcrumbs: breadcrumbs.length,
      unlocked: true,
    },
    closeCallSummary: {
      totalCount: closeCallEntries.length,
      unlocked: true,
      lowestHpPct: closeCallEntries[0]?.hpPct ?? null,
      survivalLuckIndex: computeSurvivalLuckIndex({
        closeCalls: closeCallEntries,
        currentLevel: character.currentLevel,
        isHardcore: character.isHardcore,
        hcStatus: character.hcStatus,
      }),
    },
  };
}
