import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import {
  buildHashedSyncBatches,
  correlateScreenshotsToEvents,
  extractAccountVaultBatches,
  isWowScreenshotFilename,
  parseHearthAndTrailLua,
  PLATFORM_COMPAT,
  type AccountVaultBatch,
  type HashedSyncBatch,
} from "@hearth-and-trail/shared";
import {
  createRollingBackup,
  extractAccountNameFromLuaPath,
  listAccountBackups,
  type BackupResult,
} from "./backup";
import type { WatcherConfig } from "./config";
import type { OfflineSyncQueue, UploadedScreenshotTracker } from "./queue";
import { decodeTgaToRgba } from "./tga";

export interface SyncedEventRef {
  eventId: string;
  eventHash: string;
  type: string;
  ts: number;
  screenshotRequestedAt?: number;
  level: number;
  zone?: string;
}

export interface ApiSyncEventsResponse {
  status: "success" | "warning";
  preservedCloudData: boolean;
  syncRunId: string;
  character: {
    id: string;
    firstName: string;
    surname: string;
    currentLevel: number;
    hcStatus: "alive" | "fallen";
  } | null;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  snapshotsSkipped: number;
  warnings: string[];
  eventRefs: SyncedEventRef[];
  hcTransitionedToFallen: boolean;
}

