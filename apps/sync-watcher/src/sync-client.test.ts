import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { WatcherConfig } from "./config";
import { OfflineSyncQueue, UploadedScreenshotTracker } from "./queue";
import { HearthTrailSyncClient, type FetchLike } from "./sync-client";

const tempDirs: string[] = [];

async function makeWowDir(): Promise<{
  wowDir: string;
  luaPath: string;
  screenshotsDir: string;
}> {
  const wowDir = await mkdtemp(path.join(os.tmpdir(), "hat-sync-client-test-"));
  tempDirs.push(wowDir);
  const svDir = path.join(wowDir, "WTF", "Account", "DREAMSTARTER", "SavedVariables");
  const screenshotsDir = path.join(wowDir, "Screenshots");
  await mkdir(svDir, { recursive: true });
  await mkdir(screenshotsDir, { recursive: true });
  return {
    wowDir,
    luaPath: path.join(svDir, "HearthAndTrail.lua"),
    screenshotsDir,
  };
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

function makeSampleLua(levelUpTs: number): string {
  return `HearthAndTrailDB = {
  ["schemaVersion"] = 1,
  ["settings"] = {},
  ["characters"] = {
    ["US:Lunicide-Moonweaver"] = {
      ["meta"] = {
        ["region"] = "us",
        ["firstName"] = "Lunicide",
        ["surname"] = "Moonweaver",
        ["slug"] = "lunicide-moonweaver",
        ["ruleset"] = "Normal",
        ["isHardcore"] = false,
        ["classFile"] = "PALADIN",
        ["raceFile"] = "Scourge",
        ["faction"] = "Horde",
      },
      ["events"] = {
        {
          ["seq"] = 1,
          ["type"] = "LEVEL_UP",
          ["ts"] = ${levelUpTs},
          ["level"] = 52,
          ["played"] = 1335000,
          ["money"] = 412099,
          ["zone"] = "Feralas",
          ["screenshotRequestedAt"] = ${levelUpTs},
          ["payload"] = { ["newLevel"] = 52 },
        },
      },
      ["snapshots"] = {},
    },
  },
}`;
}

function makeConfig(wowDir: string, overrides?: Partial<WatcherConfig>): WatcherConfig {
  return {
    wowDir,
    backupDir: path.join(wowDir, ".hearth-and-trail-backups"),
    apiUrl: "https://hearth-and-trail.vercel.app",
    token: "hat_sync_test_token_value",
    once: true,
    dryRun: false,
    uploadScreenshots: true,
    debounceMs: 100,
    maxBackups: 10,
    retryIntervalMs: 30_000,
    help: false,
    setup: false,
    installAutostart: false,
    uninstallAutostart: false,
    installAddon: false,
    restoreLatest: false,
    force: false,
    needsSetup: false,
    ...overrides,
  };
}

describe("sync-watcher HearthTrailSyncClient", () => {
  it("syncs events with Bearer token and correlates + commits matching screenshots", async () => {
    const { wowDir, luaPath, screenshotsDir } = await makeWowDir();
    // 12/14/26 20:00:00 local time
    const localDate = new Date(2026, 11, 14, 20, 0, 0);
    const ts = Math.floor(localDate.getTime() / 1000);

    await writeFile(luaPath, makeSampleLua(ts), "utf8");
    // 1x1 PNG buffer
    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    await writeFile(
      path.join(screenshotsDir, "WoWScrnShot_121426_200001.png"),
      tinyPng,
    );

    const calls: Array<{ url: string; method: string; auth?: string }> = [];

    const mockFetch: FetchLike = async (url, init) => {
      const headers = init?.headers as Record<string, string> | undefined;
      calls.push({
        url,
        method: init?.method ?? "GET",
        auth: headers?.Authorization,
      });

      if (url.endsWith("/api/sync/events")) {
        const body = JSON.parse(String(init?.body)) as {
          events: Array<{ eventHash: string; ts: number; level: number }>;
        };
        return new Response(
          JSON.stringify({
            status: "success",
            preservedCloudData: false,
            syncRunId: "11111111-1111-4111-8111-111111111111",
            character: {
              id: "22222222-2222-4222-8222-222222222222",
              firstName: "Lunicide",
              surname: "Moonweaver",
              currentLevel: 52,
              hcStatus: "alive",
            },
            eventsInserted: 1,
            eventsSkipped: 0,
            snapshotsInserted: 0,
            snapshotsSkipped: 0,
            warnings: [],
            eventRefs: [
              {
                eventId: "33333333-3333-4333-8333-333333333333",
                eventHash: body.events[0]!.eventHash,
                type: "LEVEL_UP",
                ts: body.events[0]!.ts,
                screenshotRequestedAt: body.events[0]!.ts,
                level: 52,
              },
            ],
            hcTransitionedToFallen: false,
          }),
          { status: 200 },
        );
      }

      if (url.endsWith("/api/sync/screenshots/sign")) {
        return new Response(
          JSON.stringify({
            storagePath: "user/char/hash.webp",
            signedUrl: "https://storage.example.test/upload-target",
          }),
          { status: 200 },
        );
      }

      if (url === "https://storage.example.test/upload-target") {
        return new Response(null, { status: 200 });
      }

      if (url.endsWith("/api/sync/screenshots/commit")) {
        return new Response(
          JSON.stringify({ screenshot: { id: "44444444-4444-4444-8444-444444444444" } }),
          { status: 200 },
        );
      }

      return new Response("Not Found", { status: 404 });
    };

    const backupRoot = path.join(wowDir, ".hearth-and-trail-backups");
    const queue = new OfflineSyncQueue(backupRoot);
    const shotTracker = new UploadedScreenshotTracker(backupRoot);
    const client = new HearthTrailSyncClient({
      config: makeConfig(wowDir),
      queue,
      shotTracker,
      fetchImpl: mockFetch,
    });

    const result = await client.processLuaFile(luaPath);
    expect(result.eventsInserted).toBe(1);
    expect(result.screenshotsUploaded).toBe(1);
    expect(result.backup.created).toBe(true);
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "POST https://hearth-and-trail.vercel.app/api/sync/events",
      "POST https://hearth-and-trail.vercel.app/api/sync/screenshots/sign",
      "PUT https://storage.example.test/upload-target",
      "POST https://hearth-and-trail.vercel.app/api/sync/screenshots/commit",
    ]);
    expect(calls[0]!.auth).toBe("Bearer hat_sync_test_token_value");

    // Second run with same uploaded screenshot skips re-uploading the screenshot
    const second = await client.processLuaFile(luaPath);
    expect(second.screenshotsUploaded).toBe(0);
    expect(second.backup.skippedReason).toBe("unchanged");
  });

  it("queues batches offline when server returns 503 and sends emptyFile notice safely", async () => {
    const { wowDir, luaPath } = await makeWowDir();
    await writeFile(luaPath, makeSampleLua(1700000000), "utf8");

    const failingFetch: FetchLike = async () =>
      new Response(JSON.stringify({ error: "Transient outage" }), { status: 503 });

    const backupRoot = path.join(wowDir, ".hearth-and-trail-backups");
    const queue = new OfflineSyncQueue(backupRoot);
    const shotTracker = new UploadedScreenshotTracker(backupRoot);
    const client = new HearthTrailSyncClient({
      config: makeConfig(wowDir, { uploadScreenshots: false }),
      queue,
      shotTracker,
      fetchImpl: failingFetch,
    });

    const res = await client.processLuaFile(luaPath);
    expect(res.queuedCount).toBe(1);
    expect(queue.size()).toBe(1);

    // Cold-start wipe reports emptyFile: true without calling destructive deletes
    const postedPayloads: unknown[] = [];
    const emptyCheckClient = new HearthTrailSyncClient({
      config: makeConfig(wowDir, { uploadScreenshots: false }),
      queue,
      shotTracker,
      fetchImpl: async (_url, init) => {
        postedPayloads.push(JSON.parse(String(init?.body)));
        return new Response(
          JSON.stringify({
            status: "warning",
            preservedCloudData: true,
            syncRunId: "11111111-1111-4111-8111-111111111111",
            character: null,
            eventsInserted: 0,
            eventsSkipped: 0,
            snapshotsInserted: 0,
            snapshotsSkipped: 0,
            warnings: ["empty"],
            eventRefs: [],
            hcTransitionedToFallen: false,
          }),
          { status: 200 },
        );
      },
    });

    await writeFile(luaPath, "HearthAndTrailDB = {}", "utf8");
    const wipeRes = await emptyCheckClient.processLuaFile(luaPath);
    expect(wipeRes.backup.skippedReason).toBe("empty_file");
    expect(wipeRes.backup.retainedCount).toBe(1);
    expect(postedPayloads[0]).toMatchObject({
      source: "node_watcher",
      emptyFile: true,
    });
  });

  it("transcodes .tga WoW screenshots to WebP and uploads them cleanly", async () => {
    const { wowDir, luaPath, screenshotsDir } = await makeWowDir();
    const localDate = new Date(2026, 11, 14, 20, 0, 0);
    const ts = Math.floor(localDate.getTime() / 1000);
    await writeFile(luaPath, makeSampleLua(ts), "utf8");

    // 2x2 uncompressed 24-bit TGA screenshot
    const header = Buffer.alloc(18, 0);
    header[2] = 2;
    header.writeUInt16LE(2, 12);
    header.writeUInt16LE(2, 14);
    header[16] = 24;
    const tgaPayload = Buffer.from([
      0, 0, 255,
      255, 0, 0,
      0, 255, 0,
      255, 255, 255,
    ]);
    await writeFile(
      path.join(screenshotsDir, "WoWScrnShot_121426_200001.tga"),
      Buffer.concat([header, tgaPayload]),
    );

    const signedContentTypes: string[] = [];
    const mockFetch: FetchLike = async (url, init) => {
      if (url.endsWith("/api/sync/events")) {
        const body = JSON.parse(String(init?.body)) as {
          events: Array<{ eventHash: string; ts: number }>;
        };
        return new Response(
          JSON.stringify({
            status: "success",
            preservedCloudData: false,
            syncRunId: "11111111-1111-4111-8111-111111111111",
            character: {
              id: "22222222-2222-4222-8222-222222222222",
              firstName: "Lunicide",
              surname: "Moonweaver",
              currentLevel: 52,
              hcStatus: "alive",
            },
            eventsInserted: 1,
            eventsSkipped: 0,
            snapshotsInserted: 0,
            snapshotsSkipped: 0,
            warnings: [],
            eventRefs: [
              {
                eventId: "33333333-3333-4333-8333-333333333333",
                eventHash: body.events[0]!.eventHash,
                type: "LEVEL_UP",
                ts: body.events[0]!.ts,
                screenshotRequestedAt: body.events[0]!.ts,
                level: 52,
              },
            ],
            hcTransitionedToFallen: false,
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/api/sync/screenshots/sign")) {
        const body = JSON.parse(String(init?.body)) as { contentType: string };
        signedContentTypes.push(body.contentType);
        return new Response(
          JSON.stringify({
            storagePath: "user/char/tga-hash.webp",
            signedUrl: "https://storage.example.test/upload-tga",
          }),
          { status: 200 },
        );
      }
      if (url === "https://storage.example.test/upload-tga") {
        return new Response(null, { status: 200 });
      }
      if (url.endsWith("/api/sync/screenshots/commit")) {
        return new Response(
          JSON.stringify({ screenshot: { id: "55555555-5555-4555-8555-555555555555" } }),
          { status: 200 },
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const backupRoot = path.join(wowDir, ".hearth-and-trail-backups");
    const client = new HearthTrailSyncClient({
      config: makeConfig(wowDir),
      queue: new OfflineSyncQueue(backupRoot),
      shotTracker: new UploadedScreenshotTracker(backupRoot),
      fetchImpl: mockFetch,
    });

    const result = await client.processLuaFile(luaPath);
    expect(result.screenshotsUploaded).toBe(1);
    expect(signedContentTypes).toEqual(["image/webp"]);
  });

  it("queues empty-file cold-start warnings when offline and delivers them on recovery", async () => {
    const { wowDir, luaPath } = await makeWowDir();
    await writeFile(luaPath, "HearthAndTrailDB = {}", "utf8");

    const backupRoot = path.join(wowDir, ".hearth-and-trail-backups");
    const queue = new OfflineSyncQueue(backupRoot);
    const shotTracker = new UploadedScreenshotTracker(backupRoot);

    const offlineClient = new HearthTrailSyncClient({
      config: makeConfig(wowDir, { uploadScreenshots: false }),
      queue,
      shotTracker,
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: "Service Unavailable" }), { status: 503 }),
    });

    const offlineRes = await offlineClient.processLuaFile(luaPath);
    expect(offlineRes.queuedCount).toBe(1);
    expect(offlineRes.warnings.some((w) => w.includes("Could not deliver"))).toBe(true);
    expect(queue.size()).toBe(1);

    // Move queued item nextAttemptAt into the past to simulate retry backoff elapsed
    const loaded = await queue.load();
    loaded[0]!.nextAttemptAt = Date.now() - 1_000;

    const delivered: unknown[] = [];
    const recoveredClient = new HearthTrailSyncClient({
      config: makeConfig(wowDir, { uploadScreenshots: false }),
      queue,
      shotTracker,
      fetchImpl: async (_url, init) => {
        delivered.push(JSON.parse(String(init?.body)));
        return new Response(
          JSON.stringify({
            status: "warning",
            preservedCloudData: true,
            syncRunId: "66666666-6666-4666-8666-666666666666",
            character: null,
            eventsInserted: 0,
            eventsSkipped: 0,
            snapshotsInserted: 0,
            snapshotsSkipped: 0,
            warnings: ["empty"],
            eventRefs: [],
            hcTransitionedToFallen: false,
          }),
          { status: 200 },
        );
      },
    });

    const flushed = await recoveredClient.flushOfflineQueue();
    expect(flushed).toEqual({ succeeded: 1, remaining: 0 });
    expect(delivered[0]).toMatchObject({
      source: "node_watcher",
      emptyFile: true,
    });
  });

  it("uploads v0.4.0 Account Vault batches and queues/flushes them on 503 outage", async () => {
    const { wowDir, luaPath } = await makeWowDir();
    const v4Lua = `HearthAndTrailDB = {
  ["schemaVersion"] = 1,
  ["characters"] = {
    ["US:Lunicide-Moonweaver"] = {
      ["meta"] = {
        ["region"] = "us",
        ["firstName"] = "Lunicide",
        ["surname"] = "Moonweaver",
        ["slug"] = "lunicide-moonweaver",
        ["ruleset"] = "Normal",
        ["isHardcore"] = false,
        ["classFile"] = "PALADIN",
        ["raceFile"] = "Scourge",
        ["faction"] = "Horde",
      },
      ["events"] = {
        {
          ["seq"] = 1,
          ["type"] = "LOGIN",
          ["ts"] = 1797500000,
          ["level"] = 52,
          ["payload"] = {},
        },
      },
      ["snapshots"] = {},
      ["vault"] = {
        ["schemaVersion"] = 1,
        ["capturedAt"] = 1797500000,
        ["bagsTotalSlots"] = 64,
        ["bagsUsedSlots"] = 1,
        ["bankTotalSlots"] = 0,
        ["bankUsedSlots"] = 0,
        ["containers"] = {
          { ["scope"] = "bags", ["bagId"] = 0, ["name"] = "Backpack", ["totalSlots"] = 16, ["usedSlots"] = 1 },
        },
        ["items"] = {
          { ["container"] = "bags", ["bagId"] = 0, ["slotId"] = 1, ["itemId"] = 6948, ["count"] = 1, ["name"] = "Hearthstone" },
        },
        ["currencies"] = {},
        ["professions"] = {},
        ["reputations"] = {},
        ["lockouts"] = {},
      },
    },
  },
}`;
    await writeFile(luaPath, v4Lua, "utf8");

    const backupRoot = path.join(wowDir, ".hearth-and-trail-backups");
    const queue = new OfflineSyncQueue(backupRoot);
    const shotTracker = new UploadedScreenshotTracker(backupRoot);

    const outageClient = new HearthTrailSyncClient({
      config: makeConfig(wowDir, { uploadScreenshots: false }),
      queue,
      shotTracker,
      fetchImpl: async (url) => {
        if (url.endsWith("/api/sync/events")) {
          return new Response(
            JSON.stringify({
              status: "success",
              preservedCloudData: false,
              syncRunId: "77777777-7777-4777-8777-777777777777",
              character: {
                id: "22222222-2222-4222-8222-222222222222",
                firstName: "Lunicide",
                surname: "Moonweaver",
                currentLevel: 52,
                hcStatus: "alive",
              },
              eventsInserted: 1,
              eventsSkipped: 0,
              snapshotsInserted: 0,
              snapshotsSkipped: 0,
              warnings: [],
              eventRefs: [],
              hcTransitionedToFallen: false,
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ error: "Vault offline" }), { status: 503 });
      },
    });

    const res = await outageClient.processLuaFile(luaPath);
    expect(res.eventsInserted).toBe(1);
    expect(res.vaultBatchesSynced).toBe(0);
    expect(res.queuedCount).toBe(1);
    expect(queue.size()).toBe(1);

    const loaded = await queue.load();
    loaded[0]!.nextAttemptAt = Date.now() - 1_000;

    const deliveredUrls: string[] = [];
    const recoveredClient = new HearthTrailSyncClient({
      config: makeConfig(wowDir, { uploadScreenshots: false }),
      queue,
      shotTracker,
      fetchImpl: async (url) => {
        deliveredUrls.push(url);
        return new Response(JSON.stringify({ status: "success" }), { status: 200 });
      },
    });

    const flushed = await recoveredClient.flushOfflineQueue();
    expect(flushed).toEqual({ succeeded: 1, remaining: 0 });
    expect(deliveredUrls).toEqual(["https://hearth-and-trail.vercel.app/api/sync/vault"]);
  });
});
