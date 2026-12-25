"use client";

import { formatDateTime } from "@/lib/format/wow";
import type { SyncRunOverview } from "./sync-center-client";

export function RecentSyncRunsTable({ syncRuns }: { syncRuns: SyncRunOverview[] }) {
  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
      <h2 className="text-base font-semibold text-[var(--text-primary)]">Recent Sync Runs</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
            <tr>
              <th className="py-2 pr-4">Time</th>
              <th className="py-2 pr-4">Source</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 pr-4">Events</th>
              <th className="py-2 pr-4">Snapshots</th>
              <th className="py-2">Shots</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]/60">
            {syncRuns.map((run) => (
              <tr key={run.id} className="text-[var(--text-secondary)]">
                <td className="py-2 pr-4" suppressHydrationWarning>
                  {formatDateTime(run.createdAt)}
                </td>
                <td className="py-2 pr-4">{run.source}</td>
                <td
                  className={`py-2 pr-4 uppercase ${
                    run.status === "warning"
                      ? "text-amber-300"
                      : run.status === "error"
                        ? "text-red-300"
                        : "text-emerald-300"
                  }`}
                >
                  {run.status}
                </td>
                <td className="py-2 pr-4">
                  +{run.eventsInserted} / {run.eventsSkipped} skip
                </td>
                <td className="py-2 pr-4">
                  +{run.snapshotsInserted} / {run.snapshotsSkipped} skip
                </td>
                <td className="py-2">{run.screenshotsUploaded}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
