import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export type WatcherLifecycleState = "running" | "stopped" | "error";

export type WatcherSyncOutcome =
  | "success"
  | "no_changes"
  | "warning"
  | "error"
  | "offline_queued";

export interface WatcherAccountStatus {
  accountName: string;
  charactersParsed: number;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  screenshotsUploaded: number;
  retainedBackupsCount: number;
  lastBackupSkippedReason?: "empty_file" | "unchanged";
  warnings: string[];
}

export interface WatcherStatusSnapshot {
  schemaVersion: 1;
  watcherVersion: string;
  state: WatcherLifecycleState;
  mode: "continuous" | "once" | "dry_run";
  updatedAt: string;
  lastSyncAt?: string;
  lastOutcome?: WatcherSyncOutcome;
  lastHttpStatus?: number;
  lastError?: string;
  pendingQueueCount: number;
  retainedBackupsCount: number;
  accounts: WatcherAccountStatus[];
}

const STATUS_FILENAME = "watcher-status.json";

export function getWatcherStatusPath(backupRootDir: string): string {
  return path.join(backupRootDir, STATUS_FILENAME);
}

/**
 * Atomically writes `<backupRootDir>/watcher-status.json` for local Web Sync Center diagnostics.
 */
export async function writeWatcherStatus(
  backupRootDir: string,
  status: WatcherStatusSnapshot,
): Promise<string> {
  const statusPath = getWatcherStatusPath(backupRootDir);
  await mkdir(path.dirname(statusPath), { recursive: true });
  const tmpPath = `${statusPath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmpPath, JSON.stringify(status, null, 2), "utf8");
  await rename(tmpPath, statusPath);
  return statusPath;
}

/**
 * Reads `<backupRootDir>/watcher-status.json`, returning `null` if absent or invalid.
 */
export async function readWatcherStatus(
  backupRootDir: string,
): Promise<WatcherStatusSnapshot | null> {
  const statusPath = getWatcherStatusPath(backupRootDir);
  try {
    const raw = await readFile(statusPath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const candidate = parsed as Partial<WatcherStatusSnapshot>;
    if (
      candidate.schemaVersion !== 1 ||
      typeof candidate.state !== "string" ||
      typeof candidate.updatedAt !== "string"
    ) {
      return null;
    }
    return candidate as WatcherStatusSnapshot;
  } catch {
    return null;
  }
}