export interface ProcessLuaResult {
  accountName: string;
  backup: BackupResult;
  charactersParsed: number;
  batchesAttempted: number;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  vaultBatchesSynced: number;
  screenshotsUploaded: number;
  queuedCount: number;
  warnings: string[];
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

interface LocalScreenshotCandidate {
  id: string;
  filename: string;
  fullPath: string;
  lastModifiedMs: number;
}

interface EncodedScreenshot {
  buffer: Buffer;
  contentType: "image/webp" | "image/jpeg" | "image/png";
  width?: number;
  height?: number;
}

type SharpPipelineFactory = (
  input: Buffer,
  options?: { raw: { width: number; height: number; channels: 4 } },
) => {
  rotate: () => SharpChain;
  resize: (opts: { width: number; withoutEnlargement: boolean }) => SharpChain;
};

interface SharpChain {
  resize: (opts: { width: number; withoutEnlargement: boolean }) => SharpChain;
  webp: (opts: { quality: number }) => {
    toBuffer: (opts: {
      resolveWithObject: true;
    }) => Promise<{ data: Buffer; info: { width: number; height: number } }>;
  };
}

async function encodeScreenshotForUpload(
  fullPath: string,
  log?: (msg: string) => void,
): Promise<EncodedScreenshot | null> {
  const rawBuffer = await readFile(fullPath);
  const ext = path.extname(fullPath).toLowerCase();

  try {
    const sharpPkg = "sharp";
    const sharpModule = (await import(sharpPkg)) as { default: SharpPipelineFactory };
    const sharpFn = sharpModule.default;

    let chain: SharpChain;
    if (ext === ".tga") {
      const decoded = decodeTgaToRgba(rawBuffer);
      chain = sharpFn(decoded.data, {
        raw: { width: decoded.width, height: decoded.height, channels: 4 },
      }).resize({
        width: 1920,
        withoutEnlargement: true,
      });
    } else {
      chain = sharpFn(rawBuffer).rotate().resize({
        width: 1920,
        withoutEnlargement: true,
      });
    }

    const { data, info } = await chain
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: data,
      contentType: "image/webp",
      width: info.width,
      height: info.height,
    };
  } catch (err) {
    if (ext === ".tga") {
      log?.(
        `[sync-watcher] Skipping TGA screenshot ${path.basename(fullPath)}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }

    const fallbackContentType: "image/jpeg" | "image/png" =
      ext === ".png" ? "image/png" : "image/jpeg";
    return {
      buffer: rawBuffer,
      contentType: fallbackContentType,
    };
  }
}

async function listLocalScreenshots(
  screenshotsDir: string,
): Promise<LocalScreenshotCandidate[]> {
  try {
    const entries = await readdir(screenshotsDir, { withFileTypes: true });
    const candidates: LocalScreenshotCandidate[] = [];
    for (const entry of entries) {
      if (!entry.isFile() || !isWowScreenshotFilename(entry.name)) {
        continue;
      }
      const fullPath = path.join(screenshotsDir, entry.name);
      const info = await stat(fullPath).catch(() => null);
      candidates.push({
        id: fullPath,
        filename: entry.name,
        fullPath,
        lastModifiedMs: info ? info.mtimeMs : Date.now(),
      });
    }
    return candidates;
  } catch {
    return [];
  }
}

export class SyncHttpError extends Error {
  readonly statusCode: number;
  readonly retryable: boolean;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "SyncHttpError";
    this.statusCode = statusCode;
    this.retryable = statusCode >= 500 || statusCode === 429;
  }
}

async function postJson<T>(
  fetchImpl: FetchLike,
  url: string,
  token: string,
  body: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "User-Agent": `HearthAndTrail-SyncWatcher/${PLATFORM_COMPAT.watcherVersion}`,
        "X-HAT-Watcher-Version": PLATFORM_COMPAT.watcherVersion,
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new SyncHttpError(
      503,
      `Network error contacting ${url}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const parsed = (await response.json().catch(() => null)) as
    | { error?: string; detail?: string }
    | null;

  if (!response.ok) {
    const msg =
      parsed?.error ?? parsed?.detail ?? `HTTP ${response.status} from ${url}`;
    throw new SyncHttpError(response.status, msg);
  }

  return parsed as T;
}

/**
 * Discovers all `HearthAndTrail.lua` SavedVariables files inside `<wowDir>\WTF\Account\*`.
 */
export async function findSavedVariablesFiles(wowDir: string): Promise<string[]> {
  const accountRoot = path.join(wowDir, "WTF", "Account");
  try {
    const accounts = await readdir(accountRoot, { withFileTypes: true });
    const found: string[] = [];
    for (const acc of accounts) {
      if (!acc.isDirectory() || acc.name.toLowerCase() === "savedvariables") {
        continue;
      }
      const luaPath = path.join(
        accountRoot,
        acc.name,
        "SavedVariables",
        "HearthAndTrail.lua",
      );
      const exists = await stat(luaPath)
        .then((s) => s.isFile())
        .catch(() => false);
      if (exists) {
        found.push(luaPath);
      }
    }
    return found;
  } catch {
    return [];
  }
}

export class HearthTrailSyncClient {
  private readonly config: WatcherConfig;
  private readonly queue: OfflineSyncQueue;
  private readonly shotTracker: UploadedScreenshotTracker;
  private readonly fetchImpl: FetchLike;
  private readonly log: (msg: string) => void;

  constructor(options: {
    config: WatcherConfig;
    queue: OfflineSyncQueue;
    shotTracker: UploadedScreenshotTracker;
    fetchImpl?: FetchLike;
    log?: (msg: string) => void;
  }) {
    this.config = options.config;
    this.queue = options.queue;
    this.shotTracker = options.shotTracker;
    this.fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
    this.log = options.log ?? ((msg) => console.log(msg));
  }

  async sendVaultBatch(vaultBatch: AccountVaultBatch): Promise<void> {
    if (!this.config.token) {
      throw new SyncHttpError(401, "Missing Personal Sync Token (--token or HAT_SYNC_TOKEN).");
    }

    await postJson<{ status: string }>(
      this.fetchImpl,
      `${this.config.apiUrl}/api/sync/vault`,
      this.config.token,
      vaultBatch,
    );
  }

  /**
   * Sends a single `HashedSyncBatch` and correlates/uploads matching screenshots.
   */
  async sendBatchAndScreenshots(
    batch: HashedSyncBatch,
  ): Promise<{ result: ApiSyncEventsResponse; screenshotsUploaded: number }> {
    if (!this.config.token) {
      throw new SyncHttpError(401, "Missing Personal Sync Token (--token or HAT_SYNC_TOKEN).");
    }

    const eventsUrl = `${this.config.apiUrl}/api/sync/events`;
    const result = await postJson<ApiSyncEventsResponse>(
      this.fetchImpl,
      eventsUrl,
      this.config.token,
      batch,
    );

    let screenshotsUploaded = 0;
    if (
      this.config.uploadScreenshots &&
      result.character &&
      result.eventRefs.length > 0
    ) {
      screenshotsUploaded = await this.syncMatchingScreenshots(
        result.character.id,
        result.syncRunId,
        result.eventRefs,
      );
    }

    return { result, screenshotsUploaded };
  }

  private async syncMatchingScreenshots(
    characterId: string,
    syncRunId: string,
    eventRefs: SyncedEventRef[],
  ): Promise<number> {
    if (!this.config.token) return 0;

    const screenshotsDir = path.join(this.config.wowDir, "Screenshots");
    const files = await listLocalScreenshots(screenshotsDir);
    if (files.length === 0) return 0;

    const correlation = correlateScreenshotsToEvents(files, eventRefs, 5);
    let uploaded = 0;

    for (const match of correlation.matched) {
      const alreadySynced = await this.shotTracker.has(
        characterId,
        match.event.eventHash,
      );
      if (alreadySynced) {
        continue;
      }

      const encoded = await encodeScreenshotForUpload(match.file.fullPath, this.log);
      if (!encoded) {
        continue;
      }

      const signRes = await postJson<{
        storagePath: string;
        signedUrl: string;
        token?: string;
      }>(
        this.fetchImpl,
        `${this.config.apiUrl}/api/sync/screenshots/sign`,
        this.config.token,
        {
          characterId,
          eventId: match.event.eventId,
          eventHash: match.event.eventHash,
          originalFilename: match.file.filename,
          contentType: encoded.contentType,
        },
      );

      const putRes = await this.fetchImpl(signRes.signedUrl, {
        method: "PUT",
        headers: {
          "Content-Type": encoded.contentType,
        },
        body: new Uint8Array(encoded.buffer),
      });

      if (!putRes.ok) {
        throw new SyncHttpError(
          putRes.status,
          `Signed PUT upload failed for ${match.file.filename}: HTTP ${putRes.status}`,
        );
      }

      await postJson(
        this.fetchImpl,
        `${this.config.apiUrl}/api/sync/screenshots/commit`,
        this.config.token,
        {
          characterId,
          eventId: match.event.eventId,
          storagePath: signRes.storagePath,
          originalFilename: match.file.filename,
          capturedAt: match.capturedAtSeconds,
          width: encoded.width,
          height: encoded.height,
          syncRunId,
        },
      );

      await this.shotTracker.add(characterId, match.event.eventHash);
      uploaded += 1;
    }

    return uploaded;
  }

  /**
   * Flushes any offline queued batches whose retry backoff has elapsed.
   */
  async flushOfflineQueue(): Promise<{ succeeded: number; remaining: number }> {
    if (this.config.dryRun || !this.config.token) {
      await this.queue.load();
      return { succeeded: 0, remaining: this.queue.size() };
    }

    const dueItems = await this.queue.getDueItems();
    let succeeded = 0;

    for (const item of dueItems) {
      try {
        if (item.kind === "empty_file" && item.emptyFileNotice) {
          await postJson<ApiSyncEventsResponse>(
            this.fetchImpl,
            `${this.config.apiUrl}/api/sync/events`,
            this.config.token,
            {
              source: "node_watcher",
              emptyFile: true,
              warnings: item.emptyFileNotice.warnings,
            },
          );
          await this.queue.markSucceeded(item.id);
          succeeded += 1;
        } else if (item.kind === "vault" && item.vaultBatch) {
          await this.sendVaultBatch(item.vaultBatch);
          await this.queue.markSucceeded(item.id);
          succeeded += 1;
        } else if (item.batch) {
          await this.sendBatchAndScreenshots(item.batch);
          await this.queue.markSucceeded(item.id);
          succeeded += 1;
        } else {
          await this.queue.markSucceeded(item.id);
        }
      } catch (err) {
        const label =
          item.kind === "empty_file"
            ? `empty-file warning (${item.emptyFileNotice?.accountName ?? "unknown"})`
            : item.kind === "vault"
              ? `vault batch ${item.vaultBatch?.characterKey ?? item.id}`
              : `batch ${item.batch?.characterKey ?? item.id}`;
        if (err instanceof SyncHttpError && !err.retryable) {
          this.log(
            `[sync-watcher] Dropping non-retryable ${label} (HTTP ${err.statusCode}): ${err.message}`,
          );
          await this.queue.markSucceeded(item.id);
        } else {
          await this.queue.markFailed(
            item.id,
            err instanceof Error ? err.message : String(err),
          );
        }
      }
    }

    return { succeeded, remaining: this.queue.size() };
  }

  /**
   * Reads a SavedVariables file, creates a rolling backup, parses batches,
   * and uploads (or queues on transient offline failure).
   */
  async processLuaFile(luaFilePath: string): Promise<ProcessLuaResult> {
    const accountName = extractAccountNameFromLuaPath(luaFilePath);
    const content = await readFile(luaFilePath, "utf8");

    const backup = await createRollingBackup({
      wowDir: this.config.wowDir,
      accountName,
      content,
      backupRootDir: this.config.backupDir,
      maxBackups: this.config.maxBackups,
    });

    const parsed = parseHearthAndTrailLua(content);
    const warnings = [...parsed.warnings];
    const characterCount = Object.keys(parsed.db.characters).length;

    if (parsed.status === "empty_or_cold_start" || characterCount === 0) {
      const priorBackups = await listAccountBackups(
        this.config.wowDir,
        accountName,
        this.config.backupDir,
      );
      if (priorBackups.length > 0 && warnings.length === 0) {
        warnings.push(
          `SavedVariables file had 0 characters while ${priorBackups.length} local backup(s) exist.`,
        );
      }

      let queuedEmptyNoticeCount = 0;
      if (!this.config.dryRun && this.config.token) {
        try {
          await postJson<ApiSyncEventsResponse>(
            this.fetchImpl,
            `${this.config.apiUrl}/api/sync/events`,
            this.config.token,
            {
              source: "node_watcher",
              emptyFile: true,
              warnings,
            },
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const offlineWarn = `Could not deliver empty/cold-start SavedVariables warning (${msg}).`;
          warnings.push(offlineWarn);
          this.log(`[sync-watcher] WARN: ${offlineWarn}`);
          if (!(err instanceof SyncHttpError) || err.retryable) {
            await this.queue.enqueueEmptyFileNotice(accountName, [...warnings], msg);
            queuedEmptyNoticeCount = 1;
          }
        }
      }

      return {
        accountName,
        backup,
        charactersParsed: characterCount,
        batchesAttempted: 0,
        eventsInserted: 0,
        eventsSkipped: 0,
        snapshotsInserted: 0,
        vaultBatchesSynced: 0,
        screenshotsUploaded: 0,
        queuedCount: queuedEmptyNoticeCount,
        warnings,
      };
    }

    const batches = buildHashedSyncBatches(parsed.db, "node_watcher");
    const vaultBatches = extractAccountVaultBatches(parsed.db, "node_watcher");
    if (this.config.dryRun) {
      return {
        accountName,
        backup,
        charactersParsed: characterCount,
        batchesAttempted: batches.length,
        eventsInserted: 0,
        eventsSkipped: 0,
        snapshotsInserted: 0,
        vaultBatchesSynced: vaultBatches.length,
        screenshotsUploaded: 0,
        queuedCount: 0,
        warnings,
      };
    }

    if (!this.config.token) {
      throw new Error("Cannot upload without Personal Sync Token (--token or HAT_SYNC_TOKEN).");
    }

    let eventsInserted = 0;
    let eventsSkipped = 0;
    let snapshotsInserted = 0;
    let vaultBatchesSynced = 0;
    let screenshotsUploaded = 0;
    let queuedCount = 0;

    for (const batch of batches) {
      try {
        const { result, screenshotsUploaded: shotCount } =
          await this.sendBatchAndScreenshots(batch);
        eventsInserted += result.eventsInserted;
        eventsSkipped += result.eventsSkipped;
        snapshotsInserted += result.snapshotsInserted;
        screenshotsUploaded += shotCount;
        warnings.push(...result.warnings);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!(err instanceof SyncHttpError) || err.retryable) {
          await this.queue.enqueue(batch, msg);
          queuedCount += 1;
          warnings.push(`Queued offline batch for ${batch.characterKey}: ${msg}`);
        } else {
          throw err;
        }
      }
    }

    for (const vaultBatch of vaultBatches) {
      try {
        await this.sendVaultBatch(vaultBatch);
        vaultBatchesSynced += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!(err instanceof SyncHttpError) || err.retryable) {
          await this.queue.enqueueVaultBatch(vaultBatch, msg);
          queuedCount += 1;
          warnings.push(`Queued offline vault batch for ${vaultBatch.characterKey}: ${msg}`);
        } else {
          throw err;
        }
      }
    }

    return {
      accountName,
      backup,
      charactersParsed: characterCount,
      batchesAttempted: batches.length,
      eventsInserted,
      eventsSkipped,
      snapshotsInserted,
      vaultBatchesSynced,
      screenshotsUploaded,
      queuedCount,
      warnings,
    };
  }
}
