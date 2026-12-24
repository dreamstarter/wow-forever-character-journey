import type {
  GuildEncounterPerspective,
  GuildNotableDrop,
  GuildRaidDeath,
  GuildRosterAttendee,
  PooledScreenshot,
  RaidNightAlbum,
  SharedEncounter,
} from "./types";

export const ENCOUNTER_MERGE_WINDOW_SECONDS = 120;
export const RAID_NIGHT_SESSION_GAP_SECONDS = 4 * 3600;

export interface MergeMemberInput {
  id: string;
  firstName: string;
  surname: string;
  classFile: string;
  isHardcore: boolean;
  sharePath: string;
}

export interface MergeEventInput {
  id: string;
  characterId: string;
  eventType: string;
  occurredAt: Date;
  level: number;
  zoneName: string | null;
  instanceId: number | null;
  instanceName: string | null;
  payload: Record<string, unknown>;
}

export interface MergeScreenshotInput {
  id: string;
  characterId: string;
  eventId: string | null;
  capturedAt: Date;
  caption: string | null;
  signedUrl: string;
}

export interface MergeGuildInput {
  guildKey: string;
  members: MergeMemberInput[];
  events: MergeEventInput[];
  screenshots: MergeScreenshotInput[];
  staticItemNames?: Record<number, { name: string; quality: string }>;
  sentRecapByAlbumKey?: Record<string, string>;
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

function extractPartyArray(
  payload: Record<string, unknown>,
): Array<{ name: string; classFile: string; guild: string | null }> {
  const raw = payload.party;
  if (!Array.isArray(raw)) return [];
  const out: Array<{ name: string; classFile: string; guild: string | null }> = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as { name?: unknown; class?: unknown; guild?: unknown };
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    if (!name) continue;
    out.push({
      name,
      classFile: typeof obj.class === "string" ? obj.class.toUpperCase() : "UNKNOWN",
      guild: typeof obj.guild === "string" && obj.guild.trim() ? obj.guild.trim() : null,
    });
  }
  return out;
}

function deriveBossIdentity(ev: MergeEventInput): {
  bossKey: string;
  bossName: string;
  encounterId: number | null;
} {
  const rawEncId = ev.payload.encounterId;
  const encounterId =
    typeof rawEncId === "number" && Number.isInteger(rawEncId) && rawEncId > 0
      ? rawEncId
      : null;
  const rawTargetId = ev.payload.targetId;
  const targetId =
    typeof rawTargetId === "number" && Number.isInteger(rawTargetId) && rawTargetId > 0
      ? rawTargetId
      : null;
  const rawName =
    (typeof ev.payload.encounterName === "string" && ev.payload.encounterName.trim()) ||
    (typeof ev.payload.note === "string" && ev.payload.note.trim()) ||
    "Boss Encounter";

  if (encounterId !== null) {
    return { bossKey: `enc:${encounterId}`, bossName: rawName, encounterId };
  }
  if (targetId !== null) {
    return { bossKey: `npc:${targetId}`, bossName: rawName, encounterId: null };
  }
  const normalizedName = rawName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    bossKey: `name:${ev.instanceId ?? 0}:${normalizedName}`,
    bossName: rawName,
    encounterId: null,
  };
}

function addNormalizedRosterNames(target: Set<string>, rawName: string): void {
  const normalized = rawName.trim().toLowerCase();
  if (!normalized) return;
  target.add(normalized);
  const dashIdx = normalized.indexOf("-");
  if (dashIdx > 0) {
    target.add(normalized.slice(0, dashIdx));
  }
}

function hasPartyOverlap(
  a: { hasParty: boolean; rosterNames: Set<string>; instanceId: number | null },
  b: { hasParty: boolean; rosterNames: Set<string>; instanceId: number | null },
): boolean {
  if (a.hasParty && b.hasParty) {
    for (const name of a.rosterNames) {
      if (b.rosterNames.has(name)) {
        return true;
      }
    }
    return false;
  }
  // Legacy logs missing `party[]`: require matching instanceId (or both null).
  return a.instanceId === b.instanceId;
}

