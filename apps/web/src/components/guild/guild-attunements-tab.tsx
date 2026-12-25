"use client";

import Link from "next/link";
import { Check, Lock, Minus, Shield, Sparkles } from "lucide-react";
import { getClassColor } from "@/lib/format/wow";
import type { GuildAttunementsPayload } from "@/lib/guild/types";

interface GuildAttunementsTabProps {
  attunements?: GuildAttunementsPayload;
  isOfficer: boolean;
  onUpgrade?: () => void;
}

export function GuildAttunementsTab({
  attunements,
  isOfficer,
  onUpgrade,
}: GuildAttunementsTabProps) {
  if (!attunements) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-secondary)]">
        No attunement data synced yet.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Raid readiness percentage strip (visible in both tiers as summary) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {attunements.raids.map((raid) => (
          <div
            key={raid.key}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-semibold text-[var(--text-primary)]">
                {raid.shortLabel}
              </span>
              <span className="font-mono-tabular font-bold text-[var(--accent-gold)]">
                {raid.readyPct}%
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
              {raid.completedCount}/{raid.totalMembers} ready • {raid.label}
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400"
                style={{ width: `${raid.readyPct}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {!attunements.unlocked ? (
        <div className="rounded-2xl border border-[var(--border-brass)]/55 bg-gradient-to-br from-[#1b160d] via-[var(--bg-surface)] to-[#10141e] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-brass)]/60 bg-[var(--bg-canvas)]">
            <Lock className="h-5 w-5 text-[var(--accent-gold)]" />
          </div>
          <h3 className="mt-4 font-display text-xl font-semibold text-[var(--text-primary)]">
            {attunements.totalAttunedChecks} Raid Attunements Verified
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[var(--text-secondary)]">
            Upgrade to the Guild Museum Plan to view the full member-by-member attunement readiness
            grid across Molten Core, Onyxia, Blackwing Lair, Ahn&apos;Qiraj, and Naxxramas.
          </p>
          <div className="mt-5 flex justify-center">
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
      ) : (
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
              Roster Attunement Matrix ({attunements.members.length})
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] uppercase">
                  <th className="py-2 pr-4">Guildmate</th>
                  <th className="py-2 pr-3">Lv</th>
                  {attunements.raids.map((raid) => (
                    <th key={raid.key} className="px-2 py-2 text-center">
                      {raid.shortLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/60">
                {attunements.members.map((member) => (
                  <tr key={member.characterId}>
                    <td className="py-2.5 pr-4">
                      <Link
                        href={member.sharePath}
                        style={{ color: getClassColor(member.classFile) }}
                        className="font-medium hover:underline"
                      >
                        {member.name}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tabular text-[var(--text-secondary)]">
                      {member.level}
                    </td>
                    {attunements.raids.map((raid) => {
                      const entry = member.statuses[raid.key];
                      const done = entry?.completed === true;
                      return (
                        <td key={raid.key} className="px-2 py-2.5 text-center">
                          {done ? (
                            <span
                              title={entry?.source ? `Attuned (${entry.source})` : "Attuned"}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-emerald-500/50 bg-emerald-950/60 text-emerald-300"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <span
                              title="Not synced or incomplete"
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]/60"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
