"use client";

import Link from "next/link";
import { Crown, Lock, Swords, Trophy } from "lucide-react";
import { formatClassName, getClassColor } from "@/lib/format/wow";
import type { GuildDuelistsPayload } from "@/lib/guild/types";

interface GuildDuelistsTabProps {
  duelists?: GuildDuelistsPayload;
  isOfficer: boolean;
  onUpgrade?: () => void;
}

export function GuildDuelistsTab({
  duelists,
  isOfficer,
  onUpgrade,
}: GuildDuelistsTabProps) {
  if (!duelists) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-secondary)]">
        No duel records synced yet.
      </div>
    );
  }

  if (!duelists.unlocked) {
    return (
      <div className="rounded-2xl border border-[var(--border-brass)]/50 bg-[var(--bg-surface)] p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-brass)]/50 bg-[var(--bg-canvas)] text-[var(--accent-gold)]">
          <Lock className="h-5 w-5" />
        </div>
        <h3 className="mt-4 font-display text-lg font-bold text-[var(--text-primary)]">
          Guild Duelist Leaderboard
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-[var(--text-secondary)]">
          {duelists.totalDuels} duel{duelists.totalDuels === 1 ? "" : "s"} logged across{" "}
          {duelists.totalDuelists} guild duelist{duelists.totalDuelists === 1 ? "" : "s"}. Upgrade
          to Guild Museum to unlock full win-rate rankings and streaks.
        </p>
        {isOfficer && onUpgrade && (
          <button
            type="button"
            onClick={onUpgrade}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--accent-gold)] px-4 py-2 text-xs font-bold text-[#0b0e14] transition hover:brightness-110"
          >
            <Crown className="h-3.5 w-3.5" />
            Upgrade to Guild Museum
          </button>
        )}
      </div>
    );
  }

  if (duelists.leaderboard.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-secondary)]">
        No 1v1 duels recorded yet by opted-in guild members.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div className="inline-flex items-center gap-2 font-display text-sm font-bold text-[var(--accent-gold)]">
          <Trophy className="h-4 w-4" />
          Guild 1v1 Duelist Standings
        </div>
        <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
          {duelists.totalDuels} total duels • {duelists.totalDuelists} contenders
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[11px] text-[var(--text-secondary)] uppercase">
            <tr>
              <th className="px-4 py-2.5">Rank</th>
              <th className="px-4 py-2.5">Duelist</th>
              <th className="px-4 py-2.5 text-right">W – L</th>
              <th className="px-4 py-2.5 text-right">Win Rate</th>
              <th className="px-4 py-2.5 text-right">Best Streak</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {duelists.leaderboard.map((entry, idx) => (
              <tr key={entry.characterId} className="hover:bg-[var(--bg-canvas)]/50">
                <td className="px-4 py-3 font-mono-tabular text-[var(--accent-gold)]">
                  #{idx + 1}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={entry.sharePath}
                    className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent-gold)] hover:underline"
                  >
                    {entry.name}
                  </Link>
                  <div
                    className="text-[11px]"
                    style={{ color: getClassColor(entry.classFile) }}
                  >
                    {formatClassName(entry.classFile)}
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-mono-tabular text-[var(--text-primary)]">
                  <span className="text-emerald-300">{entry.wins}W</span> –{" "}
                  <span className="text-rose-300">{entry.losses}L</span>
                </td>
                <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-[var(--text-primary)]">
                  {entry.winRatePct}%
                </td>
                <td className="px-4 py-3 text-right font-mono-tabular text-amber-200">
                  <Swords className="mr-1 inline h-3 w-3 text-amber-400" />
                  {entry.bestWinStreak}W
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
