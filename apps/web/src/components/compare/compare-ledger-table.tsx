"use client";

import Link from "next/link";
import { TrendingUp } from "lucide-react";
import { RulesetBadge } from "@/components/ui/ruleset-badge";
import type { CompareCharacterSummary } from "@/lib/chronicle/compare";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  getChronicleSharePath,
  getClassColor,
} from "@/lib/format/wow";

interface CompareLedgerTableProps {
  summaries: CompareCharacterSummary[];
}

export function CompareLedgerTable({ summaries }: CompareLedgerTableProps) {
  const sortedSummaries = [...summaries].sort((a, b) => {
    if (b.character.currentLevel !== a.character.currentLevel) {
      return b.character.currentLevel - a.character.currentLevel;
    }
    if (b.character.totalPlayedSeconds !== a.character.totalPlayedSeconds) {
      return b.character.totalPlayedSeconds - a.character.totalPlayedSeconds;
    }
    return a.character.firstName.localeCompare(b.character.firstName);
  });

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <h3 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
        <TrendingUp className="h-4 w-4 text-[var(--accent-gold)]" />
        Head-to-Head Ledger
      </h3>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] text-[11px] tracking-wider text-[var(--text-secondary)] uppercase">
            <tr>
              <th className="py-2.5 pr-4">Character</th>
              <th className="py-2.5 pr-4">Ruleset</th>
              <th className="py-2.5 pr-4">Level</th>
              <th className="py-2.5 pr-4">/played</th>
              <th className="py-2.5 pr-4">Avg / Fastest / Slowest</th>
              <th className="py-2.5 pr-4">Gold (Now / Peak / hr)</th>
              <th className="py-2.5 pr-4">Deaths</th>
              <th className="py-2.5 pr-4">Top Zone</th>
              <th className="py-2.5 pr-4">Data Quality</th>
              <th className="py-2.5">Chronicle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]/70">
            {sortedSummaries.map((s) => {
              const c = s.character;
              const classColor = getClassColor(c.classFile);
              const path = getChronicleSharePath(c);

              return (
                <tr key={c.id} className="hover:bg-[var(--bg-elevated)]/40">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      <div>
                        <div className="font-semibold text-[var(--text-primary)]">
                          {c.firstName} {c.surname}
                        </div>
                        <div className="text-[11px]" style={{ color: classColor }}>
                          {formatClassName(c.classFile)} • {c.region.toUpperCase()}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <RulesetBadge
                      rulesetSlug={c.rulesetSlug}
                      isHardcore={c.isHardcore}
                      hcStatus={c.hcStatus}
                      showHardcoreStatus={c.isHardcore && c.hcStatus === "fallen"}
                    />
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular font-semibold text-[var(--text-primary)]">
                    Lv {c.currentLevel}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular text-[var(--text-primary)]">
                    {formatPlayed(c.totalPlayedSeconds)}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular text-[var(--text-secondary)]">
                    <div>
                      {s.avgHoursPerLevel !== null ? `${s.avgHoursPerLevel}h/lvl avg` : "—"}
                    </div>
                    {(s.fastestLevel || s.slowestLevel) && (
                      <div className="text-[10px]">
                        {s.fastestLevel && (
                          <span className="text-emerald-400">
                            Best L{s.fastestLevel.level}: {s.fastestLevel.hours}h
                          </span>
                        )}
                        {s.fastestLevel && s.slowestLevel && " · "}
                        {s.slowestLevel && (
                          <span className="text-amber-300">
                            Slow L{s.slowestLevel.level}: {s.slowestLevel.hours}h
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular">
                    <div className="text-[var(--accent-gold)]">
                      {formatCopperText(c.currentMoneyCopper)}
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)]">
                      Peak {formatCopperText(s.peakGoldCopper)}
                      {s.earnedGoldPerHour !== null
                        ? ` · ${s.earnedGoldPerHour.toFixed(1)}g/h`
                        : ""}
                    </div>
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular text-rose-300">
                    {s.deathCount}{" "}
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      ({s.deathsPer10Levels}/10 lvls)
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-[var(--text-secondary)]">
                    <div>{s.topZone ?? "—"}</div>
                    {s.topZoneTimeSource && (
                      <div className="font-mono text-[10px] text-[#64748b]">
                        via {s.topZoneTimeSource === "played" ? "/played" : s.topZoneTimeSource}
                      </div>
                    )}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] ${
                        s.hasSparsePlayed
                          ? "border-amber-700/50 bg-amber-950/35 text-amber-200"
                          : "border-emerald-700/50 bg-emerald-950/35 text-emerald-200"
                      }`}
                    >
                      {s.playedCoveragePct}% /played ({s.trackedLevelsCount} lvl)
                    </span>
                  </td>
                  <td className="py-3">
                    <Link
                      href={path}
                      className="font-medium text-[var(--accent-gold)] hover:underline"
                    >
                      Open →
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
