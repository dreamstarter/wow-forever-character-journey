"use client";

import Link from "next/link";
import type { PreparedScanPreview } from "@/lib/sync/browser/preview-builder";
import type { SyncBatchResultLog } from "@/lib/sync/browser/upload-pipeline";

export interface ScanPreviewCardProps {
  preview: PreparedScanPreview;
  isAuthenticated: boolean;
  syncing: boolean;
  syncLogs: SyncBatchResultLog[];
  vaultSyncedCount: number;
  hasAnyWarningLog: boolean;
  totalSyncLogInserted: number;
  onSync: () => void;
}

export function ScanPreviewCard({
  preview,
  isAuthenticated,
  syncing,
  syncLogs,
  vaultSyncedCount,
  hasAnyWarningLog,
  totalSyncLogInserted,
  onSync,
}: ScanPreviewCardProps) {
  return (
    <div className="mt-6 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Local Parse Preview ({preview.rootLabel})
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            {preview.characters.length} character(s) detected • {preview.screenshots.length}{" "}
            screenshot file(s) scanned
          </p>
        </div>

        {isAuthenticated ? (
          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-50"
          >
            {syncing ? "Syncing to Chronicle..." : "Sync to Chronicle"}
          </button>
        ) : (
          <Link
            href="/login?next=/sync"
            className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)]"
          >
            Sign In to Sync
          </Link>
        )}
      </div>

      {preview.emptyFileDetected && (
        <div className="rounded-lg border border-amber-500/50 bg-amber-950/40 px-4 py-3 text-xs text-amber-100">
          <strong className="font-semibold text-amber-300">Empty-File Guard:</strong> Local file
          contains 0 events — cloud history will be preserved safely (0 records deleted).
        </div>
      )}

      {preview.parseWarnings.length > 0 && (
        <ul className="space-y-1 text-xs text-amber-200/90">
          {preview.parseWarnings.map((warning, idx) => (
            <li key={`${idx}-${warning}`}>• {warning}</li>
          ))}
        </ul>
      )}

      {preview.characters.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {preview.characters.map((c) => (
            <div
              key={c.characterKey}
              className={`rounded-lg border p-3.5 ${
                c.isHardcore
                  ? "border-red-500/40 bg-red-950/15"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[var(--text-primary)]">
                  {c.firstName} {c.surname}
                </span>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[10px] uppercase ${
                    c.isHardcore ? "bg-red-900/70 text-red-200" : "bg-slate-800 text-sky-200"
                  }`}
                >
                  {c.ruleset}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-3 font-mono text-xs text-[var(--text-secondary)]">
                <span>Lv {c.highestLevel}</span>
                <span>{c.eventsCount} events</span>
                <span>{c.snapshotsCount} snapshots</span>
                <span>{c.matchedScreenshotsCount} matched shots</span>
                {c.hasVaultData && (
                  <span className="rounded bg-amber-950/60 px-1.5 py-0.5 text-[10px] text-amber-200">
                    Vault ready
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {syncLogs.length > 0 && (
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-mono text-xs text-[var(--accent-gold)] uppercase">Sync Results</h4>
            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-[10px] uppercase ${
                hasAnyWarningLog
                  ? "border-amber-500/50 bg-amber-950/50 text-amber-200"
                  : totalSyncLogInserted === 0
                    ? "border-sky-500/40 bg-sky-950/40 text-sky-200"
                    : "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
              }`}
            >
              {hasAnyWarningLog
                ? "Warning — Cloud History Preserved"
                : totalSyncLogInserted === 0
                  ? "Up to Date — No Changes"
                  : "Sync Complete"}
            </span>
          </div>
          {syncLogs.map((log, i) => {
            const isWarning = log.status === "warning" || log.preservedCloudData;
            const isNoChanges =
              !isWarning &&
              log.eventsInserted === 0 &&
              log.snapshotsInserted === 0 &&
              log.screenshotsUploaded === 0;
            return (
              <div
                key={`${log.characterKey}-${i}`}
                className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                  isWarning
                    ? "border-amber-500/45 bg-amber-950/25"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--text-primary)]">
                      {log.characterKey}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                        isWarning
                          ? "bg-amber-900/60 text-amber-200"
                          : isNoChanges
                            ? "bg-slate-800 text-sky-200"
                            : "bg-emerald-900/50 text-emerald-200"
                      }`}
                    >
                      {isWarning ? "Cloud Preserved" : isNoChanges ? "No Changes" : "Synced"}
                    </span>
                  </div>
                  <span className="font-mono text-[var(--text-secondary)]">
                    +{log.eventsInserted} events ({log.eventsSkipped} skipped) • +
                    {log.snapshotsInserted} snapshots • {log.screenshotsUploaded} shots uploaded
                  </span>
                </div>
                {log.hcTransitionedToFallen && (
                  <p className="mt-1 text-red-300">
                    Hardcore character transitioned to Fallen status and added to Hall of the
                    Fallen.
                  </p>
                )}
                {log.warnings.map((w, j) => (
                  <p key={j} className="mt-1 text-amber-200">
                    {w}
                  </p>
                ))}
              </div>
            );
          })}
          {vaultSyncedCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-brass)]/50 bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs">
              <span className="text-[var(--text-primary)]">
                Updated private <strong className="text-[var(--accent-gold)]">Account Vault</strong>{" "}
                telemetry for {vaultSyncedCount} character(s).
              </span>
              <Link
                href="/vault"
                className="font-semibold text-[var(--accent-gold)] underline underline-offset-4 hover:text-amber-200"
              >
                Open Account Vault →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
