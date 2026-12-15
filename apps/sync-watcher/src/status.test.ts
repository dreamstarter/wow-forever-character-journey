import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  getWatcherStatusPath,
  readWatcherStatus,
  writeWatcherStatus,
  type WatcherStatusSnapshot,
} from "./status";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "hat-status-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

describe("sync-watcher watcher-status.json", () => {
  it("atomically writes and reads WatcherStatusSnapshot", async () => {
    const dir = await makeTempDir();
    const snapshot: WatcherStatusSnapshot = {
      schemaVersion: 1,
      watcherVersion: "0.3.0",
      state: "running",
      mode: "continuous",
      updatedAt: "2026-12-15T18:00:00.000Z",
      lastSyncAt: "2026-12-15T18:00:00.000Z",
      lastOutcome: "no_changes",
      pendingQueueCount: 0,
      retainedBackupsCount: 4,
      accounts: [
        {
          accountName: "DREAMSTARTER",
          charactersParsed: 1,
          eventsInserted: 0,
          eventsSkipped: 25,
          snapshotsInserted: 0,
          screenshotsUploaded: 0,
          retainedBackupsCount: 4,
          lastBackupSkippedReason: "unchanged",
          warnings: [],
        },
      ],
    };

    const writtenPath = await writeWatcherStatus(dir, snapshot);
    expect(writtenPath).toBe(getWatcherStatusPath(dir));

    const loaded = await readWatcherStatus(dir);
    expect(loaded).toEqual(snapshot);
  });

  it("returns null when status file is missing or malformed", async () => {
    const dir = await makeTempDir();
    expect(await readWatcherStatus(dir)).toBeNull();

    await writeFile(getWatcherStatusPath(dir), "{not valid json", "utf8");
    expect(await readWatcherStatus(dir)).toBeNull();
  });
});
