import { describe, expect, it } from "vitest";
import { evaluateSyncDiagnostics } from "./diagnostics";

describe("evaluateSyncDiagnostics (7-state matrix)", () => {
  const nowMs = Date.parse("2026-12-15T18:00:00.000Z");

  it("1. flags empty/partial SavedVariables and never emits sync_success alongside it", () => {
    const res = evaluateSyncDiagnostics({
      nowMs,
      emptyFileDetected: true,
      retainedBackupsCount: 4,
      syncLogs: [
        {
          status: "warning",
          preservedCloudData: true,
          eventsInserted: 5,
          eventsSkipped: 0,
          snapshotsInserted: 1,
          snapshotsSkipped: 0,
          screenshotsUploaded: 0,
        },
      ],
    });

    expect(res.primary?.code).toBe("empty_or_partial_sv_preserved");
    expect(res.primary?.severity).toBe("warning");
    expect(res.primary?.detail).toContain("4 local rolling .bak");
    expect(res.items.some((i) => i.code === "sync_success")).toBe(false);
    expect(res.items.some((i) => i.code === "no_sv_changes")).toBe(false);
  });

  it("2. detects expired or revoked Personal Sync Tokens (401 or all revoked)", () => {
    const revokedRes = evaluateSyncDiagnostics({
      nowMs,
      tokenHealth: { activeCount: 0, revokedCount: 2, lastUsedAt: null },
    });
    expect(revokedRes.primary?.code).toBe("sync_token_revoked_or_expired");
    expect(revokedRes.primary?.severity).toBe("error");

    const http401Res = evaluateSyncDiagnostics({
      nowMs,
      watcherStatus: {
        schemaVersion: 1,
        state: "running",
        mode: "continuous",
        updatedAt: "2026-12-15T17:59:00.000Z",
        lastHttpStatus: 401,
      },
    });
    expect(http401Res.items.some((i) => i.code === "sync_token_revoked_or_expired")).toBe(true);
  });

  it("3. detects pending offline queue items", () => {
    const res = evaluateSyncDiagnostics({
      nowMs,
      offlineQueueCount: 2,
      offlineQueueOldestError: "HTTP 503",
    });
    expect(res.primary?.code).toBe("offline_queue_pending");
    expect(res.primary?.title).toContain("2 batch(es)");
    expect(res.primary?.detail).toContain("HTTP 503");
  });

  it("4. detects missing HearthAndTrail addon in _forever_/Interface/AddOns", () => {
    const res = evaluateSyncDiagnostics({
      nowMs,
      addonInstalled: false,
      luaFilesCount: 0,
    });
    expect(res.primary?.code).toBe("addon_not_found");
    expect(res.primary?.actionHref).toBe("/downloads/HearthAndTrail.zip");
  });

  it("5. detects stopped or stale Windows Sync Watcher", () => {
    const stoppedRes = evaluateSyncDiagnostics({
      nowMs,
      watcherStatus: {
        schemaVersion: 1,
        state: "stopped",
        mode: "continuous",
        updatedAt: "2026-12-15T17:58:00.000Z",
      },
    });
    expect(stoppedRes.primary?.code).toBe("watcher_stopped");

    const staleRes = evaluateSyncDiagnostics({
      nowMs,
      watcherStatus: {
        schemaVersion: 1,
        state: "running",
        mode: "continuous",
        updatedAt: "2026-12-15T17:40:00.000Z", // 20 mins old > 10m threshold
      },
    });
    expect(staleRes.primary?.code).toBe("watcher_stopped");
  });

  it("6. surfaces no_sv_changes instead of generic success when everything was skipped", () => {
    const res = evaluateSyncDiagnostics({
      nowMs,
      syncLogs: [
        {
          status: "success",
          eventsInserted: 0,
          eventsSkipped: 42,
          snapshotsInserted: 0,
          snapshotsSkipped: 6,
          screenshotsUploaded: 0,
        },
      ],
    });
    expect(res.primary?.code).toBe("no_sv_changes");
    expect(res.primary?.severity).toBe("info");
  });

  it("7. surfaces sync_success when new events/snapshots/shots were inserted cleanly", () => {
    const res = evaluateSyncDiagnostics({
      nowMs,
      syncLogs: [
        {
          status: "success",
          eventsInserted: 3,
          eventsSkipped: 10,
          snapshotsInserted: 1,
          snapshotsSkipped: 2,
          screenshotsUploaded: 1,
        },
      ],
    });
    expect(res.primary?.code).toBe("sync_success");
    expect(res.primary?.severity).toBe("success");
    expect(res.primary?.detail).toContain("5 new record(s)");
  });
});
