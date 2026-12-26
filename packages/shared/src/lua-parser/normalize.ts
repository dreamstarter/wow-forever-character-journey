import {
  AccountVaultBatchSchema,
  HearthAndTrailDbSchema,
  SyncBatchSchema,
  type AccountVaultBatch,
  type HearthAndTrailDb,
  type SyncBatch,
} from "../schemas/sync";
import { parseLuaSavedVariables } from "./parser";
import type { ParseHearthAndTrailResult } from "./types";

const COLD_START_WARNING =
  "HearthAndTrailDB is empty or nil (possible WoW: Forever cold-start wipe); existing cloud history must not be deleted.";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripNullFields(
  record: Record<string, unknown>,
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(record)) {
    if (val !== null && val !== undefined) {
      cleaned[key] = val;
    }
  }
  return cleaned;
}

function coerceLuaArray(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value;
  }
  if (!isPlainObject(value)) {
    return value;
  }

  const keys = Object.keys(value);
  if (keys.length === 0) {
    return [];
  }

  if (keys.every((k) => /^\d+$/.test(k))) {
    const sortedKeys = [...keys].sort((a, b) => Number(a) - Number(b));
    return sortedKeys.map((k) => value[k]);
  }

  return value;
}

function normalizeEvent(rawEvent: unknown): unknown {
  if (!isPlainObject(rawEvent)) {
    return rawEvent;
  }

  const cleaned = stripNullFields(rawEvent);

  // Normalize Schema v2 alias fields cleanly
  if (cleaned.level === undefined && cleaned.lvl !== undefined) {
    cleaned.level = cleaned.lvl;
    delete cleaned.lvl;
  }
  if (cleaned.mapId === undefined && cleaned.mapID !== undefined) {
    cleaned.mapId = cleaned.mapID;
    delete cleaned.mapID;
  }
  if (cleaned.targetId === undefined && cleaned.targetID !== undefined) {
    cleaned.targetId = cleaned.targetID;
    delete cleaned.targetID;
  }
  if (cleaned.itemId === undefined && cleaned.itemID !== undefined) {
    cleaned.itemId = cleaned.itemID;
    delete cleaned.itemID;
  }
  if (cleaned.seq === undefined && cleaned.id !== undefined) {
    cleaned.seq = cleaned.id;
  }
  if (cleaned.party !== undefined) {
    const coercedParty = coerceLuaArray(cleaned.party);
    if (Array.isArray(coercedParty) && coercedParty.length > 0) {
      cleaned.party = coercedParty.map((member) =>
        isPlainObject(member) ? stripNullFields(member) : member,
      );
    } else {
      delete cleaned.party;
    }
  }

  // Coerce empty Lua `{}` payload (or nil) into `{}`
  let payloadObj: Record<string, unknown> = {};
  if (Array.isArray(cleaned.payload)) {
    payloadObj = {};
  } else if (isPlainObject(cleaned.payload)) {
    payloadObj = { ...cleaned.payload };
  } else if (cleaned.payload !== undefined) {
    cleaned.payload = cleaned.payload;
  }

  // Lift legacy nested `instance = { id, name, difficultyId }` to flat fields
  if (isPlainObject(cleaned.instance)) {
    const legacyInstance = cleaned.instance;
    if (
      cleaned.instanceId === undefined &&
      legacyInstance.id !== undefined &&
      legacyInstance.id !== null
    ) {
      cleaned.instanceId = legacyInstance.id;
    }
    if (
      cleaned.instanceName === undefined &&
      legacyInstance.name !== undefined &&
      legacyInstance.name !== null
    ) {
      cleaned.instanceName = legacyInstance.name;
    }
    if (
      legacyInstance.difficultyId !== undefined &&
      legacyInstance.difficultyId !== null &&
      payloadObj.difficultyId === undefined
    ) {
      payloadObj.difficultyId = legacyInstance.difficultyId;
    }
    delete cleaned.instance;
  }

  if (
    cleaned.payload === undefined ||
    Array.isArray(cleaned.payload) ||
    isPlainObject(cleaned.payload)
  ) {
    cleaned.payload = payloadObj;
  }

  return cleaned;
}

