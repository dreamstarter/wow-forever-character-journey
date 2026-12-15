"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
import { Check, Coins, Copy, GitCompareArrows, Gauge, Skull, TrendingUp } from "lucide-react";
import type { ComparisonDataset } from "@/lib/chronicle/compare";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  getChronicleSharePath,
  getClassColor,
  getRulesetBadge,
} from "@/lib/format/wow";

interface CompareClientProps {
  availableCharacters: RosterCharacterSummary[];
  initialSelectedIds: string[];
  initialDataset: ComparisonDataset;
}

export function CompareClient({
  availableCharacters,
  initialSelectedIds,
  initialDataset,
}: CompareClientProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);
  const [dataset, setDataset] = useState<ComparisonDataset>(initialDataset);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const colorByCharId = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of dataset.summaries) {
      map.set(item.character.id, item.color);
    }
    return map;
  }, [dataset.summaries]);

  useEffect(() => {
    const initialKey = initialSelectedIds.join(",");
    const currentKey = selectedIds.join(",");
    if (currentKey === initialKey && dataset.summaries.length === initialSelectedIds.length) {
      return;
    }

    if (typeof window !== "undefined") {
      const nextUrl =
        selectedIds.length > 0
          ? `${window.location.pathname}?ids=${encodeURIComponent(currentKey)}`
          : window.location.pathname;
      window.history.replaceState(null, "", nextUrl);
    }

    if (selectedIds.length === 0) {
      setDataset({ summaries: [], levelingOverlay: [], goldOverlay: [] });
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);

    fetch(`/api/compare?ids=${encodeURIComponent(currentKey)}`)
      .then(async (res) => {
        const body = (await res.json()) as ComparisonDataset & { error?: string };
        if (!res.ok) {
          throw new Error(body.error ?? "Failed to load comparison data.");
        }
        return body;
      })
      .then((nextData) => {
        if (!cancelled) {
          setDataset(nextData);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to compare characters.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds]);

  function toggleCharacter(id: string) {
    setErrorMsg(null);
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 6) {
        setErrorMsg("You can compare up to 6 characters at once.");
        return prev;
      }
      return [...prev, id];
    });
  }

  async function copyShareLink() {
    if (typeof window === "undefined" || selectedIds.length === 0) return;
    const shareUrl = `${window.location.origin}/compare?ids=${encodeURIComponent(
      selectedIds.join(","),
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono-tabular text-xs tracking-widest text-[var(--accent-gold)] uppercase">
            <GitCompareArrows className="h-3.5 w-3.5" />
            Multi-Alt Velocity Comparator
          </span>
          <h1 className="mt-1.5 font-display text-3xl font-bold text-[var(--text-primary)]">
            Compare Character Journeys
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
            Overlay cumulative <code className="text-[var(--accent-gold)]">/played</code> hours,
            gold accumulation by level, and survival efficiency across up to 6 alts or public
            community heroes.
          </p>
        </div>

        <button
          type="button"
          onClick={copyShareLink}
          disabled={selectedIds.length === 0}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-40"
        >
          {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copiedLink ? "Copied Share Link" : "Copy Compare Link"}
        </button>
      </header>

      {/* Character Picker */}
      <section className="mb-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Select Characters ({selectedIds.length}/6)
          </h2>
          {loading && (
            <span className="font-mono-tabular text-xs text-[var(--accent-gold)]">
              Updating charts...
            </span>
          )}
        </div>

        {errorMsg && (
          <div className="mb-3 rounded-lg border border-amber-700/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            {errorMsg}
          </div>
        )}

        {availableCharacters.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
            No synced or public characters available yet. Head to{" "}
            <Link href="/sync" className="text-[var(--accent-gold)] underline">
              Sync Center
            </Link>{" "}
            to upload a character.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {availableCharacters.map((char) => {
              const isSelected = selectedSet.has(char.id);
              const seriesColor = colorByCharId.get(char.id);
              const badge = getRulesetBadge(char.rulesetSlug);
              const classColor = getClassColor(char.classFile);

              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => toggleCharacter(char.id)}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition ${
                    isSelected
                      ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] shadow-sm"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 opacity-80 hover:opacity-100"
                  }`}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-white/25"
                    style={{
                      backgroundColor: seriesColor ?? "transparent",
                    }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      <span>
                        {char.firstName} {char.surname}
                      </span>
                      {char.isHardcore && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            char.hcStatus === "fallen"
                              ? "bg-red-950/80 text-red-300"
                              : "bg-red-900/40 text-red-200"
                          }`}
                        >
                          {char.hcStatus === "fallen" ? "Fallen" : "HC"}
                        </span>
                      )}
                      {!char.isHardcore && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                          style={{ backgroundColor: badge.bg, color: badge.text }}
                        >
                          {badge.label}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      Lv {char.currentLevel}{" "}
                      <span style={{ color: classColor }}>{formatClassName(char.classFile)}</span>{" "}
                      • {formatPlayed(char.totalPlayedSeconds)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {dataset.summaries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-12 text-center text-sm text-[var(--text-secondary)]">
          Select at least one character above to visualize velocity and gold overlays.
        </div>
      ) : (
        <div className="space-y-8">
          {/* Charts Grid */}
          <section className="grid gap-6 lg:grid-cols-2">
            {/* Leveling Velocity Overlay */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
                    <Gauge className="h-4 w-4 text-[var(--accent-gold)]" />
                    Leveling Velocity Overlay
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Cumulative <code className="text-[var(--accent-gold)]">/played</code> hours by
                    character level (lower = faster)
                  </p>
                </div>
              </div>

              {dataset.levelingOverlay.length === 0 ? (
                <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                  Selected characters have no level-up or timed snapshot points yet.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dataset.levelingOverlay}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis
                        dataKey="level"
                        stroke="#94a3b8"
                        tick={{ fontSize: 11 }}
                        label={{ value: "Level", position: "insideBottomRight", offset: -4, fill: "#94a3b8", fontSize: 11 }}
                      />
                      <YAxis
                        stroke="#94a3b8"
                        tick={{ fontSize: 11 }}
                        unit="h"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0b0e14",
                          borderColor: "#263044",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      {dataset.summaries.map((s) => (
                        <Line
                          key={s.character.id}
                          type="monotone"
                          dataKey={s.character.id}
                          name={`${s.character.firstName} (${formatClassName(s.character.classFile)})`}
                          stroke={s.color}
                          strokeWidth={2.5}
                          dot={{ r: 3 }}
                          connectNulls
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Gold Progression Overlay */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
                    <Coins className="h-4 w-4 text-[var(--accent-gold)]" />
                    Gold Treasury by Level
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Gold net worth tracked at each character level
                  </p>
                </div>
              </div>

              {dataset.goldOverlay.length === 0 ? (
                <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                  No gold progression points recorded yet.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dataset.goldOverlay}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis
                        dataKey="level"
                        stroke="#94a3b8"
                        tick={{ fontSize: 11 }}
                        label={{ value: "Level", position: "insideBottomRight", offset: -4, fill: "#94a3b8", fontSize: 11 }}
                      />
                      <YAxis
                        stroke="#94a3b8"
                        tick={{ fontSize: 11 }}
                        unit="g"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0b0e14",
                          borderColor: "#263044",
                          borderRadius: "8px",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      {dataset.summaries.map((s) => (
                        <Line
                          key={s.character.id}
                          type="monotone"
                          dataKey={s.character.id}
                          name={`${s.character.firstName} (${formatClassName(s.character.classFile)})`}
                          stroke={s.color}
                          strokeWidth={2.5}
                          dot={{ r: 3 }}
                          connectNulls
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          {/* Head-to-Head Metrics Table */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 className="mb-4 flex items-center gap-2 font-display text-base font-semibold text-[var(--text-primary)]">
              <TrendingUp className="h-4 w-4 text-[var(--accent-gold)]" />
              Head-to-Head Ledger
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[11px] tracking-wider text-[var(--text-secondary)] uppercase">
                  <tr>
                    <th className="py-2.5 pr-4">Character</th>
                    <th className="py-2.5 pr-4">Ruleset</th>
                    <th className="py-2.5 pr-4">Level</th>
                    <th className="py-2.5 pr-4">/played</th>
                    <th className="py-2.5 pr-4">Avg Hrs / Lvl</th>
                    <th className="py-2.5 pr-4">Current Gold</th>
                    <th className="py-2.5 pr-4">Peak Gold</th>
                    <th className="py-2.5 pr-4">Deaths</th>
                    <th className="py-2.5 pr-4">Top Zone</th>
                    <th className="py-2.5">Chronicle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/70">
                  {dataset.summaries.map((s) => {
                    const c = s.character;
                    const badge = getRulesetBadge(c.rulesetSlug);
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
                          {c.isHardcore ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold ${
                                c.hcStatus === "fallen"
                                  ? "bg-red-950 text-red-300"
                                  : "bg-red-900/40 text-red-200"
                              }`}
                            >
                              {c.hcStatus === "fallen" && <Skull className="h-3 w-3" />}
                              {c.hcStatus === "fallen" ? "HC Fallen" : "Hardcore"}
                            </span>
                          ) : (
                            <span
                              className="rounded px-2 py-0.5 text-[11px] font-medium"
                              style={{ backgroundColor: badge.bg, color: badge.text }}
                            >
                              {badge.label}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono-tabular font-semibold text-[var(--text-primary)]">
                          Lv {c.currentLevel}
                        </td>
                        <td className="py-3 pr-4 font-mono-tabular text-[var(--text-primary)]">
                          {formatPlayed(c.totalPlayedSeconds)}
                        </td>
                        <td className="py-3 pr-4 font-mono-tabular text-[var(--text-secondary)]">
                          {s.avgHoursPerLevel !== null ? `${s.avgHoursPerLevel}h` : "—"}
                        </td>
                        <td className="py-3 pr-4 font-mono-tabular text-[var(--accent-gold)]">
                          {formatCopperText(c.currentMoneyCopper)}
                        </td>
                        <td className="py-3 pr-4 font-mono-tabular text-[var(--text-secondary)]">
                          {formatCopperText(s.peakGoldCopper)}
                        </td>
                        <td className="py-3 pr-4 font-mono-tabular text-rose-300">
                          {s.deathCount}{" "}
                          <span className="text-[10px] text-[var(--text-secondary)]">
                            ({s.deathsPer10Levels}/10 lvls)
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-[var(--text-secondary)]">
                          {s.topZone ?? "—"}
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
        </div>
      )}
    </main>
  );
}
