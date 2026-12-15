import path from "node:path";
import { isWowScreenshotFilename, PLATFORM_COMPAT } from "@hearth-and-trail/shared";
import chokidar from "chokidar";
import { maskToken, type WatcherConfig } from "./config";
import { OfflineSyncQueue, UploadedScreenshotTracker } from "./queue";
import {
  writeWatcherStatus,
  type WatcherAccountStatus,
  type WatcherStatusSnapshot,
  type WatcherSyncOutcome,
} from "./status";
import {
  findSavedVariablesFiles,
  HearthTrailSyncClient,
  SyncHttpError,
  type ProcessLuaResult,
} from "./sync-client";

export interface WatcherStats {
  filesProcessed: number;
  eventsInserted: number;
  snapshotsInserted: number;
  screenshotsUploaded: number;
  queuedBatches: number;
}

function logLuaResult(res: ProcessLuaResult): void {
  const backupTag = res.backup.created
    ? `backup saved (${res.backup.retainedCount} kept${res.backup.prunedCount > 0 ? `, ${res.backup.prunedCount} pruned` : ""})`
    : `backup ${res.backup.skippedReason ?? "skipped"} (${res.backup.retainedCount} kept)`;

  const vaultTag = res.vaultBatchesSynced > 0 ? `, +${res.vaultBatchesSynced} vault` : "";
  console.log(
    `[sync-watcher] [${res.accountName}] ${res.charactersParsed} char(s), ${res.batchesAttempted} batch(es): +${res.eventsInserted} events (${res.eventsSkipped} dup), +${res.snapshotsInserted} snaps${vaultTag}, +${res.screenshotsUploaded} shots | ${backupTag}`,
  );

  for (const warn of res.warnings) {
    console.warn(`[sync-watcher] WARN: ${warn}`);
  }
}

function toAccountStatus(res: ProcessLuaResult): WatcherAccountStatus {
  return {
    accountName: res.accountName,
    charactersParsed: res.charactersParsed,
    eventsInserted: res.eventsInserted,
    eventsSkipped: res.eventsSkipped,
    snapshotsInserted: res.snapshotsInserted,
    screenshotsUploaded: res.screenshotsUploaded,
    retainedBackupsCount: res.backup.retainedCount,
    lastBackupSkippedReason: res.backup.skippedReason,
    warnings: res.warnings,
  };
}

function deriveOutcome(
  results: ProcessLuaResult[],
  queueSize: number,
  hadChangesFlushed: boolean,
): WatcherSyncOutcome {
  if (
    results.some(
      (r) =>
        r.backup.skippedReason === "empty_file" ||
        r.charactersParsed === 0 ||
        r.warnings.length > 0,
    )
  ) {
    return "warning";
  }
  if (results.some((r) => r.queuedCount > 0) || queueSize > 0) {
    return "offline_queued";
  }
  const totalNew =
    results.reduce(
      (sum, r) => sum + r.eventsInserted + r.snapshotsInserted + r.screenshotsUploaded,
      0,
    ) + (hadChangesFlushed ? 1 : 0);
  if (totalNew === 0 && results.length > 0) {
    return "no_changes";
  }
  return "success";
}

async function persistStatusSafe(
  backupRootDir: string,
  status: WatcherStatusSnapshot,
): Promise<void> {
  await writeWatcherStatus(backupRootDir, status).catch(() => undefined);
}

/**
 * Runs one full pass over all discovered `HearthAndTrail.lua` files plus any due
 * offline retries.
 */
