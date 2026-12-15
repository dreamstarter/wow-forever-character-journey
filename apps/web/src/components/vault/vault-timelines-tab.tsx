"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Coins, Hammer, Shield } from "lucide-react";
import { getClassColor } from "@/lib/format/wow";
import type { VaultCharacterSummaryDto } from "@/lib/vault/types";
import {
  buildCurrencyTimelineSeries,
  buildProfessionTimelineSeries,
} from "@/lib/vault/vault-analytics";

interface VaultTimelinesTabProps {
  characters: VaultCharacterSummaryDto[];
}

const LINE_PALETTE = [
  "#E5B85C",
  "#38BDF8",
  "#34D399",
  "#F472B6",
  "#A78BFA",
  "#FB923C",
];

function standingBadgeColor(standingId: number): string {
  if (standingId >= 8) return "bg-emerald-950/70 text-emerald-300 border-emerald-500/40";
  if (standingId >= 7) return "bg-teal-950/70 text-teal-200 border-teal-500/40";
  if (standingId >= 6) return "bg-sky-950/70 text-sky-200 border-sky-500/40";
  if (standingId >= 5) return "bg-green-950/60 text-green-200 border-green-500/35";
  if (standingId <= 3) return "bg-red-950/60 text-red-200 border-red-500/35";
  return "bg-slate-900/80 text-slate-300 border-slate-700";
}