function normalizeEquipment(rawEquipment: unknown): unknown {
  if (rawEquipment === null || rawEquipment === undefined) {
    return {};
  }

  if (Array.isArray(rawEquipment)) {
    if (rawEquipment.length === 0) {
      return {};
    }
    const record: Record<string, unknown> = {};
    for (let i = 0; i < rawEquipment.length; i += 1) {
      const slotValue = rawEquipment[i];
      if (slotValue !== null && slotValue !== undefined) {
        record[String(i + 1)] = isPlainObject(slotValue)
          ? stripNullFields(slotValue)
          : slotValue;
      }
    }
    return record;
  }

  if (isPlainObject(rawEquipment)) {
    const record: Record<string, unknown> = {};
    for (const [slotKey, slotValue] of Object.entries(rawEquipment)) {
      if (slotValue !== null && slotValue !== undefined) {
        record[slotKey] = isPlainObject(slotValue)
          ? stripNullFields(slotValue)
          : slotValue;
      }
    }
    return record;
  }

  return rawEquipment;
}

function normalizeSnapshot(rawSnapshot: unknown): unknown {
  if (!isPlainObject(rawSnapshot)) {
    return rawSnapshot;
  }

  const cleaned = stripNullFields(rawSnapshot);
  cleaned.equipment = normalizeEquipment(cleaned.equipment);

  if (isPlainObject(cleaned.talents)) {
    const talents = stripNullFields(cleaned.talents);
    if (talents.points !== undefined) {
      talents.points = coerceLuaArray(talents.points);
    }
    cleaned.talents = talents;
  }

  return cleaned;
}

function normalizeVaultSnapshot(rawVault: unknown): unknown {
  if (!isPlainObject(rawVault)) {
    return rawVault;
  }

  const cleaned = stripNullFields(rawVault);
  const arrayKeys = [
    "containers",
    "items",
    "currencies",
    "professions",
    "reputations",
    "lockouts",
    "recipes",
    "attunements",
  ] as const;

  for (const key of arrayKeys) {
    if (cleaned[key] !== undefined) {
      const coerced = coerceLuaArray(cleaned[key]);
      cleaned[key] = Array.isArray(coerced)
        ? coerced.map((item) => (isPlainObject(item) ? stripNullFields(item) : item))
        : coerced;
    }
  }

  if (isPlainObject(cleaned.collections)) {
    const col = stripNullFields(cleaned.collections);
    for (const colKey of ["mounts", "pets", "titles"] as const) {
      if (col[colKey] !== undefined) {
        const coerced = coerceLuaArray(col[colKey]);
        col[colKey] = Array.isArray(coerced)
          ? coerced.map((item) => (isPlainObject(item) ? stripNullFields(item) : item))
          : coerced;
      }
    }
    cleaned.collections = col;
  } else if (Array.isArray(cleaned.collections) && cleaned.collections.length === 0) {
    cleaned.collections = {};
  }

  return cleaned;
}

function normalizeBreadcrumb(
  rawBreadcrumb: unknown,
): { mapId: number; x: number; y: number; ts: number; level: number } | null {
  const coerced = coerceLuaArray(rawBreadcrumb);
  if (Array.isArray(coerced)) {
    const mapId = Number(coerced[0]);
    const x = Number(coerced[1]);
    const y = Number(coerced[2]);
    const ts = Number(coerced[3]);
    const rawLevel = coerced[4] !== undefined ? Number(coerced[4]) : 1;
    if (
      !Number.isFinite(mapId) ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(ts)
    ) {
      return null;
    }
    return {
      mapId: Math.max(0, Math.floor(mapId)),
      x: Math.min(100, Math.max(0, x)),
      y: Math.min(100, Math.max(0, y)),
      ts: Math.max(0, Math.floor(ts)),
      level: Number.isFinite(rawLevel) && rawLevel >= 1 ? Math.floor(rawLevel) : 1,
    };
  }

  if (isPlainObject(rawBreadcrumb)) {
    const cleaned = stripNullFields(rawBreadcrumb);
    const mapId = Number(cleaned.mapId ?? cleaned.mapID);
    const x = Number(cleaned.x);
    const y = Number(cleaned.y);
    const ts = Number(cleaned.ts);
    const rawLevel = cleaned.level !== undefined ? Number(cleaned.level) : 1;
    if (
      !Number.isFinite(mapId) ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(ts)
    ) {
      return null;
    }
    return {
      mapId: Math.max(0, Math.floor(mapId)),
      x: Math.min(100, Math.max(0, x)),
      y: Math.min(100, Math.max(0, y)),
      ts: Math.max(0, Math.floor(ts)),
      level: Number.isFinite(rawLevel) && rawLevel >= 1 ? Math.floor(rawLevel) : 1,
    };
  }

  return null;
}

