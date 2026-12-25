import { correlateScreenshotsToEvents } from "@hearth-and-trail/shared/screenshots";
import type { SyncEventsResponse } from "@hearth-and-trail/shared/vault";
import type { PreparedScanPreview } from "./preview-builder";
import { transcodeScreenshotForUpload } from "./webp-transcode";

export interface SyncBatchResultLog {
  characterKey: string;
  status: string;
  preservedCloudData: boolean;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  snapshotsSkipped: number;
  screenshotsUploaded: number;
  hcTransitionedToFallen: boolean;
  warnings: string[];
}

export interface ExecuteSyncBatchesResult {
  logs: SyncBatchResultLog[];
  vaultSyncedCount: number;
}

/**
 * Executes the browser sync upload pipeline:
 * 1. Empty-file safety ping when no character batches exist
 * 2. Sequential character batch POST `/api/sync/events`
 * 3. Client WebP transcode + `/api/sync/screenshots/sign` + PUT + `/api/sync/screenshots/commit`
 * 4. Optional Account Vault POST `/api/sync/vault`
 */
export async function executeSyncBatches(
  preview: PreparedScanPreview,
): Promise<ExecuteSyncBatchesResult> {
  const logs: SyncBatchResultLog[] = [];

  if (preview.batches.length === 0 && preview.emptyFileDetected) {
    const res = await fetch("/api/sync/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: preview.source,
        emptyFile: true,
        warnings: preview.parseWarnings.slice(0, 10),
      }),
    });
    const data = (await res.json()) as {
      status: string;
      preservedCloudData?: boolean;
      warnings?: string[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error ?? "Empty-file sync check failed.");
    }
    logs.push({
      characterKey: "Empty SavedVariables Check",
      status: data.status,
      preservedCloudData: Boolean(data.preservedCloudData ?? true),
      eventsInserted: 0,
      eventsSkipped: 0,
      snapshotsInserted: 0,
      snapshotsSkipped: 0,
      screenshotsUploaded: 0,
      hcTransitionedToFallen: false,
      warnings: data.warnings ?? [],
    });
    return { logs, vaultSyncedCount: 0 };
  }

  const uploadedStorageKeys = new Set<string>();

  for (const batch of preview.batches) {
    const res = await fetch("/api/sync/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(batch),
    });
    const data = (await res.json()) as SyncEventsResponse & { error?: string };

    if (!res.ok) {
      throw new Error(data.error ?? `Sync failed for ${batch.characterKey}`);
    }

    let screenshotsUploaded = 0;

    if (data.character && preview.screenshots.length > 0 && data.eventRefs.length > 0) {
      const correlation = correlateScreenshotsToEvents(
        preview.screenshots,
        data.eventRefs,
        5,
      );

      for (const match of correlation.matched) {
        const dedupeKey = `${data.character.id}:${match.event.eventHash}`;
        if (uploadedStorageKeys.has(dedupeKey)) {
          continue;
        }
        uploadedStorageKeys.add(dedupeKey);

        const transcoded = await transcodeScreenshotForUpload(match.file.file);
        const signRes = await fetch("/api/sync/screenshots/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            characterId: data.character.id,
            eventId: match.event.eventId,
            eventHash: match.event.eventHash,
            originalFilename: match.file.filename,
            contentType: transcoded.contentType,
          }),
        });

        if (!signRes.ok) {
          continue;
        }

        const signed = (await signRes.json()) as {
          storagePath: string;
          signedUrl: string;
        };

        const putRes = await fetch(signed.signedUrl, {
          method: "PUT",
          headers: {
            "Content-Type": transcoded.contentType,
          },
          body: transcoded.blob,
        });

        if (!putRes.ok) {
          continue;
        }

        const commitRes = await fetch("/api/sync/screenshots/commit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            characterId: data.character.id,
            eventId: match.event.eventId,
            storagePath: signed.storagePath,
            originalFilename: match.file.filename,
            capturedAt: match.capturedAtSeconds,
            width: transcoded.width,
            height: transcoded.height,
            syncRunId: data.syncRunId,
          }),
        });

        if (commitRes.ok) {
          screenshotsUploaded += 1;
        }
      }
    }

    logs.push({
      characterKey: batch.characterKey,
      status: data.status,
      preservedCloudData: Boolean(data.preservedCloudData),
      eventsInserted: data.eventsInserted,
      eventsSkipped: data.eventsSkipped,
      snapshotsInserted: data.snapshotsInserted,
      snapshotsSkipped: data.snapshotsSkipped,
      screenshotsUploaded,
      hcTransitionedToFallen: data.hcTransitionedToFallen,
      warnings: data.warnings,
    });
  }

  let vaultSyncedCount = 0;
  for (const vaultBatch of preview.vaultBatches) {
    const vaultRes = await fetch("/api/sync/vault", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(vaultBatch),
    });
    if (vaultRes.ok) {
      vaultSyncedCount += 1;
    }
  }

  return { logs, vaultSyncedCount };
}
