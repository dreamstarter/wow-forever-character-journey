"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { getClassColor } from "@/lib/format/wow";
import type { CharacterCapacityGapReport } from "@/lib/vault/vault-analytics";

interface VaultCapacityGapsTabProps {
  reports: CharacterCapacityGapReport[];
}

export function VaultCapacityGapsTab({ reports }: VaultCapacityGapsTabProps) {
  return (
    <section className="mt-5 grid gap-4 md:grid-cols-2">
      {reports.map((report) => (
        <div
          key={report.characterId}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <Link
                href={report.chroniclePath}
                className="text-sm font-semibold hover:underline"
                style={{ color: getClassColor(report.classFile) }}
              >
                {report.characterName}
              </Link>
              <span className="ml-2 font-mono text-[11px] text-[var(--text-secondary)]">
                Lv {report.currentLevel}
              </span>
            </div>
            <span className="font-mono text-[11px] text-[var(--text-secondary)]">
              {report.equippedBagsCount}/4 bag slots filled
            </span>
          </div>

          <div className="mt-3 space-y-1">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Personal Bags</span>
              <span className="font-mono-tabular text-[var(--text-primary)]">
                {report.bagsUsedSlots}/{report.bagsTotalSlots} used ({report.bagsFreeSlots} free)
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <div
                className={`h-full rounded-full ${
                  report.bagsFillPercent >= 85 ? "bg-amber-400" : "bg-emerald-400"
                }`}
                style={{ width: `${report.bagsFillPercent}%` }}
              />
            </div>
          </div>

          <div className="mt-3 space-y-1">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Bank Storage</span>
              <span className="font-mono-tabular text-[var(--text-primary)]">
                {report.bankTotalSlots > 0
                  ? `${report.bankUsedSlots}/${report.bankTotalSlots} used (${report.bankFreeSlots} free)`
                  : "Not cached"}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <div
                className={`h-full rounded-full ${
                  report.bankFillPercent >= 85 ? "bg-amber-400" : "bg-sky-400"
                }`}
                style={{ width: `${report.bankFillPercent}%` }}
              />
            </div>
          </div>

          {report.containers.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {report.containers.map((c) => (
                <span
                  key={`${c.scope}:${c.bagId}`}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[10px]"
                >
                  <span className="text-[var(--text-secondary)] uppercase">
                    {c.scope === "bank" ? "Bank" : "Bag"}:
                  </span>{" "}
                  <span className="text-[var(--text-primary)]">{c.name}</span>{" "}
                  <span className="font-mono text-[var(--accent-gold)]">
                    {c.usedSlots}/{c.totalSlots}
                  </span>
                </span>
              ))}
            </div>
          )}

          {report.alerts.length > 0 ? (
            <ul className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)]/60 pt-3">
              {report.alerts.map((alert, idx) => (
                <li
                  key={idx}
                  className={`flex items-start gap-2 rounded-md px-2.5 py-1.5 text-[11px] ${
                    alert.severity === "warning"
                      ? "bg-amber-950/35 text-amber-200"
                      : "bg-sky-950/30 text-sky-200"
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>{alert.message}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 border-t border-[var(--border-subtle)]/60 pt-3 text-[11px] text-emerald-300">
              Bag &amp; bank capacity looks healthy.
            </p>
          )}
        </div>
      ))}
    </section>
  );
}
