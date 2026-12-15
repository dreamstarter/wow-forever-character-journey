import type { LocalWatcherStatus } from "./browser/fsa-reader";

export type SyncDiagnosticCode =
  | "empty_or_partial_sv_preserved"
  | "sync_token_revoked_or_expired"
  | "offline_queue_pending"
  | "addon_not_found"
  | "watcher_stopped"
  | "no_sv_changes"
  | "sync_success";

export type SyncDiagnosticSeverity = "error" | "warning" | "info" | "success";

export interface SyncDiagnosticItem {
  code: SyncDiagnosticCode;
  severity: SyncDiagnosticSeverity;
  title: string;
  detail: string;
  actionLabel?: string;
  actionHref?: string;
}

export interface SyncTokenHealthSummary {
  activeCount: number;
  revokedCount: number;
  lastUsedAt: string | null;
}

export interface SyncLogDiagnosticInput {
  status: string;
  preservedCloudData?: boolean;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  snapshotsSkipped: number;
  screenshotsUploaded: number;
}

export interface SyncRunDiagnosticInput {
  source: string;
  status: string;
  eventsInserted: number;
  eventsSkipped: number;
  snapshotsInserted: number;
  snapshotsSkipped: number;
  screenshotsUploaded: number;
  createdAt: string;
}

export interface EvaluateSyncDiagnosticsInput {
  nowMs?: number;
  addonInstalled?: boolean | null;
  addonVersion?: string | null;
  luaFilesCount?: number;
  emptyFileDetected?: boolean;
  partialHistoryDetected?: boolean;
  retainedBackupsCount?: number;
  offlineQueueCount?: number;
  offlineQueueOldestError?: string | null;
  watcherStatus?: LocalWatcherStatus | null;
  tokenHealth?: SyncTokenHealthSummary | null;
  syncLogs?: SyncLogDiagnosticInput[];
  recentSyncRuns?: SyncRunDiagnosticInput[];
}

export interface SyncDiagnosticsEvaluation {
  primary: SyncDiagnosticItem | null;
  items: SyncDiagnosticItem[];
}

const WATCHER_HEARTBEAT_STALE_MS = 10 * 60 * 1000;
const CLOUD_WATCHER_STALE_MS = 24 * 60 * 60 * 1000;

/**
 * Evaluates the 7 core Sync Center diagnostic states from local folder telemetry,
 * token health, batch logs, and cloud `sync_runs`.
 * Guarantees that empty or partial SavedVariables never report `sync_success`.
 */
