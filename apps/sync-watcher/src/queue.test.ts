import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { HashedSyncBatch } from "@hearth-and-trail/shared";
import { computeBackoffMs, OfflineSyncQueue } from "./queue";

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "hat-queue-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

function makeBatch(): HashedSyncBatch {
  return {
    source: "node_watcher",
    characterKey: "US:Lunicide-Moonweaver",
    meta: {
      region: "us",
      firstName: "Lunicide",
      surname: "Moonweaver",
      slug: "lunicide-moonweaver",
      ruleset: "Normal",
      isHardcore: false,
      classFile: "PALADIN",
      raceFile: "Scourge",
      faction: "Horde",
    },
    events: [
      {
        seq: 1,
        type: "LOGIN",
        ts: 1700000000,
        level: 51,
        payload: {},
        eventHash: "a".repeat(64),
      },
    ],
    snapshots: [],
  };
}

describe("sync-watcher offline queue", () => {
  it("computes bounded exponential backoff", () => {
    expect(computeBackoffMs(1)).toBe(5_000);
    expect(computeBackoffMs(2)).toBe(15_000);
    expect(computeBackoffMs(3)).toBe(45_000);
    expect(computeBackoffMs(4)).toBe(120_000);
    expect(computeBackoffMs(5)).toBe(300_000);
    expect(computeBackoffMs(99)).toBe(300_000);
  });

  it("persists queued batches across reloads and removes on success", async () => {
    const dir = await makeTempDir();
    const queue1 = new OfflineSyncQueue(dir);
    const batch = makeBatch();

    const item = await queue1.enqueue(batch, "ECONNREFUSED", 10_000);
    expect(queue1.size()).toBe(1);
    expect(item.nextAttemptAt).toBe(15_000);

    // Reload from disk in a new queue instance
    const queue2 = new OfflineSyncQueue(dir);
    expect(await queue2.getDueItems(14_999)).toHaveLength(0);
    expect(await queue2.getDueItems(15_000)).toHaveLength(1);

    await queue2.markFailed(item.id, "HTTP 502", 15_000);
    expect(await queue2.getDueItems(29_999)).toHaveLength(0);
    expect(await queue2.getDueItems(30_000)).toHaveLength(1);

    await queue2.markSucceeded(item.id);
    expect(queue2.size()).toBe(0);

    const queue3 = new OfflineSyncQueue(dir);
    expect(await queue3.load()).toHaveLength(0);
  });
});
