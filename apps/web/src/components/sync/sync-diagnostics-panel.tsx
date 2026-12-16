"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArchiveRestore,
  Check,
  CheckCircle2,
  Copy,
  Info,
  ShieldAlert,
} from "lucide-react";
import type { DiscoveredBackupFile } from "@/lib/sync/browser/fsa-reader";
import type {
  SyncDiagnosticItem,
  SyncDiagnosticSeverity,
  SyncDiagnosticsEvaluation,
} from "@/lib/sync/diagnostics";

export interface SyncDiagnosticsPanelProps {
  evaluation: SyncDiagnosticsEvaluation;
  retainedBackups: DiscoveredBackupFile[];
  onLoadBackupIntoPreview: (backup: DiscoveredBackupFile) => void;
}

function severityClasses(severity: SyncDiagnosticSeverity): {
  container: string;
  badge: string;
  title: string;
} {
  if (severity === "error") {
    return {
      container: "border-red-500/50 bg-red-950/35 text-red-100",
      badge: "border-red-500/40 bg-red-900/60 text-red-200",
      title: "text-red-200",
    };
  }
  if (severity === "warning") {
    return {
      container: "border-amber-500/50 bg-amber-950/35 text-amber-100",
      badge: "border-amber-500/40 bg-amber-900/50 text-amber-200",
      title: "text-amber-200",
    };
  }
  if (severity === "info") {
    return {
      container: "border-sky-500/40 bg-sky-950/30 text-sky-100",
      badge: "border-sky-500/40 bg-sky-900/40 text-sky-200",
      title: "text-sky-200",
    };
  }
  return {
    container: "border-emerald-500/45 bg-emerald-950/30 text-emerald-100",
    badge: "border-emerald-500/40 bg-emerald-900/45 text-emerald-200",
    title: "text-emerald-200",
  };
}

function SeverityIcon({ severity }: { severity: SyncDiagnosticSeverity }) {
  if (severity === "error") return <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />;
  if (severity === "warning") return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />;
  if (severity === "info") return <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />;
  return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />;
}

function renderAction(item: SyncDiagnosticItem) {
  if (!item.actionLabel || !item.actionHref) {
    return null;
  }
  if (item.actionHref.startsWith("/downloads/")) {
    return (
      <a
        href={item.actionHref}
        download
        className="shrink-0 rounded-md border border-current/40 bg-black/25 px-3 py-1.5 text-xs font-medium transition hover:bg-black/40"
      >
        {item.actionLabel}
      </a>
    );
  }
  return (
    <Link
      href={item.actionHref}
      className="shrink-0 rounded-md border border-current/40 bg-black/25 px-3 py-1.5 text-xs font-medium transition hover:bg-black/40"
    >
      {item.actionLabel}
    </Link>
  );
}

const RESTORE_CLI_CMD = ".\\HearthAndTrail-SyncWatcher.exe --restore-latest";

export function SyncDiagnosticsPanel({
  evaluation,
  retainedBackups,
  onLoadBackupIntoPreview,
}: SyncDiagnosticsPanelProps) {
  const [copiedRestoreCmd, setCopiedRestoreCmd] = useState(false);

  async function copyRestoreCommand() {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(RESTORE_CLI_CMD);
      setCopiedRestoreCmd(true);
      setTimeout(() => setCopiedRestoreCmd(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  const { primary, items } = evaluation;
  const showRecoveryCard =
    primary?.code === "empty_or_partial_sv_preserved" || retainedBackups.length > 0;

  if (!primary && !showRecoveryCard) {
    return null;
  }

  const secondaryItems = items.slice(1);
  const newestBackup = retainedBackups[0] ?? null;

  return (
    <div className="space-y-3">
      {primary && (
        <div
          className={`rounded-xl border px-4 py-3.5 text-xs ${severityClasses(primary.severity).container}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <SeverityIcon severity={primary.severity} />
              <div>
                <p className={`text-sm font-semibold ${severityClasses(primary.severity).title}`}>
                  {primary.title}
                </p>
                <p className="mt-0.5 leading-relaxed opacity-90">{primary.detail}</p>
              </div>
            </div>
            {renderAction(primary)}
          </div>

          {secondaryItems.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-2.5">
              {secondaryItems.map((item) => (
                <span
                  key={item.code}
                  title={item.detail}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] ${severityClasses(item.severity).badge}`}
                >
                  {item.title}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {showRecoveryCard && (
        <div className="rounded-xl border border-[var(--border-brass)]/50 bg-[var(--bg-surface)] px-4 py-3.5 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ArchiveRestore className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
              <div>
                <p className="font-semibold text-[var(--text-primary)]">
                  Cold-Start Backup &amp; Recovery ({retainedBackups.length} local `.bak`{" "}
                  {retainedBackups.length === 1 ? "copy" : "copies"} found)
                </p>
                {newestBackup ? (
                  <p className="mt-0.5 text-[var(--text-secondary)]">
                    Newest copy:{" "}
                    <span className="font-mono text-[var(--text-primary)]">
                      {newestBackup.accountName}/{newestBackup.filename}
                    </span>{" "}
                    (<span suppressHydrationWarning>{new Date(newestBackup.lastModifiedMs).toLocaleString()}</span>).
                  </p>
                ) : (
                  <p className="mt-0.5 text-[var(--text-secondary)]">
                    No local `.bak` folder found in this browser scan — drop any `.bak` file into
                    the dropzone below or run the watcher recovery command.
                  </p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-secondary)]">
                  <span>Windows CLI restore:</span>
                  <code className="rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[var(--accent-gold)]">
                    {RESTORE_CLI_CMD}
                  </code>
                  <button
                    type="button"
                    onClick={copyRestoreCommand}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-sans text-[10px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
                    aria-label="Copy Windows CLI restore command"
                  >
                    {copiedRestoreCmd ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <span className="font-sans">(close WoW: Forever first so the client does not overwrite it on exit)</span>
                </div>
              </div>
            </div>

            {newestBackup && (
              <button
                type="button"
                onClick={() => onLoadBackupIntoPreview(newestBackup)}
                className="shrink-0 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
              >
                Load Latest .bak into Preview
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