function normalizeCharacterEntry(rawEntry: unknown): unknown {
  if (!isPlainObject(rawEntry)) {
    return rawEntry;
  }

  const cleaned = stripNullFields(rawEntry);

  // Strip addon-only v2 bookkeeping tables before Zod validation
  delete cleaned.visitedZones;
  delete cleaned.killedBosses;
  delete cleaned.knownRecipes;
  delete cleaned.repStandings;
  delete cleaned.lastBindLocation;
  delete cleaned.nemesis;
  delete cleaned.recordedMilestones;
  delete cleaned.skillMilestones;
  delete cleaned.knownCollections;

  if (isPlainObject(cleaned.meta)) {
    const meta = stripNullFields(cleaned.meta);
    if (isPlainObject(meta.lastPlayedSync)) {
      meta.lastPlayedSync = stripNullFields(meta.lastPlayedSync);
    }
    if (meta.classFile === undefined && meta.class !== undefined) {
      meta.classFile = meta.class;
    }
    if (meta.raceFile === undefined && meta.race !== undefined) {
      meta.raceFile = meta.race;
    }
    if (meta.guildName === undefined && meta.guild !== undefined) {
      meta.guildName = meta.guild;
    }
    cleaned.meta = meta;
  }

  if (cleaned.events !== undefined) {
    const eventsArr = coerceLuaArray(cleaned.events);
    cleaned.events = Array.isArray(eventsArr)
      ? eventsArr.map((ev) => normalizeEvent(ev))
      : eventsArr;
  }

  if (cleaned.snapshots !== undefined) {
    const snapshotsArr = coerceLuaArray(cleaned.snapshots);
    cleaned.snapshots = Array.isArray(snapshotsArr)
      ? snapshotsArr.map((snap) => normalizeSnapshot(snap))
      : snapshotsArr;
  }

  if (cleaned.breadcrumbs !== undefined) {
    const breadcrumbsArr = coerceLuaArray(cleaned.breadcrumbs);
    cleaned.breadcrumbs = Array.isArray(breadcrumbsArr)
      ? breadcrumbsArr
          .map((pt) => normalizeBreadcrumb(pt))
          .filter((pt): pt is NonNullable<typeof pt> => pt !== null)
      : [];
  }

  if (cleaned.vault !== undefined) {
    if (isEmptyTableLike(cleaned.vault)) {
      delete cleaned.vault;
    } else {
      cleaned.vault = normalizeVaultSnapshot(cleaned.vault);
    }
  }

  return cleaned;
}

function isEmptyTableLike(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  if (isPlainObject(value)) {
    return Object.keys(value).length === 0;
  }
  return false;
}

/**
 * Coerces Lua table quirks (empty `{}` vs `[]`, 1-based consecutive arrays in
 * `equipment`, sparse numeric keys, legacy nested `instance`) and validates
 * against `HearthAndTrailDbSchema`.
 */