export async function runOnce(config: WatcherConfig): Promise<WatcherStats> {
  if (!config.wowDir) {
    throw new Error(
      "World of Warcraft\\_forever_ folder is not configured. Run with --setup or --wow-dir <path>.",
    );
  }
  const backupRootDir =
    config.backupDir || path.join(config.wowDir, ".hearth-and-trail-backups");
  const queue = new OfflineSyncQueue(backupRootDir);
  const shotTracker = new UploadedScreenshotTracker(backupRootDir);
  const client = new HearthTrailSyncClient({ config, queue, shotTracker });
  const mode: WatcherStatusSnapshot["mode"] = config.dryRun ? "dry_run" : "once";

  const files = await findSavedVariablesFiles(config.wowDir);
  const stats: WatcherStats = {
    filesProcessed: 0,
    eventsInserted: 0,
    snapshotsInserted: 0,
    screenshotsUploaded: 0,
    queuedBatches: 0,
  };

  if (files.length === 0) {
    console.warn(
      `[sync-watcher] No HearthAndTrail.lua found under ${path.join(config.wowDir, "WTF", "Account")}.`,
    );
  }

  const accountResults: WatcherAccountStatus[] = [];
  const rawResults: ProcessLuaResult[] = [];
  let lastHttpStatus: number | undefined;
  let lastError: string | undefined;

  for (const filePath of files) {
    try {
      const res = await client.processLuaFile(filePath);
      logLuaResult(res);
      rawResults.push(res);
      accountResults.push(toAccountStatus(res));
      stats.filesProcessed += 1;
      stats.eventsInserted += res.eventsInserted;
      stats.snapshotsInserted += res.snapshotsInserted;
      stats.screenshotsUploaded += res.screenshotsUploaded;
      stats.queuedBatches += res.queuedCount;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (err instanceof SyncHttpError) {
        lastHttpStatus = err.statusCode;
      }
      throw err;
    }
  }

  const flushed = await client.flushOfflineQueue();
  if (flushed.succeeded > 0 || flushed.remaining > 0) {
    console.log(
      `[sync-watcher] Offline queue: ${flushed.succeeded} flushed, ${flushed.remaining} pending.`,
    );
  }

  const nowIso = new Date().toISOString();
  await persistStatusSafe(backupRootDir, {
    schemaVersion: 1,
    watcherVersion: PLATFORM_COMPAT.watcherVersion,
    state: "stopped",
    mode,
    updatedAt: nowIso,
    lastSyncAt: nowIso,
    lastOutcome: lastError
      ? "error"
      : deriveOutcome(rawResults, flushed.remaining, flushed.succeeded > 0),
    lastHttpStatus,
    lastError,
    pendingQueueCount: flushed.remaining,
    retainedBackupsCount: accountResults.reduce(
      (sum, acc) => sum + acc.retainedBackupsCount,
      0,
    ),
    accounts: accountResults,
  });

  return stats;
}

/**
 * Starts the continuous Windows `chokidar` watcher over SavedVariables & Screenshots.
 */
