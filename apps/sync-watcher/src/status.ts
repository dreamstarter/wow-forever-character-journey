import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
  WatcherAccountStatus,
  WatcherLifecycleState,
  WatcherStatusSnapshot as SharedWatcherStatusSnapshot,
  WatcherSyncOutcome,
} from "@hearth-and-trail/shared";
import { atomicWriteJson } from "./fs-utils";

export type { WatcherAccountStatus, WatcherLifecycleState, WatcherSyncOutcome };

export interface WatcherStatusSnapshot extends SharedWatcherStatusSnapshot {
  schemaVersion: 1;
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
  await atomicWriteJson(statusPath, status);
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
