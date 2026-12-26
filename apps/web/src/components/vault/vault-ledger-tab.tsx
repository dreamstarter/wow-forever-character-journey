"use client";

import { useMemo } from "react";
import Link from "next/link";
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
  ArrowDownRight,
  ArrowUpRight,
  Coins,
  Flame,
  Gavel,
  Lock,
  MapPin,
  TrendingUp,
} from "lucide-react";
import { DARK_CHART_TOOLTIP_STYLE } from "@/components/ui/chart-theme";
import { formatCopperText, getClassColor } from "@/lib/format/wow";
import type { AccountEconomyPayload } from "@/lib/vault/economy-analytics";

interface VaultLedgerTabProps {
  economy: AccountEconomyPayload;
}

function formatGoldShort(copper: number): string {
  const gold = copper / 10_000;
  if (Math.abs(gold) >= 1000) return `${(gold / 1000).toFixed(1)}k g`;
  if (Math.abs(gold) >= 10) return `${Math.round(gold)}g`;
  return `${gold.toFixed(1)}g`;
}

function formatShortDate(isoOrDate: string): string {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const ACTION_BADGE_STYLES: Record<string, string> = {
  sold: "border-emerald-500/40 bg-emerald-950/40 text-emerald-200",
  payout: "border-emerald-500/40 bg-emerald-950/40 text-emerald-200",
  won: "border-sky-500/40 bg-sky-950/40 text-sky-200",
  buyout: "border-amber-500/40 bg-amber-950/40 text-amber-200",
  outbid: "border-rose-500/40 bg-rose-950/40 text-rose-200",
};

export function VaultLedgerTab({ economy }: VaultLedgerTabProps) {
  const chartData = useMemo(() => {
    return economy.netWorthSeries.map((pt) => {
      const row: Record<string, string | number> = {
        date: pt.date,
        totalGold: Math.round(pt.totalCopper / 100) / 100,
      };
      for (const char of economy.characterNames) {
        row[char.id] = Math.round((pt.byCharacter[char.id] ?? 0) / 100) / 100;
      }
      return row;
    });
  }, [economy.netWorthSeries, economy.characterNames]);

  const analytics = economy.isSoloPro ? economy.analytics : null;

  return (
    <div className="mt-5 space-y-6">
      {/* Stacked Cross-Alt Net-Worth Chart (Free + Solo Pro) */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[var(--accent-gold)]">
              <TrendingUp className="h-4 w-4" />
              Account Net Worth
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Cross-alt gold balances over your recent synced snapshots.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-950/35 px-2.5 py-0.5 font-mono text-[10px] text-emerald-200">
            <Lock className="h-3 w-3" />
            Owner-Only Ledger
          </span>
        </div>

        {chartData.length < 2 ? (
          <div className="mt-4 rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-6 text-center text-xs text-[var(--text-secondary)]">
            Sync at least two daily snapshots to plot your cross-alt net-worth curve.
          </div>
        ) : (
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v) => String(v).slice(5)}
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  axisLine={{ stroke: "rgba(148,163,184,0.2)" }}
                />
                <YAxis
                  tickFormatter={(v) => `${Math.round(Number(v))}g`}
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  axisLine={{ stroke: "rgba(148,163,184,0.2)" }}
                />
                <Tooltip
                  contentStyle={DARK_CHART_TOOLTIP_STYLE}
                  formatter={(value, name) => {
                    const char = economy.characterNames.find((c) => c.id === name);
                    return [`${Number(value).toFixed(2)}g`, char?.name ?? String(name)];
                  }}
                />
                {economy.characterNames.map((char) => {
                  const color = getClassColor(char.classFile);
                  return (
                    <Area
                      key={char.id}
                      type="monotone"
                      dataKey={char.id}
                      stackId="networth"
                      stroke={color}
                      fill={color}
                      fillOpacity={0.22}
                      strokeWidth={1.75}
                    />
                  );
                })}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Free Teaser Gate */}
      {!analytics && (
        <section className="rounded-xl border border-[var(--border-brass)]/50 bg-[linear-gradient(135deg,rgba(229,184,92,0.08),rgba(13,17,26,0.94))] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-[var(--accent-gold)] uppercase">
                <Lock className="h-3 w-3" />
                Solo Pro • Azeroth Finance Suite
              </div>
              <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                {economy.weeklySummary.entriesCount > 0
                  ? `You spent ${formatCopperText(economy.weeklySummary.totalSpentCopper)} across ${economy.weeklySummary.categoriesUsedCount} categor${economy.weeklySummary.categoriesUsedCount === 1 ? "y" : "ies"} this week`
                  : "Track every copper earned, repaired, and flipped on the Auction House"}
              </h3>
              <p className="max-w-xl text-xs text-[var(--text-secondary)]">
                Upgrade to Solo Pro to unlock your categorized Income vs. Sinks ledger, Gold/Hour
                by Zone table, passive Auction House flip P/L log, and Wave 4B Cost of Raiding
                breakdown.
              </p>
            </div>
            <Link
              href="/pricing"
              className="shrink-0 whitespace-nowrap rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
            >
              Unlock Finance Suite →
            </Link>
          </div>
        </section>
      )}

      {/* Solo Pro Full Azeroth Finance Suite */}
      {analytics && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <span>Total Income</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div className="mt-1.5 font-mono-tabular text-lg font-semibold text-emerald-300">
                +{formatCopperText(analytics.totalIncomeCopper)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <span>Total Sinks</span>
                <ArrowDownRight className="h-3.5 w-3.5 text-rose-400" />
              </div>
              <div className="mt-1.5 font-mono-tabular text-lg font-semibold text-rose-300">
                -{formatCopperText(analytics.totalSinkCopper)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <span>Net Cashflow</span>
                <Coins className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              </div>
              <div
                className={`mt-1.5 font-mono-tabular text-lg font-semibold ${
                  analytics.netFlowCopper >= 0 ? "text-[var(--accent-gold)]" : "text-rose-300"
                }`}
              >
                {analytics.netFlowCopper >= 0 ? "+" : "-"}
                {formatCopperText(Math.abs(analytics.netFlowCopper))}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                <span>Biggest AH Sale</span>
                <Gavel className="h-3.5 w-3.5 text-sky-400" />
              </div>
              <div className="mt-1.5 font-mono-tabular text-lg font-semibold text-sky-300">
                {analytics.ahSummary.biggestSaleCopper > 0
                  ? formatCopperText(analytics.ahSummary.biggestSaleCopper)
                  : "—"}
              </div>
            </div>
          </div>

          {!economy.hasLedgerEntries && (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 text-xs text-[var(--text-secondary)]">
              No categorized <code className="text-[var(--accent-gold)]">MONEY_DELTA</code> entries
              synced yet. Visit merchants, trainers, mail, or the Auction House with the updated
              HearthAndTrail addon and sync to populate cashflow breakdowns.
            </div>
          )}

          {/* Dual-Column Income vs Sinks Flow Bars */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-emerald-300">
                <ArrowUpRight className="h-4 w-4" />
                Income Sources
              </h3>
              <div className="mt-4 space-y-3">
                {analytics.incomeByCategory.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">No income recorded yet.</p>
                ) : (
                  analytics.incomeByCategory.map((item) => (
                    <div key={item.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-primary)]">
                          {item.label}{" "}
                          <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                            ({item.entryCount})
                          </span>
                        </span>
                        <span className="font-mono-tabular text-emerald-300">
                          {formatCopperText(item.copper)} • {item.pct}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                        <div
                          className="h-full rounded-full bg-emerald-400/80"
                          style={{ width: `${Math.max(2, item.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-rose-300">
                <ArrowDownRight className="h-4 w-4" />
                Gold Sinks
              </h3>
              <div className="mt-4 space-y-3">
                {analytics.sinksByCategory.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">No sinks recorded yet.</p>
                ) : (
                  analytics.sinksByCategory.map((item) => (
                    <div key={item.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-primary)]">
                          {item.label}{" "}
                          <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                            ({item.entryCount})
                          </span>
                        </span>
                        <span className="font-mono-tabular text-rose-300">
                          {formatCopperText(item.copper)} • {item.pct}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                        <div
                          className="h-full rounded-full bg-rose-400/80"
                          style={{ width: `${Math.max(2, item.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Gold/Hour by Zone + Cost of Raiding */}
          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-2">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--accent-gold)]">
                <MapPin className="h-4 w-4" />
                Gold / Hour by Zone
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                      <th className="py-2 pr-3">Zone</th>
                      <th className="py-2 pr-3 text-right">Net Flow</th>
                      <th className="py-2 pr-3 text-right">Est. Time</th>
                      <th className="py-2 text-right">Gold / Hr</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.goldPerHourByZone.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-[var(--text-secondary)]">
                          No zoned cashflow entries recorded yet.
                        </td>
                      </tr>
                    ) : (
                      analytics.goldPerHourByZone.map((z) => (
                        <tr
                          key={z.zone}
                          className="border-b border-[var(--border-subtle)]/50 last:border-none"
                        >
                          <td className="py-2 pr-3 font-medium text-[var(--text-primary)]">
                            {z.zone}{" "}
                            <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                              ({z.entryCount})
                            </span>
                          </td>
                          <td
                            className={`py-2 pr-3 text-right font-mono-tabular ${
                              z.netCopper >= 0 ? "text-emerald-300" : "text-rose-300"
                            }`}
                          >
                            {z.netCopper >= 0 ? "+" : "-"}
                            {formatGoldShort(Math.abs(z.netCopper))}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono-tabular text-[var(--text-secondary)]">
                            {z.estimatedHours.toFixed(2)}h
                          </td>
                          <td
                            className={`py-2 text-right font-mono-tabular font-semibold ${
                              z.copperPerHour >= 0 ? "text-[var(--accent-gold)]" : "text-rose-300"
                            }`}
                          >
                            {z.copperPerHour >= 0 ? "+" : "-"}
                            {formatGoldShort(Math.abs(z.copperPerHour))}/h
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-amber-300">
                <Flame className="h-4 w-4" />
                Cost of Raiding
              </h3>
              <div className="mt-3 space-y-2.5 text-xs">
                <div className="flex justify-between rounded-lg bg-[var(--bg-canvas)]/70 px-3 py-2">
                  <span className="text-[var(--text-secondary)]">Total Repairs</span>
                  <span className="font-mono-tabular font-semibold text-rose-300">
                    {formatCopperText(analytics.raidBurnSummary.totalRepairCopper)}
                  </span>
                </div>
                <div className="flex justify-between rounded-lg bg-[var(--bg-canvas)]/70 px-3 py-2">
                  <span className="text-[var(--text-secondary)]">Avg Repair / Run</span>
                  <span className="font-mono-tabular text-[var(--text-primary)]">
                    {analytics.raidBurnSummary.raidRunsCount > 0
                      ? `${formatCopperText(analytics.raidBurnSummary.avgRepairPerRunCopper)} (${analytics.raidBurnSummary.raidRunsCount})`
                      : "—"}
                  </span>
                </div>
                <div className="flex justify-between rounded-lg bg-[var(--bg-canvas)]/70 px-3 py-2">
                  <span className="text-[var(--text-secondary)]">Raid Consumables Used</span>
                  <span className="font-mono-tabular text-amber-200">
                    {analytics.raidBurnSummary.totalConsumedCount}
                  </span>
                </div>

                {analytics.raidBurnSummary.byCategory.length > 0 && (
                  <div className="pt-2">
                    <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                      By Type
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {analytics.raidBurnSummary.byCategory.map((c) => (
                        <span
                          key={c.category}
                          className="rounded-full border border-amber-500/35 bg-amber-950/30 px-2.5 py-0.5 font-mono text-[10px] text-amber-200"
                        >
                          {c.category.replace(/_/g, " ")} ×{c.count}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Passive Auction House Flip P/L Ledger */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-sky-300">
                  <Gavel className="h-4 w-4" />
                  Auction House Flip &amp; Activity Log
                </h3>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Passively captured from player mail/AH outcomes — zero AH scanning or automation.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-emerald-300">
                  Payouts: {formatGoldShort(analytics.ahSummary.payoutCopper)}
                </span>
                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-amber-200">
                  Buyouts: {formatGoldShort(analytics.ahSummary.buyoutCopper)}
                </span>
                <span
                  className={`rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-semibold ${
                    analytics.ahSummary.netCopper >= 0 ? "text-[var(--accent-gold)]" : "text-rose-300"
                  }`}
                >
                  Net: {analytics.ahSummary.netCopper >= 0 ? "+" : "-"}
                  {formatGoldShort(Math.abs(analytics.ahSummary.netCopper))}
                </span>
              </div>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Character</th>
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.ahSummary.recentTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-[var(--text-secondary)]">
                        No Auction House activity logged yet.
                      </td>
                    </tr>
                  ) : (
                    analytics.ahSummary.recentTransactions.map((tx, idx) => (
                      <tr
                        key={`${tx.occurredAt}-${tx.action}-${idx}`}
                        className="border-b border-[var(--border-subtle)]/50 last:border-none"
                      >
                        <td className="py-2 pr-3 font-mono text-[11px] text-[var(--text-secondary)]">
                          {formatShortDate(tx.occurredAt)}
                        </td>
                        <td className="py-2 pr-3 font-medium text-[var(--text-primary)]">
                          {tx.characterName}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${
                              ACTION_BADGE_STYLES[tx.action] ??
                              "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {tx.action}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-[var(--text-primary)]">
                          {tx.itemName ?? "—"}
                        </td>
                        <td className="py-2 text-right font-mono-tabular text-[var(--accent-gold)]">
                          {tx.amountCopper !== null ? formatCopperText(tx.amountCopper) : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