export function VaultTimelinesTab({ characters }: VaultTimelinesTabProps) {
  const currencyCatalog = useMemo(() => {
    const map = new Map<number, string>();
    for (const char of characters) {
      for (const curr of char.currencyHistory) {
        if (!map.has(curr.currencyId)) map.set(curr.currencyId, curr.name);
      }
      for (const curr of char.currencies) {
        if (!map.has(curr.currencyId)) map.set(curr.currencyId, curr.name);
      }
    }
    return Array.from(map.entries()).map(([currencyId, name]) => ({ currencyId, name }));
  }, [characters]);

  const professionCatalog = useMemo(() => {
    const names = new Set<string>();
    for (const char of characters) {
      for (const p of char.professionHistory) names.add(p.professionName);
      for (const p of char.professions) names.add(p.professionName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [characters]);

  const [selectedCurrencyId, setSelectedCurrencyId] = useState<number | null>(
    () => currencyCatalog[0]?.currencyId ?? null,
  );
  const [selectedProfession, setSelectedProfession] = useState<string>(
    () => professionCatalog[0] ?? "",
  );
  const [repCharFilter, setRepCharFilter] = useState<string>("all");

  const activeCurrencyId = selectedCurrencyId ?? currencyCatalog[0]?.currencyId ?? null;
  const activeProfession = selectedProfession || professionCatalog[0] || "";

  const currencySeries = useMemo(
    () =>
      activeCurrencyId !== null
        ? buildCurrencyTimelineSeries(characters, activeCurrencyId)
        : { rows: [], seriesKeys: [] },
    [characters, activeCurrencyId],
  );

  const professionSeries = useMemo(
    () =>
      activeProfession
        ? buildProfessionTimelineSeries(characters, activeProfession)
        : { rows: [], seriesKeys: [] },
    [characters, activeProfession],
  );

  const reputationEntries = useMemo(() => {
    const rows: Array<{
      key: string;
      characterName: string;
      classFile: string;
      factionName: string;
      standingId: number;
      standingName: string;
      currentValue: number;
      maxValue: number;
      percent: number;
    }> = [];

    for (const char of characters) {
      if (repCharFilter !== "all" && char.characterId !== repCharFilter) continue;
      const charName = `${char.firstName} ${char.surname}`.trim();
      for (const rep of char.reputations) {
        const pct =
          rep.maxValue > 0
            ? Math.min(100, Math.max(0, Math.round((rep.currentValue / rep.maxValue) * 100)))
            : 100;
        rows.push({
          key: `${char.characterId}:${rep.factionKey}`,
          characterName: charName,
          classFile: char.classFile,
          factionName: rep.factionName,
          standingId: rep.standingId,
          standingName: rep.standingName,
          currentValue: rep.currentValue,
          maxValue: rep.maxValue,
          percent: pct,
        });
      }
    }

    rows.sort((a, b) => {
      if (b.standingId !== a.standingId) return b.standingId - a.standingId;
      if (b.percent !== a.percent) return b.percent - a.percent;
      return a.factionName.localeCompare(b.factionName);
    });

    return rows;
  }, [characters, repCharFilter]);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Currency Balance Timeline */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-[var(--accent-gold)]" />
              <h3 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
                Currency Balances &amp; History
              </h3>
            </div>
            {currencyCatalog.length > 0 && (
              <select
                aria-label="Select Currency"
                value={activeCurrencyId ?? ""}
                onChange={(e) => setSelectedCurrencyId(Number(e.target.value))}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {currencyCatalog.map((curr) => (
                  <option key={curr.currencyId} value={curr.currencyId}>
                    {curr.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {currencySeries.rows.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={currencySeries.rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                  <XAxis dataKey="label" stroke="#9AA6BD" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#9AA6BD" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B0E14",
                      borderColor: "#263044",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  {currencySeries.seriesKeys.map((seriesKey, idx) => (
                    <Line
                      key={seriesKey}
                      type="monotone"
                      dataKey={seriesKey}
                      stroke={LINE_PALETTE[idx % LINE_PALETTE.length]}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
              No tracked currency snapshots yet. Sync with Addon v0.4.0 (<code className="text-[var(--accent-gold)]">/hat vault</code>) to capture Honor, Badges, or seasonal currencies over time.
            </p>
          )}
        </section>

        {/* Profession Skill Timeline */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Hammer className="h-4 w-4 text-[var(--accent-gold)]" />
              <h3 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
                Profession Skill Progress
              </h3>
            </div>
            {professionCatalog.length > 0 && (
              <select
                aria-label="Select Profession"
                value={activeProfession}
                onChange={(e) => setSelectedProfession(e.target.value)}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                {professionCatalog.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {professionSeries.rows.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={professionSeries.rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                  <XAxis dataKey="label" stroke="#9AA6BD" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#9AA6BD" tick={{ fontSize: 11 }} domain={[0, "auto"]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B0E14",
                      borderColor: "#263044",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  {professionSeries.seriesKeys.map((seriesKey, idx) => (
                    <Line
                      key={seriesKey}
                      type="monotone"
                      dataKey={seriesKey}
                      stroke={LINE_PALETTE[idx % LINE_PALETTE.length]}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
              Sync Addon v0.4.0 to record historical profession skill-up points across sessions. Current Armory professions appear in the cross-alt matrix below.
            </p>
          )}
        </section>
      </div>

      {/* Cross-Alt Professions Matrix */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h3 className="mb-3 font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
          Cross-Alt Profession Roster
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {characters.map((char) => (
            <div
              key={char.characterId}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-sm font-semibold"
                  style={{ color: getClassColor(char.classFile) }}
                >
                  {char.firstName} {char.surname}
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                  Lv {char.currentLevel}
                </span>
              </div>
              {char.professions.length > 0 ? (
                <div className="mt-2.5 space-y-2">
                  {char.professions.map((prof) => {
                    const pct =
                      prof.maxSkillPoints > 0
                        ? Math.min(100, Math.round((prof.skillPoints / prof.maxSkillPoints) * 100))
                        : 0;
                    return (
                      <div key={prof.professionName} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[var(--text-primary)]">
                            {prof.professionName}
                            <span className="ml-1.5 text-[10px] text-[var(--text-secondary)] uppercase">
                              ({prof.category === "primary" ? "Primary" : "Secondary"})
                            </span>
                          </span>
                          <span className="font-mono-tabular text-[var(--accent-gold)]">
                            {prof.skillPoints}/{prof.maxSkillPoints}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-600 to-[var(--accent-gold)]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  No professions captured yet.
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Cross-Alt Reputations */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--accent-gold)]" />
            <h3 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
              Faction Reputation Standings ({reputationEntries.length})
            </h3>
          </div>
          <select
            aria-label="Filter Reputations by Character"
            value={repCharFilter}
            onChange={(e) => setRepCharFilter(e.target.value)}
            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
          >
            <option value="all">All Characters</option>
            {characters.map((c) => (
              <option key={c.characterId} value={c.characterId}>
                {c.firstName} {c.surname}
              </option>
            ))}
          </select>
        </div>

        {reputationEntries.length > 0 ? (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {reputationEntries.slice(0, 60).map((rep) => (
              <div
                key={rep.key}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[var(--text-primary)]">
                      {rep.factionName}
                    </div>
                    <div
                      className="truncate text-[11px]"
                      style={{ color: getClassColor(rep.classFile) }}
                    >
                      {rep.characterName}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] ${standingBadgeColor(rep.standingId)}`}
                  >
                    {rep.standingName}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full rounded-full bg-emerald-500/80"
                    style={{ width: `${rep.percent}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                  <span>
                    {rep.currentValue.toLocaleString()} / {rep.maxValue.toLocaleString()}
                  </span>
                  <span>{rep.percent}%</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
            No faction reputations recorded yet. Sync with Addon v0.4.0 or hydrate Battle.net Forever Armory in Sync Center.
          </p>
        )}
      </section>
    </div>
  );
}
