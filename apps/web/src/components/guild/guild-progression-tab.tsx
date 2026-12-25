"use client";

import Link from "next/link";
import { Clock, Lock, ShieldCheck, Skull, Sparkles, Swords, Timer } from "lucide-react";
import { formatDateTime, formatPlayed, getClassColor } from "@/lib/format/wow";
import type { GuildProgressionPayload } from "@/lib/guild/types";

interface GuildProgressionTabProps {
  progression?: GuildProgressionPayload;
  isOfficer: boolean;
  onUpgrade?: () => void;
}

export function GuildProgressionTab({
  progression,
  isOfficer,
  onUpgrade,
}: GuildProgressionTabProps) {
  if (!progression || (!progression.unlocked && progression.totalAttempts === 0 && progression.totalRuns === 0)) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-secondary)]">
        No boss pulls, wipes, or dungeon split timers recorded yet. Sync with Addon v0.11+ during raid night to populate progression curves.
      </div>
    );
  }

  if (!progression.unlocked) {
    return (
      <div className="rounded-2xl border border-[var(--border-brass)]/55 bg-gradient-to-br from-[#1b160d] via-[var(--bg-surface)] to-[#10141e] p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-brass)]/60 bg-[var(--bg-canvas)]">
          <Lock className="h-5 w-5 text-[var(--accent-gold)]" />
        </div>
        <h3 className="mt-4 font-display text-xl font-semibold text-[var(--text-primary)]">
          {progression.totalAttempts} Pulls • {progression.totalWipes} Wipes • {progression.totalRuns} Splits Synced
        </h3>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[var(--text-secondary)]">
          Upgrade to the Guild Museum Plan to unlock boss progression curves, pull-count breakdowns,
          fastest kill PBs, and week-over-week clear-time split tables.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          {isOfficer && onUpgrade ? (
            <button
              type="button"
              onClick={onUpgrade}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-gold)] px-5 py-2.5 text-xs font-bold text-[#0b0e14] transition hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Upgrade to Guild Museum
            </button>
          ) : (
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-gold)]"
            >
              View Guild Museum Plan
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-orange-400" />
            <h3 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
              Boss Progression Curves ({progression.bosses.length})
            </h3>
          </div>
          <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
            {progression.totalAttempts} total pulls • {progression.totalWipes} wipes
          </span>
        </div>

        {progression.bosses.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
            No encounter attempts logged yet.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {progression.bosses.map((boss) => {
              const killRate =
                boss.totalPulls > 0 ? Math.round((boss.killCount / boss.totalPulls) * 100) : 0;
              return (
                <article
                  key={boss.bossKey}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display text-base font-bold text-[var(--text-primary)]">
                        {boss.bossName}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {boss.instanceName ?? "Azeroth"}
                      </div>
                    </div>
                    <span className="rounded-full border border-orange-500/40 bg-orange-950/40 px-2.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-orange-200">
                      {killRate}% kill rate
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 font-mono-tabular text-[11px]">
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
                      <div className="text-[10px] text-[var(--text-secondary)]">Pulls / Wipes</div>
                      <div className="font-bold text-[var(--text-primary)]">
                        {boss.totalPulls} / <span className="text-red-300">{boss.wipeCount}</span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
                      <div className="text-[10px] text-[var(--text-secondary)]">Fastest Kill</div>
                      <div className="font-bold text-emerald-300">
                        {boss.fastestKillSeconds !== null
                          ? formatPlayed(boss.fastestKillSeconds)
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
                      <div className="text-[10px] text-[var(--text-secondary)]">Prog Wipes</div>
                      <div className="font-bold text-[var(--accent-gold)]">
                        {boss.pullsBeforeFirstKill !== null ? boss.pullsBeforeFirstKill : "—"}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {boss.attempts.slice(-14).map((att) => (
                      <span
                        key={att.attemptKey}
                        title={`${att.success ? "Kill" : "Wipe"}${att.durationSeconds ? ` (${formatPlayed(att.durationSeconds)})` : ""} • ${formatDateTime(att.occurredAt)}`}
                        className={`inline-block h-2.5 w-4 rounded-sm ${
                          att.success ? "bg-emerald-400" : "bg-red-500/80"
                        }`}
                      />
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="mb-4 flex items-center gap-2">
          <Timer className="h-4 w-4 text-sky-400" />
          <h3 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
            Dungeon &amp; Raid Clear-Time Splits ({progression.recentRuns.length})
          </h3>
        </div>

        {progression.recentRuns.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
            No completed dungeon/raid split runs logged yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] uppercase">
                  <th className="py-2 pr-3">Instance</th>
                  <th className="py-2 pr-3">Uploaded By</th>
                  <th className="py-2 pr-3">Clear Time</th>
                  <th className="py-2 pr-3">Bosses</th>
                  <th className="py-2 pr-3">Deaths</th>
                  <th className="py-2">Splits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/60">
                {progression.recentRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="py-2.5 pr-3 font-medium text-[var(--text-primary)]">
                      {run.instanceName}
                      {run.deathless && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-950/40 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                          <ShieldCheck className="h-2.5 w-2.5" />
                          Deathless
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Link
                        href={run.characterSharePath}
                        style={{ color: getClassColor(run.characterClass) }}
                        className="font-medium hover:underline"
                      >
                        {run.characterName}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tabular text-sky-300">
                      <Clock className="mr-1 inline h-3 w-3" />
                      {formatPlayed(run.durationSeconds)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tabular">{run.bossCount}</td>
                    <td className="py-2.5 pr-3 font-mono-tabular">
                      {run.deathCount > 0 ? (
                        <span className="text-red-300">
                          <Skull className="mr-1 inline h-3 w-3" />
                          {run.deathCount}
                        </span>
                      ) : (
                        <span className="text-emerald-300">0</span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {run.splits.slice(0, 4).map((sp, idx) => (
                          <span
                            key={`${run.id}-sp-${idx}`}
                            className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono-tabular text-[10px] text-[var(--text-secondary)]"
                          >
                            {sp.bossName}: {formatPlayed(sp.splitSeconds)}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