export function normalizeHearthAndTrailDb(rawDb: unknown): {
  status: "ok" | "empty_or_cold_start";
  db: HearthAndTrailDb;
  warnings: string[];
} {
  if (rawDb === null || rawDb === undefined || isEmptyTableLike(rawDb)) {
    return {
      status: "empty_or_cold_start",
      db: { schemaVersion: 1, characters: {} },
      warnings: [COLD_START_WARNING],
    };
  }

  if (!isPlainObject(rawDb)) {
    throw new Error("HearthAndTrailDB must be a Lua table");
  }

  if (
    (rawDb.schemaVersion === 1 || rawDb.schemaVersion === 2) &&
    isEmptyTableLike(rawDb.characters) &&
    rawDb.settings === undefined
  ) {
    return {
      status: "empty_or_cold_start",
      db: { schemaVersion: rawDb.schemaVersion, characters: {} },
      warnings: [COLD_START_WARNING],
    };
  }

  const normalized: Record<string, unknown> = stripNullFields(rawDb);

  if (normalized.settings !== undefined) {
    if (Array.isArray(normalized.settings) && normalized.settings.length === 0) {
      normalized.settings = {};
    } else if (isPlainObject(normalized.settings)) {
      normalized.settings = stripNullFields(normalized.settings);
    }
  }

  const rawCharacters = normalized.characters;
  if (rawCharacters === undefined || Array.isArray(rawCharacters)) {
    if (Array.isArray(rawCharacters) && rawCharacters.length > 0) {
      throw new Error("HearthAndTrailDB.characters must be a keyed table");
    }
    normalized.characters = {};
  } else if (isPlainObject(rawCharacters)) {
    const charsRecord: Record<string, unknown> = {};
    for (const [charKey, charEntry] of Object.entries(rawCharacters)) {
      charsRecord[charKey] = normalizeCharacterEntry(charEntry);
    }
    normalized.characters = charsRecord;
  }

  const db = HearthAndTrailDbSchema.parse(normalized);
  const warnings: string[] = [];

  const entries = Object.values(db.characters);
  if (
    entries.length > 0 &&
    entries.every((e) => e.events.length === 0 && e.snapshots.length === 0)
  ) {
    warnings.push(
      "All characters in HearthAndTrailDB currently have 0 recorded events and 0 snapshots.",
    );
  }

  return {
    status: "ok",
    db,
    warnings,
  };
}

/**
 * Parses raw `HearthAndTrail.lua` SavedVariables text and normalizes it into
 * a validated `HearthAndTrailDb` payload.
 */
export function parseHearthAndTrailLua(
  source: string,
): ParseHearthAndTrailResult {
  if (source.trim() === "") {
    return {
      status: "empty_or_cold_start",
      db: { schemaVersion: 1, characters: {} },
      warnings: [COLD_START_WARNING],
      globals: {},
    };
  }

  const globals = parseLuaSavedVariables(source);
  const normalized = normalizeHearthAndTrailDb(globals.HearthAndTrailDB);

  return {
    ...normalized,
    globals,
  };
}

function chunkArray<T>(items: T[], size: number): T[][] {
  if (items.length === 0) {
    return [];
  }
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Splits a parsed `HearthAndTrailDb` into schema-validated `SyncBatch[]` chunks
 * respecting max batch limits (`<= 500` events, `<= 200` snapshots).
 */
export function extractSyncBatches(
  db: HearthAndTrailDb,
  source: SyncBatch["source"],
  maxEventsPerBatch = 500,
  maxSnapshotsPerBatch = 200,
): SyncBatch[] {
  const eventChunkSize = Math.max(1, Math.min(maxEventsPerBatch, 500));
  const snapshotChunkSize = Math.max(1, Math.min(maxSnapshotsPerBatch, 200));
  const batches: SyncBatch[] = [];

  for (const [characterKey, entry] of Object.entries(db.characters)) {
    const eventChunks = chunkArray(entry.events, eventChunkSize);
    const snapshotChunks = chunkArray(entry.snapshots, snapshotChunkSize);
    const breadcrumbChunks = chunkArray(entry.breadcrumbs ?? [], 1000);
    const batchCount = Math.max(
      eventChunks.length,
      snapshotChunks.length,
      breadcrumbChunks.length,
      1,
    );

    for (let i = 0; i < batchCount; i += 1) {
      const bcChunk = breadcrumbChunks[i];
      const batch = SyncBatchSchema.parse({
        source,
        characterKey,
        meta: entry.meta,
        events: eventChunks[i] ?? [],
        snapshots: snapshotChunks[i] ?? [],
        ...(bcChunk && bcChunk.length > 0 ? { breadcrumbs: bcChunk } : {}),
      });
      batches.push(batch);
    }
  }

  return batches;
}

/**
 * Extracts validated `AccountVaultBatch[]` payloads from characters that have
 * v0.4.0+ `vault` telemetry stored in `HearthAndTrailDB`.
 */
export function extractAccountVaultBatches(
  db: HearthAndTrailDb,
  source: AccountVaultBatch["source"],
): AccountVaultBatch[] {
  const batches: AccountVaultBatch[] = [];

  for (const [characterKey, entry] of Object.entries(db.characters)) {
    if (!entry.vault) {
      continue;
    }
    batches.push(
      AccountVaultBatchSchema.parse({
        source,
        characterKey,
        meta: entry.meta,
        vault: entry.vault,
      }),
    );
  }

  return batches;
}