function makeAlbumKey(
  guildKey: string,
  instanceName: string | null,
  startedAtSec: number,
): string {
  const d = new Date(startedAtSec * 1000);
  const datePart = d.toISOString().slice(0, 10);
  const instSlug = (instanceName ?? "azeroth")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "azeroth";
  const shortGuild = guildKey
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${shortGuild}-${datePart}-${instSlug}-${startedAtSec}`;
}

/**
 * Deduplicates shared guild `BOSS_KILL` encounters (`±120s` + `party[]` overlap)
 * and groups surrounding drops, deaths, and pooled multi-perspective screenshots
 * into chronological `RaidNightAlbum[]` (newest first).
 */
export function mergeGuildRaidNights(input: MergeGuildInput): {
  albums: RaidNightAlbum[];
  bossKillCountsByCharId: Record<string, number>;
  totalBossKills: number;
  totalPooledPhotos: number;
} {
  const memberById = new Map(input.members.map((m) => [m.id, m]));
  const memberByFirstName = new Map(
    input.members.map((m) => [m.firstName.toLowerCase(), m]),
  );

  // Index screenshots by eventId and characterId
  const shotsByEventId = new Map<string, MergeScreenshotInput[]>();
  const shotsByCharId = new Map<string, MergeScreenshotInput[]>();
  for (const s of input.screenshots) {
    if (s.eventId) {
      const list = shotsByEventId.get(s.eventId) ?? [];
      list.push(s);
      shotsByEventId.set(s.eventId, list);
    }
    const charList = shotsByCharId.get(s.characterId) ?? [];
    charList.push(s);
    shotsByCharId.set(s.characterId, charList);
  }

  // Sort BOSS_KILL events chronologically with deterministic tie-breakers
  const bossEvents = input.events
    .filter((ev) => ev.eventType === "BOSS_KILL" && memberById.has(ev.characterId))
    .sort(
      (a, b) =>
        a.occurredAt.getTime() - b.occurredAt.getTime() ||
        a.characterId.localeCompare(b.characterId) ||
        a.id.localeCompare(b.id),
    );

  interface EncounterCluster {
    bossKey: string;
    bossName: string;
    encounterId: number | null;
    instanceId: number | null;
    instanceName: string | null;
    timestampsSec: number[];
    isFirstKill: boolean;
    events: MergeEventInput[];
    hasParty: boolean;
    rosterNames: Set<string>;
    rosterMap: Map<string, GuildRosterAttendee>;
  }

  const clusters: EncounterCluster[] = [];

  for (const ev of bossEvents) {
    const member = memberById.get(ev.characterId)!;
    const tsSec = Math.floor(ev.occurredAt.getTime() / 1000);
    const { bossKey, bossName, encounterId } = deriveBossIdentity(ev);
    const partyList = extractPartyArray(ev.payload);
    const hasParty = partyList.length > 0;

    const rosterNames = new Set<string>();
    addNormalizedRosterNames(rosterNames, member.firstName);
    for (const p of partyList) {
      addNormalizedRosterNames(rosterNames, p.name);
    }

    const candidateInfo = { hasParty, rosterNames, instanceId: ev.instanceId };

    // Find matching cluster anchored to its earliest kill within ±120s (prevents chaining drift)
    let targetCluster: EncounterCluster | null = null;
    for (let i = clusters.length - 1; i >= 0; i -= 1) {
      const c = clusters[i]!;
      const minTs = c.timestampsSec[0]!;
      if (tsSec - minTs > ENCOUNTER_MERGE_WINDOW_SECONDS) {
        continue;
      }
      if (c.bossKey !== bossKey) {
        continue;
      }
      if (!hasPartyOverlap(c, candidateInfo)) {
        continue;
      }
      targetCluster = c;
      break;
    }

    if (!targetCluster) {
      targetCluster = {
        bossKey,
        bossName,
        encounterId,
        instanceId: ev.instanceId,
        instanceName: ev.instanceName ?? ev.zoneName,
        timestampsSec: [],
        isFirstKill: false,
        events: [],
        hasParty: false,
        rosterNames: new Set(),
        rosterMap: new Map(),
      };
      clusters.push(targetCluster);
    }

    targetCluster.events.push(ev);
    targetCluster.timestampsSec.push(tsSec);
    if (ev.payload.firstKill === true) {
      targetCluster.isFirstKill = true;
    }
    if (hasParty) {
      targetCluster.hasParty = true;
    }
    for (const name of rosterNames) {
      targetCluster.rosterNames.add(name);
    }

    // Record uploader in rosterMap
    const uploaderKey = member.firstName.toLowerCase();
    if (!targetCluster.rosterMap.has(uploaderKey)) {
      targetCluster.rosterMap.set(uploaderKey, {
        name: member.firstName,
        classFile: member.classFile,
        guild: null,
        sharePath: member.sharePath,
        killCount: 1,
      });
    }

    for (const p of partyList) {
      const pk = p.name.toLowerCase();
      if (!targetCluster.rosterMap.has(pk)) {
        const linked = memberByFirstName.get(pk);
        targetCluster.rosterMap.set(pk, {
          name: p.name,
          classFile: p.classFile !== "UNKNOWN" ? p.classFile : (linked?.classFile ?? "UNKNOWN"),
          guild: p.guild,
          sharePath: linked?.sharePath ?? null,
          killCount: 1,
        });
      }
    }
  }

  // Convert clusters into SharedEncounter objects & count boss participation
  const bossKillCountsByCharId: Record<string, number> = {};
  const sharedEncounters: Array<{ enc: SharedEncounter; tsSec: number }> = [];

  for (const c of clusters) {
    const sortedTs = [...c.timestampsSec].sort((a, b) => a - b);
    const medianTs = sortedTs[Math.floor(sortedTs.length / 2)]!;
    const seenChars = new Set<string>();
    const perspectives: GuildEncounterPerspective[] = [];
    const seenShots = new Set<string>();
    const photos: PooledScreenshot[] = [];

    for (const ev of c.events) {
      const member = memberById.get(ev.characterId)!;
      if (!seenChars.has(member.id)) {
        seenChars.add(member.id);
        bossKillCountsByCharId[member.id] = (bossKillCountsByCharId[member.id] ?? 0) + 1;
        perspectives.push({
          characterId: member.id,
          eventId: ev.id,
          name: `${member.firstName} ${member.surname}`.trim(),
          classFile: member.classFile,
          sharePath: member.sharePath,
        });
      }

      const directShots = shotsByEventId.get(ev.id) ?? [];
      const fallbackShots = (shotsByCharId.get(member.id) ?? []).filter(
        (s) =>
          !s.eventId &&
          Math.abs(Math.floor(s.capturedAt.getTime() / 1000) - medianTs) <=
            ENCOUNTER_MERGE_WINDOW_SECONDS,
      );

      for (const shot of [...directShots, ...fallbackShots]) {
        if (seenShots.has(shot.id)) continue;
        seenShots.add(shot.id);
        photos.push({
          id: shot.id,
          eventId: shot.eventId,
          characterId: shot.characterId,
          photographerName: member.firstName,
          photographerClass: member.classFile,
          capturedAt: shot.capturedAt.toISOString(),
          caption: shot.caption,
          signedUrl: shot.signedUrl,
        });
      }
    }

    sharedEncounters.push({
      tsSec: medianTs,
      enc: {
        encounterKey: `${c.bossKey}:${medianTs}`,
        bossKey: c.bossKey,
        bossName: c.bossName,
        encounterId: c.encounterId,
        instanceId: c.instanceId,
        instanceName: c.instanceName,
        killedAt: new Date(medianTs * 1000).toISOString(),
        isFirstKill: c.isFirstKill,
        perspectives,
        roster: Array.from(c.rosterMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
        photos,
      },
    });
  }

  // Group shared encounters into Raid Night Albums by 4h session gap
  const albumGroups: Array<{
    startTs: number;
    endTs: number;
    encounters: SharedEncounter[];
  }> = [];

  for (const item of sharedEncounters) {
    const last = albumGroups[albumGroups.length - 1];
    if (!last || item.tsSec - last.endTs > RAID_NIGHT_SESSION_GAP_SECONDS) {
      albumGroups.push({
        startTs: item.tsSec,
        endTs: item.tsSec,
        encounters: [item.enc],
      });
    } else {
      last.endTs = Math.max(last.endTs, item.tsSec);
      last.encounters.push(item.enc);
    }
  }

  const dropEvents = input.events.filter(
    (ev) =>
      (ev.eventType === "RARE_DROP" || ev.eventType === "LOOT") &&
      memberById.has(ev.characterId),
  );
  const deathEvents = input.events.filter(
    (ev) => ev.eventType === "DEATH" && memberById.has(ev.characterId),
  );

  let totalPooledPhotos = 0;

  const albums: RaidNightAlbum[] = albumGroups.map((group) => {
    const windowStart = group.startTs - 1800;
    const windowEnd = group.endTs + 1800;

    // Pick primary instance name (most frequent)
    const instCounts = new Map<string, number>();
    for (const enc of group.encounters) {
      if (enc.instanceName) {
        instCounts.set(enc.instanceName, (instCounts.get(enc.instanceName) ?? 0) + 1);
      }
    }
    const primaryInstance =
      Array.from(instCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    const albumKey = makeAlbumKey(input.guildKey, primaryInstance, group.startTs);
    const dateLabel = new Date(group.startTs * 1000).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });

    const attendeeMap = new Map<string, GuildRosterAttendee>();
    const pooledPhotoMap = new Map<string, PooledScreenshot>();
    for (const enc of group.encounters) {
      for (const r of enc.roster) {
        const key = r.name.toLowerCase();
        const existing = attendeeMap.get(key);
        if (existing) {
          existing.killCount += 1;
        } else {
          attendeeMap.set(key, { ...r, killCount: 1 });
        }
      }
      for (const p of enc.photos) {
        if (!pooledPhotoMap.has(p.id)) {
          pooledPhotoMap.set(p.id, p);
        }
      }
    }

    const notableDrops: GuildNotableDrop[] = [];
    for (const ev of dropEvents) {
      const ts = Math.floor(ev.occurredAt.getTime() / 1000);
      if (ts < windowStart || ts > windowEnd) continue;
      const member = memberById.get(ev.characterId)!;
      const itemId =
        typeof ev.payload.itemId === "number" ? ev.payload.itemId : null;
      const cached = itemId ? input.staticItemNames?.[itemId] : undefined;
      const quality = qualityToNumber(cached?.quality ?? ev.payload.quality);
      if (ev.eventType === "LOOT" && quality < 3) continue;
      const itemName =
        cached?.name ??
        (typeof ev.payload.itemName === "string" && ev.payload.itemName.trim()
          ? ev.payload.itemName.trim()
          : `Item #${itemId ?? "?"}`);
      notableDrops.push({
        id: ev.id,
        itemName,
        itemId,
        quality,
        occurredAt: ev.occurredAt.toISOString(),
        looterName: member.firstName,
        looterClass: member.classFile,
        looterSharePath: member.sharePath,
      });
    }
    notableDrops.sort((a, b) => b.quality - a.quality);

    const deaths: GuildRaidDeath[] = [];
    for (const ev of deathEvents) {
      const ts = Math.floor(ev.occurredAt.getTime() / 1000);
      if (ts < windowStart || ts > windowEnd) continue;
      const member = memberById.get(ev.characterId)!;
      deaths.push({
        id: ev.id,
        characterName: `${member.firstName} ${member.surname}`.trim(),
        characterClass: member.classFile,
        characterSharePath: member.sharePath,
        level: ev.level,
        zoneName: ev.zoneName ?? ev.instanceName,
        killerName:
          typeof ev.payload.killerName === "string" && ev.payload.killerName
            ? ev.payload.killerName
            : null,
        isHardcore: member.isHardcore,
        occurredAt: ev.occurredAt.toISOString(),
      });
    }

    const pooledPhotos = Array.from(pooledPhotoMap.values());
    totalPooledPhotos += pooledPhotos.length;

    return {
      albumKey,
      title: `${primaryInstance ?? "Raid Night"} — ${dateLabel}`,
      instanceName: primaryInstance,
      startedAt: new Date(group.startTs * 1000).toISOString(),
      endedAt: new Date(group.endTs * 1000).toISOString(),
      durationSeconds: Math.max(0, group.endTs - group.startTs),
      encounters: group.encounters,
      notableDrops,
      deaths,
      pooledPhotos,
      attendees: Array.from(attendeeMap.values()).sort(
        (a, b) => b.killCount - a.killCount || a.name.localeCompare(b.name),
      ),
      recapSentAt: input.sentRecapByAlbumKey?.[albumKey] ?? null,
    };
  });

  // Sort newest raid night first
  albums.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));

  return {
    albums,
    bossKillCountsByCharId,
    totalBossKills: sharedEncounters.length,
    totalPooledPhotos,
  };
}
