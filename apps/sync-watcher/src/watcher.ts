import path from "node:path";
import { isWowScreenshotFilename } from "@hearth-and-trail/shared";
import chokidar from "chokidar";
import { maskToken, type WatcherConfig } from "./config";
import { OfflineSyncQueue, UploadedScreenshotTracker } from "./queue";
import {
  findSavedVariablesFiles,
  HearthTrailSyncClient,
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

  console.log(
    `[sync-watcher] [${res.accountName}] ${res.charactersParsed} char(s), ${res.batchesAttempted} batch(es): +${res.eventsInserted} events (${res.eventsSkipped} dup), +${res.snapshotsInserted} snaps, +${res.screenshotsUploaded} shots | ${backupTag}`,
  );

  for (const warn of res.warnings) {
    console.warn(`[sync-watcher] WARN: ${warn}`);
  }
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

  for (const filePath of files) {
    const res = await client.processLuaFile(filePath);
    logLuaResult(res);
    stats.filesProcessed += 1;
    stats.eventsInserted += res.eventsInserted;
    stats.snapshotsInserted += res.snapshotsInserted;
    stats.screenshotsUploaded += res.screenshotsUploaded;
    stats.queuedBatches += res.queuedCount;
  }

  const flushed = await client.flushOfflineQueue();
  if (flushed.succeeded > 0 || flushed.remaining > 0) {
    console.log(
      `[sync-watcher] Offline queue: ${flushed.succeeded} flushed, ${flushed.remaining} pending.`,
    );
  }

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

  const initialFiles = await findSavedVariablesFiles(config.wowDir);
  for (const filePath of initialFiles) {
    try {
      const res = await client.processLuaFile(filePath);
      logLuaResult(res);
    } catch (err) {
      console.error(
        `[sync-watcher] Initial sync error (${filePath}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
  await client.flushOfflineQueue();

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
      } catch (err) {
        console.error(
          `[sync-watcher] Sync error (${targetLuaPath}): ${err instanceof Error ? err.message : String(err)}`,
        );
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
    void client.flushOfflineQueue().catch((err) => {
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
  };
}
