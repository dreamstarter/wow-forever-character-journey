"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  FileText,
  HeartPulse,
  ShieldAlert,
  Skull,
  Swords,
} from "lucide-react";
import type { EncounterSummary } from "@hearth-and-trail/shared/combat-log";
import { DARK_CHART_TOOLTIP_STYLE } from "@/components/ui/chart-theme";

interface EncounterDetailPanelProps {
  encounter: EncounterSummary;
  formatNumber: (n: number) => string;
  formatDurationSec: (seconds: number) => string;
  outcomeBadgeClass: (outcome: EncounterSummary["outcome"]) => string;
}

export function EncounterDetailPanel({
  encounter: selectedEncounter,
  formatNumber,
  formatDurationSec,
  outcomeBadgeClass,
}: EncounterDetailPanelProps) {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                {selectedEncounter.title}
              </h3>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold uppercase ${outcomeBadgeClass(
                  selectedEncounter.outcome,
                )}`}
              >
                {selectedEncounter.outcome}
              </span>
            </div>
            <p className="mt-1 font-mono-tabular text-xs text-[var(--text-secondary)]">
              {selectedEncounter.startedAt} → {selectedEncounter.endedAt} (
              {formatDurationSec(selectedEncounter.durationSeconds)})
            </p>
          </div>

          <div className="flex flex-wrap gap-4 font-mono-tabular text-xs">
            <div>
              <div className="text-[10px] text-[var(--text-secondary)] uppercase">
                Total Damage
              </div>
              <div className="text-sm font-bold text-amber-300">
                {formatNumber(selectedEncounter.totalDamage)} ({formatNumber(selectedEncounter.raidDps)}/s)
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--text-secondary)] uppercase">
                Effective Healing
              </div>
              <div className="text-sm font-bold text-emerald-300">
                {formatNumber(selectedEncounter.totalHealing)} ({formatNumber(selectedEncounter.raidHps)}/s)
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
            <Activity className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            5-Second DPS &amp; HPS Timeline
          </h4>
          {selectedEncounter.timeline.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
              No timeline buckets recorded.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={selectedEncounter.timeline}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="elapsedSeconds"
                    stroke="#94a3b8"
                    tick={{ fontSize: 11 }}
                    tickFormatter={(v) => `${v}s`}
                  />
                  <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={DARK_CHART_TOOLTIP_STYLE}
                    labelFormatter={(v) => `T+${v}s`}
                  />
                  <Area
                    type="monotone"
                    dataKey="dps"
                    name="Raid DPS"
                    stroke="#d4af37"
                    fill="#d4af37"
                    fillOpacity={0.22}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="hps"
                    name="Raid HPS"
                    stroke="#34d399"
                    fill="#34d399"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {selectedEncounter.deathRecaps.length > 0 && (
        <section className="rounded-xl border border-red-800/60 bg-red-950/20 p-5">
          <h4 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-red-200">
            <ShieldAlert className="h-4 w-4 text-red-400" />
            Death Recaps ({selectedEncounter.deathRecaps.length})
          </h4>

          <div className="space-y-4">
            {selectedEncounter.deathRecaps.map((recap, idx) => (
              <div
                key={`${recap.victimGuid}-${idx}`}
                className="rounded-lg border border-red-900/60 bg-[var(--bg-canvas)]/80 p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-red-950 pb-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-red-200">
                    <Skull className="h-4 w-4 text-red-400" />
                    <span>{recap.victimName}</span>
                    <span className="font-mono-tabular text-xs text-red-300/80">
                      died at T+{recap.elapsedSeconds}s ({recap.occurredAt})
                    </span>
                  </div>
                  <div className="rounded bg-red-950/90 px-2 py-0.5 font-mono-tabular text-xs text-red-200">
                    Killing Blow: {recap.killerName} — {recap.killingAbility} (
                    {formatNumber(recap.killingAmount)})
                  </div>
                </div>

                {recap.events.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No incoming hits or heals recorded in the final 10 seconds.
                  </p>
                ) : (
                  <div className="space-y-1.5 font-mono-tabular text-xs">
                    {recap.events.map((ev, eIdx) => (
                      <div
                        key={eIdx}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded px-2.5 py-1 ${
                          ev.kind === "damage"
                            ? "bg-red-950/35 text-red-200"
                            : "bg-emerald-950/30 text-emerald-200"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[var(--text-secondary)]">
                            T+{ev.elapsedSeconds}s
                          </span>
                          {ev.kind === "damage" ? (
                            <Swords className="h-3 w-3 text-red-400" />
                          ) : (
                            <HeartPulse className="h-3 w-3 text-emerald-400" />
                          )}
                          <span className="font-semibold">{ev.sourceName}</span>
                          <span className="text-[var(--text-secondary)]">{ev.abilityName}</span>
                          {ev.critical && (
                            <span className="rounded bg-amber-900/50 px-1 text-[10px] text-amber-200">
                              CRIT
                            </span>
                          )}
                        </div>
                        <div>
                          {ev.kind === "damage" ? "-" : "+"}
                          {formatNumber(ev.amount)}
                          {ev.overkill > 0 ? ` (${formatNumber(ev.overkill)} overkill)` : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h4 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
          <FileText className="h-4 w-4 text-[var(--accent-gold)]" />
          Combatant Breakdown
        </h4>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[11px] tracking-wider text-[var(--text-secondary)] uppercase">
              <tr>
                <th className="py-2 pr-4">Combatant</th>
                <th className="py-2 pr-4">Damage</th>
                <th className="py-2 pr-4">DPS</th>
                <th className="py-2 pr-4">Healing</th>
                <th className="py-2 pr-4">HPS</th>
                <th className="py-2 pr-4">Taken</th>
                <th className="py-2 pr-4">Deaths</th>
                <th className="py-2">Top Abilities</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]/70">
              {selectedEncounter.combatants.slice(0, 20).map((unit) => (
                <tr key={unit.guid} className="hover:bg-[var(--bg-elevated)]/30">
                  <td className="py-2.5 pr-4">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      <span>{unit.name}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          unit.isPlayer
                            ? "bg-sky-950 text-sky-300"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {unit.isPlayer ? "Player" : "NPC"}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-amber-200">
                    {formatNumber(unit.damageDone)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-[var(--accent-gold)]">
                    {formatNumber(unit.dps)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-emerald-300">
                    {formatNumber(unit.healingDone)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-emerald-200">
                    {formatNumber(unit.hps)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-rose-300">
                    {formatNumber(unit.damageTaken)}
                  </td>
                  <td className="py-2.5 pr-4 font-mono-tabular text-red-300">
                    {unit.deaths}
                  </td>
                  <td className="py-2.5 text-[11px] text-[var(--text-secondary)]">
                    {unit.topAbilities
                      .slice(0, 3)
                      .map((ab) => `${ab.name} (${formatNumber(ab.total)})`)
                      .join(", ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