export async function startContinuousWatcher(
  config: WatcherConfig,
): Promise<() => Promise<void>> {
  if (!config.wowDir) {
    throw new Error(
      "World of Warcraft\\_forever_ folder is not configured. Run with --setup or --wow-dir <path>.",
    );
  }
  const backupRootDir =
    config.backupDir || path.join(config.wowDir, ".hearth-and-trail-backups");
  const queue = new OfflineSyncQueue(backupRootDir);
  const shotTracker = new UploadedScreenshotTracker(backupRootDir);
  const client = new HearthTrailSyncClient({ config, queue, shotTracker });
  const mode: WatcherStatusSnapshot["mode"] = config.dryRun ? "dry_run" : "continuous";

  console.log("[sync-watcher] Starting Hearth and Trail background watcher...");
  console.log(`[sync-watcher]   WoW Dir     : ${config.wowDir}`);
  console.log(`[sync-watcher]   API Target  : ${config.apiUrl}`);
  console.log(`[sync-watcher]   Sync Token  : ${maskToken(config.token)}`);
  console.log(`[sync-watcher]   Backups     : ${backupRootDir} (max ${config.maxBackups})`);
  console.log(`[sync-watcher]   Mode        : ${config.dryRun ? "DRY RUN" : "LIVE SYNC"}`);

  if (!config.dryRun && !config.token) {
    throw new Error(
      "Live sync requires a Personal Sync Token (--token hat_sync_... or HAT_SYNC_TOKEN). Generate one at /settings.",
    );
  }

  const accountMap = new Map<string, WatcherAccountStatus>();
  let currentStatus: WatcherStatusSnapshot = {
    schemaVersion: 1,
    watcherVersion: PLATFORM_COMPAT.watcherVersion,
    state: "running",
    mode,
    updatedAt: new Date().toISOString(),
    pendingQueueCount: 0,
    retainedBackupsCount: 0,
    accounts: [],
  };
  await persistStatusSafe(backupRootDir, currentStatus);

  const updateSnapshotFromPass = async (opts: {
    res?: ProcessLuaResult;
    flushedSucceeded?: number;
    err?: unknown;
  }) => {
    await queue.load();
    if (opts.res) {
      accountMap.set(opts.res.accountName, toAccountStatus(opts.res));
    }
    const accounts = Array.from(accountMap.values());
    const nowIso = new Date().toISOString();

    let lastHttpStatus = currentStatus.lastHttpStatus;
    let lastError: string | undefined;
    let lastOutcome: WatcherSyncOutcome = currentStatus.lastOutcome ?? "no_changes";

    if (opts.err !== undefined) {
      lastOutcome = "error";
      lastError = opts.err instanceof Error ? opts.err.message : String(opts.err);
      if (opts.err instanceof SyncHttpError) {
        lastHttpStatus = opts.err.statusCode;
      }
    } else {
      lastHttpStatus = 200;
      lastError = undefined;
      if (opts.res) {
        lastOutcome = deriveOutcome(
          [opts.res],
          queue.size(),
          (opts.flushedSucceeded ?? 0) > 0,
        );
      } else if (queue.size() > 0) {
        lastOutcome = "offline_queued";
      } else if ((opts.flushedSucceeded ?? 0) > 0) {
        lastOutcome = "success";
      }
    }

    currentStatus = {
      schemaVersion: 1,
      watcherVersion: PLATFORM_COMPAT.watcherVersion,
      state: "running",
      mode,
      updatedAt: nowIso,
      lastSyncAt: opts.err === undefined ? nowIso : currentStatus.lastSyncAt,
      lastOutcome,
      lastHttpStatus,
      lastError,
      pendingQueueCount: queue.size(),
      retainedBackupsCount: accounts.reduce(
        (sum, acc) => sum + acc.retainedBackupsCount,
        0,
      ),
      accounts,
    };
    await persistStatusSafe(backupRootDir, currentStatus);
  };

  const initialFiles = await findSavedVariablesFiles(config.wowDir);
  for (const filePath of initialFiles) {
    try {
      const res = await client.processLuaFile(filePath);
      logLuaResult(res);
      await updateSnapshotFromPass({ res });
    } catch (err) {
      console.error(
        `[sync-watcher] Initial sync error (${filePath}): ${err instanceof Error ? err.message : String(err)}`,
      );
      await updateSnapshotFromPass({ err });
    }
  }
  const initialFlush = await client.flushOfflineQueue();
  if (initialFlush.succeeded > 0 || initialFlush.remaining > 0 || initialFiles.length === 0) {
    await updateSnapshotFromPass({ flushedSucceeded: initialFlush.succeeded });
  }

  const luaWatchGlob = path.join(
    config.wowDir,
    "WTF",
    "Account",
    "*",
    "SavedVariables",
    "HearthAndTrail.lua",
  );
  const screenshotsDir = path.join(config.wowDir, "Screenshots");

  const watcher = chokidar.watch([luaWatchGlob, screenshotsDir], {
    ignoreInitial: true,
    awaitWriteFinish: {
      stabilityThreshold: 800,
      pollInterval: 100,
    },
  });

  const pendingTimers = new Map<string, NodeJS.Timeout>();

  function scheduleSync(targetLuaPath: string, reason: string) {
    const existing = pendingTimers.get(targetLuaPath);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(async () => {
      pendingTimers.delete(targetLuaPath);
      try {
        console.log(`[sync-watcher] Change detected (${reason}) -> syncing...`);
        const res = await client.processLuaFile(targetLuaPath);
        logLuaResult(res);
        await updateSnapshotFromPass({ res });
      } catch (err) {
        console.error(
          `[sync-watcher] Sync error (${targetLuaPath}): ${err instanceof Error ? err.message : String(err)}`,
        );
        await updateSnapshotFromPass({ err });
      }
    }, config.debounceMs);
    pendingTimers.set(targetLuaPath, timer);
  }

  const handleLuaEvent = (changedPath: string) => {
    if (path.basename(changedPath).toLowerCase() === "hearthandtrail.lua") {
      scheduleSync(changedPath, path.basename(changedPath));
    }
  };

  watcher.on("add", async (addedPath) => {
    if (path.basename(addedPath).toLowerCase() === "hearthandtrail.lua") {
      handleLuaEvent(addedPath);
      return;
    }
    if (isWowScreenshotFilename(path.basename(addedPath))) {
      const luaFiles = await findSavedVariablesFiles(config.wowDir);
      for (const luaFile of luaFiles) {
        scheduleSync(luaFile, `screenshot ${path.basename(addedPath)}`);
      }
    }
  });

  watcher.on("change", handleLuaEvent);

  const retryTimer = setInterval(() => {
    void client
      .flushOfflineQueue()
      .then(async (flushed) => {
        if (flushed.succeeded > 0) {
          await updateSnapshotFromPass({ flushedSucceeded: flushed.succeeded });
        } else {
          currentStatus = {
            ...currentStatus,
            state: "running",
            updatedAt: new Date().toISOString(),
            pendingQueueCount: flushed.remaining,
          };
          await persistStatusSafe(backupRootDir, currentStatus);
        }
      })
      .catch((err) => {
        console.warn(
          `[sync-watcher] Retry error: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
  }, config.retryIntervalMs);

  console.log("[sync-watcher] Watching for /reload, logout, and screenshots. Press Ctrl+C to stop.");

  return async () => {
    clearInterval(retryTimer);
    for (const t of pendingTimers.values()) {
      clearTimeout(t);
    }
    pendingTimers.clear();
    await watcher.close();
    await persistStatusSafe(backupRootDir, {
      ...currentStatus,
      state: "stopped",
      updatedAt: new Date().toISOString(),
    });
  };
}