export function evaluateSyncDiagnostics(
  input: EvaluateSyncDiagnosticsInput,
): SyncDiagnosticsEvaluation {
  const nowMs = input.nowMs ?? Date.now();
  const items: SyncDiagnosticItem[] = [];
  const logs = input.syncLogs ?? [];
  const runs = input.recentSyncRuns ?? [];
  const latestRun = runs[0] ?? null;

  const hasEmptyOrPartial = Boolean(
    input.emptyFileDetected ||
      input.partialHistoryDetected ||
      logs.some((log) => log.status === "warning" || log.preservedCloudData) ||
      latestRun?.status === "warning" ||
      input.watcherStatus?.lastOutcome === "warning",
  );

  // 1. Empty or partial SavedVariables (highest safety priority — never masked by success)
  if (hasEmptyOrPartial) {
    const retainedCount =
      input.retainedBackupsCount ?? input.watcherStatus?.retainedBackupsCount ?? 0;
    const backupText =
      retainedCount > 0
        ? `${retainedCount} local rolling .bak backup(s) are available for recovery below.`
        : "Use your cloud chronicle or drop a .bak backup to recover local history.";

    items.push({
      code: "empty_or_partial_sv_preserved",
      severity: "warning",
      title: input.partialHistoryDetected
        ? "Partial SavedVariables Detected — Cloud History Preserved"
        : "Empty or Cold-Start SavedVariables — Cloud History Preserved",
      detail: `Your cloud characters, events, and snapshots remain 100% intact (0 rows deleted). ${backupText}`,
      actionLabel: retainedCount > 0 ? "Review .bak Recovery" : "Check Settings",
      actionHref: retainedCount > 0 ? undefined : "/settings",
    });
  }

  // 2. Sync token expired or revoked
  const watcherUnauthorized = input.watcherStatus?.lastHttpStatus === 401;
  const allTokensRevoked = Boolean(
    input.tokenHealth &&
      input.tokenHealth.revokedCount > 0 &&
      input.tokenHealth.activeCount === 0,
  );
  if (watcherUnauthorized || allTokensRevoked) {
    items.push({
      code: "sync_token_revoked_or_expired",
      severity: "error",
      title: "Personal Sync Token Expired or Revoked",
      detail: watcherUnauthorized
        ? "The Windows Sync Watcher received HTTP 401 Unauthorized on its last upload. Create a new hat_sync_ token in Settings and re-run --setup."
        : "All Personal Sync Tokens on your account are revoked. Generate a fresh token before running the Windows Sync Watcher.",
      actionLabel: "Manage Sync Tokens",
      actionHref: "/settings",
    });
  }

  // 3. Offline queue pending
  const effectiveQueueCount = Math.max(
    input.offlineQueueCount ?? 0,
    input.watcherStatus?.pendingQueueCount ?? 0,
  );
  if (
    effectiveQueueCount > 0 ||
    input.watcherStatus?.lastOutcome === "offline_queued"
  ) {
    const countLabel =
      effectiveQueueCount > 0 ? `${effectiveQueueCount} batch(es)` : "pending batch(es)";
    const errSuffix = input.offlineQueueOldestError
      ? ` Last error: ${input.offlineQueueOldestError}.`
      : "";
    items.push({
      code: "offline_queue_pending",
      severity: "warning",
      title: `Offline Queue Pending (${countLabel})`,
      detail: `The Windows Sync Watcher saved failed uploads locally for automatic retry.${errSuffix}`,
    });
  }

  // 4. Addon not found
  if (input.addonInstalled === false) {
    items.push({
      code: "addon_not_found",
      severity: "error",
      title: "HearthAndTrail Addon Not Found",
      detail:
        "Interface/AddOns/HearthAndTrail/HearthAndTrail.toc was not found in the selected _forever_ folder. Install the addon zip into Interface/AddOns and /reload in game.",
      actionLabel: "Download Addon (.zip)",
      actionHref: "/downloads/HearthAndTrail.zip",
    });
  }

  // 5. Watcher stopped
  const localWatcherUpdatedMs = input.watcherStatus?.updatedAt
    ? Date.parse(input.watcherStatus.updatedAt)
    : Number.NaN;
  const localWatcherStale =
    input.watcherStatus?.state === "running" &&
    input.watcherStatus.mode === "continuous" &&
    Number.isFinite(localWatcherUpdatedMs) &&
    nowMs - localWatcherUpdatedMs > WATCHER_HEARTBEAT_STALE_MS;

  const latestWatcherRun = runs.find((run) => run.source === "node_watcher") ?? null;
  const cloudWatcherStale =
    !input.watcherStatus &&
    Boolean(input.tokenHealth && input.tokenHealth.activeCount > 0) &&
    Boolean(latestWatcherRun) &&
    Number.isFinite(Date.parse(latestWatcherRun!.createdAt)) &&
    nowMs - Date.parse(latestWatcherRun!.createdAt) > CLOUD_WATCHER_STALE_MS;

  if (
    input.watcherStatus?.state === "stopped" ||
    input.watcherStatus?.state === "error" ||
    localWatcherStale ||
    cloudWatcherStale
  ) {
    items.push({
      code: "watcher_stopped",
      severity: "warning",
      title: "Windows Sync Watcher Stopped",
      detail:
        input.watcherStatus?.lastError ??
        "Background auto-sync is currently inactive. Launch HearthAndTrail-SyncWatcher.exe or continue syncing via Browser Sync below.",
    });
  }

  // 6 & 7. Up-to-date (no changes) vs Successful sync (only when NO empty/partial warning occurred)
  if (!hasEmptyOrPartial) {
    if (logs.length > 0) {
      const totalInserted = logs.reduce(
        (sum, log) =>
          sum + log.eventsInserted + log.snapshotsInserted + log.screenshotsUploaded,
        0,
      );
      const totalSkipped = logs.reduce(
        (sum, log) => sum + log.eventsSkipped + log.snapshotsSkipped,
        0,
      );

      if (totalInserted > 0) {
        items.push({
          code: "sync_success",
          severity: "success",
          title: "Chronicle Synced Successfully",
          detail: `Inserted ${totalInserted} new record(s) across ${logs.length} character batch(es).`,
        });
      } else if (totalSkipped > 0) {
        items.push({
          code: "no_sv_changes",
          severity: "info",
          title: "Up to Date — No SavedVariables Changes",
          detail: `All ${totalSkipped} scanned event(s) and snapshot(s) are already synced cleanly to your Chronicle.`,
        });
      }
    } else if (
      input.watcherStatus?.lastOutcome === "no_changes" ||
      (latestRun &&
        latestRun.status === "success" &&
        latestRun.eventsInserted === 0 &&
        latestRun.snapshotsInserted === 0 &&
        latestRun.screenshotsUploaded === 0 &&
        latestRun.eventsSkipped + latestRun.snapshotsSkipped > 0)
    ) {
      items.push({
        code: "no_sv_changes",
        severity: "info",
        title: "Up to Date — No SavedVariables Changes",
        detail: "The latest sync run verified all local entries are already in your cloud Chronicle.",
      });
    } else if (
      input.watcherStatus?.lastOutcome === "success" ||
      (latestRun &&
        latestRun.status === "success" &&
        latestRun.eventsInserted +
          latestRun.snapshotsInserted +
          latestRun.screenshotsUploaded >
          0)
    ) {
      items.push({
        code: "sync_success",
        severity: "success",
        title: "Chronicle Synced Successfully",
        detail: "Your latest events, snapshots, and screenshots are live in your Chronicle.",
      });
    }
  }

  return {
    primary: items[0] ?? null,
    items,
  };
}
