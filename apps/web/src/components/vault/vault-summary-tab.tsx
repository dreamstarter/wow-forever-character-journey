"use client";

import Link from "next/link";
import { Clock } from "lucide-react";
import { RulesetBadge } from "@/components/ui/ruleset-badge";
import {
  formatClassName,
  formatCopperText,
  formatDateTime,
  formatPlayed,
  getClassColor,
} from "@/lib/format/wow";
import type { VaultCharacterSummaryDto } from "@/lib/vault/types";

export type VaultSummarySort = "level" | "gold" | "bags" | "played";

interface VaultSummaryTabProps {
  characters: VaultCharacterSummaryDto[];
  sort: VaultSummarySort;
  onSortChange: (sort: VaultSummarySort) => void;
}

function formatRelativeReset(iso: string): string {
  const diffMs = Date.parse(iso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return "Resetting";
  const totalHours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h`;
  const mins = Math.floor((diffMs % 3_600_000) / 60_000);
  return `${hours}h ${mins}m`;
}

export function VaultSummaryTab({ characters, sort, onSortChange }: VaultSummaryTabProps) {
  return (
    <section className="mt-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
          Multi-Alt Overview
        </h2>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[var(--text-secondary)]">Sort by:</span>
          <select
            aria-label="Sort characters"
            value={sort}
            onChange={(e) => onSortChange(e.target.value as VaultSummarySort)}
            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
          >
            <option value="level">Level (High → Low)</option>
            <option value="gold">Gold (High → Low)</option>
            <option value="bags">Free Bag Slots</option>
            <option value="played">/played Time</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 font-mono text-[10px] tracking-wider text-[var(--text-secondary)] uppercase">
              <th className="px-4 py-3">Character</th>
              <th className="px-4 py-3">Gold</th>
              <th className="px-4 py-3">Bags (Free / Total)</th>
              <th className="px-4 py-3">Bank (Free / Total)</th>
              <th className="px-4 py-3">Professions</th>
              <th className="px-4 py-3">Active Lockouts</th>
              <th className="px-4 py-3">Last Vault Sync</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]/60">
            {characters.map((char) => (
              <tr
                key={char.characterId}
                className="transition hover:bg-[var(--bg-elevated)]/40"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <Link
                          href={char.chroniclePath}
                          className="font-semibold hover:underline"
                          style={{ color: getClassColor(char.classFile) }}
                        >
                          {char.firstName} {char.surname}
                        </Link>
                        <RulesetBadge
                          rulesetSlug={char.rulesetSlug}
                          isHardcore={char.isHardcore}
                          className="px-1.5 text-[9px]"
                        />
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        Lv {char.currentLevel} {formatClassName(char.classFile)} •{" "}
                        {formatPlayed(char.totalPlayedSeconds)}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono-tabular text-[var(--accent-gold)]">
                  {formatCopperText(char.currentMoneyCopper)}
                </td>
                <td className="px-4 py-3 font-mono-tabular">
                  {char.hasVaultData ? (
                    <span>
                      <strong className="text-emerald-300">{char.bagsFreeSlots}</strong>{" "}
                      <span className="text-[var(--text-secondary)]">
                        / {char.bagsTotalSlots} ({char.bagsUsedSlots} used)
                      </span>
                    </span>
                  ) : (
                    <span className="text-[var(--text-secondary)]">Awaiting v0.4.0</span>
                  )}
                </td>
                <td className="px-4 py-3 font-mono-tabular">
                  {char.bankTotalSlots > 0 ? (
                    <span>
                      <strong className="text-sky-300">{char.bankFreeSlots}</strong>{" "}
                      <span className="text-[var(--text-secondary)]">
                        / {char.bankTotalSlots}
                      </span>
                    </span>
                  ) : (
                    <span className="text-[var(--text-secondary)]">Visit bank</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {char.professions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {char.professions.slice(0, 4).map((p) => (
                        <span
                          key={p.professionName}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] text-[var(--text-primary)]"
                        >
                          {p.professionName}{" "}
                          <span className="font-mono text-[var(--accent-gold)]">
                            {p.skillPoints}/{p.maxSkillPoints}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[var(--text-secondary)]">—</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {char.lockouts.length > 0 ? (
                    <div className="space-y-1">
                      {char.lockouts.map((lock) => (
                        <div
                          key={lock.id}
                          className="flex items-center gap-1.5 text-[11px]"
                        >
                          <Clock className="h-3 w-3 text-amber-300" />
                          <span className="text-[var(--text-primary)]">
                            {lock.instanceName}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                            {lock.encounterProgress ?? 0}/{lock.totalEncounters ?? "?"} •{" "}
                            {formatRelativeReset(lock.resetAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[var(--text-secondary)]">None active</span>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-secondary)]">
                  {char.lastVaultSyncAt ? (
                    <span suppressHydrationWarning>{formatDateTime(char.lastVaultSyncAt)}</span>
                  ) : (
                    "Never"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
