import { computeEventHash, computeSnapshotHash } from "../hash/event-hash";
import { extractSyncBatches } from "../lua-parser/normalize";
import type {
  BreadcrumbPoint,
  CharacterMeta,
  HashedCharacterSnapshot,
  HashedJourneyEvent,
  HearthAndTrailDb,
  SyncBatch,
} from "../schemas/sync";

export interface HashedSyncBatch {
  source: SyncBatch["source"];
  characterKey: string;
  meta: CharacterMeta;
  events: HashedJourneyEvent[];
  snapshots: HashedCharacterSnapshot[];
  breadcrumbs?: BreadcrumbPoint[];
}

/**
 * Extracts `SyncBatch` chunks from a normalized `HearthAndTrailDb` and attaches
 * deterministic `eventHash` and `snapshotHash` digests to every record.
 */
export function buildHashedSyncBatches(
  db: HearthAndTrailDb,
  source: SyncBatch["source"],
  maxEventsPerBatch = 500,
  maxSnapshotsPerBatch = 200,
): HashedSyncBatch[] {
  const batches = extractSyncBatches(
    db,
    source,
    maxEventsPerBatch,
    maxSnapshotsPerBatch,
  );

  return batches.map((batch) => ({
    source: batch.source,
    characterKey: batch.characterKey,
    meta: batch.meta,
    events: batch.events.map((event) => ({
      ...event,
      eventHash: computeEventHash({
        characterKey: batch.characterKey,
        type: event.type,
        ts: event.ts,
        seq: event.seq,
        level: event.level,
        mapId: event.mapId,
        instanceId: event.instanceId,
        x: event.x,
        y: event.y,
        payload: event.payload,
      }),
    })),
    snapshots: batch.snapshots.map((snapshot) => ({
      ...snapshot,
      snapshotHash: computeSnapshotHash({
        characterKey: batch.characterKey,
        reason: snapshot.reason,
        ts: snapshot.ts,
        seq: snapshot.seq,
        level: snapshot.level,
        mapId: snapshot.mapId,
        zone: snapshot.zone,
        equipment: snapshot.equipment,
        talents: snapshot.talents,
      }),
    })),
    ...(batch.breadcrumbs && batch.breadcrumbs.length > 0
      ? { breadcrumbs: batch.breadcrumbs }
      : {}),
  }));
}
