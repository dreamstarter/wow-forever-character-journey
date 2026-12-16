"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Coins,
  Copy,
  Filter,
  Gauge,
  GitCompareArrows,
  Skull,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  COHORT_MEDIAN_SERIES_KEY,
  type CompareNormalizeMode,
  type ComparisonDataset,
} from "@/lib/chronicle/compare";
import type { ComparePresetDto } from "@/lib/chronicle/compare-presets-schema";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  getChronicleSharePath,
  getClassColor,
  getRulesetBadge,
} from "@/lib/format/wow";

const COMPARE_STATE_STORAGE_KEY = "hat:compare:state:v1";
const COMPARE_PRESETS_STORAGE_KEY = "hat:compare:presets:v1";

const NORMALIZE_OPTIONS: Array<{ value: CompareNormalizeMode; label: string }> = [
  { value: "none", label: "All Alts" },
  { value: "ruleset", label: "Same Ruleset" },
  { value: "class", label: "Same Class" },
  { value: "class_ruleset", label: "Same Class & Ruleset" },
];

interface CompareClientProps {
  availableCharacters: RosterCharacterSummary[];
  initialSelectedIds: string[];
  initialDataset: ComparisonDataset;
  initialNormalizeMode?: CompareNormalizeMode;
  initialHasQueryIds?: boolean;
  isAuthenticated?: boolean;
  initialPresets?: ComparePresetDto[];
}

export function CompareClient({
  availableCharacters,
  initialSelectedIds,
  initialDataset,
  initialNormalizeMode = "none",
  initialHasQueryIds = false,
  isAuthenticated = false,
  initialPresets = [],
}: CompareClientProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);
  const [normalizeMode, setNormalizeMode] =
    useState<CompareNormalizeMode>(initialNormalizeMode);
  const [showCohortMedian, setShowCohortMedian] = useState(true);
  const [dataset, setDataset] = useState<ComparisonDataset>(initialDataset);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [presets, setPresets] = useState<ComparePresetDto[]>(initialPresets);
  const [presetName, setPresetName] = useState("");
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetMsg, setPresetMsg] = useState<string | null>(null);
  const hydratedRef = useRef(false);

  const availableById = useMemo(() => {
    const map = new Map<string, RosterCharacterSummary>();
    for (const c of availableCharacters) {
      map.set(c.id, c);
    }
    return map;
  }, [availableCharacters]);

  const anchorCharacter = useMemo(() => {
    const firstId = selectedIds[0];
    return (firstId ? availableById.get(firstId) : null) ?? availableCharacters[0] ?? null;
  }, [selectedIds, availableById, availableCharacters]);

  const filteredPickerCharacters = useMemo(() => {
    if (normalizeMode === "none" || !anchorCharacter) {
      return availableCharacters;
    }
    return availableCharacters.filter((char) => {
      if (selectedIds.includes(char.id)) return true;
      if (normalizeMode === "ruleset") {
        return char.rulesetSlug === anchorCharacter.rulesetSlug;
      }
      if (normalizeMode === "class") {
        return char.classFile === anchorCharacter.classFile;
      }
      return (
        char.rulesetSlug === anchorCharacter.rulesetSlug &&
        char.classFile === anchorCharacter.classFile
      );
    });
  }, [availableCharacters, normalizeMode, anchorCharacter, selectedIds]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const colorByCharId = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of dataset.summaries) {
      map.set(item.character.id, item.color);
    }
    return map;
  }, [dataset.summaries]);

  // Restore saved localStorage state & local presets once on client mount
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!isAuthenticated) {
      try {
        const rawLocalPresets = window.localStorage.getItem(COMPARE_PRESETS_STORAGE_KEY);
        if (rawLocalPresets) {
          const parsed = JSON.parse(rawLocalPresets) as ComparePresetDto[];
          if (Array.isArray(parsed)) {
            setPresets(parsed.slice(0, 20));
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    if (!initialHasQueryIds) {
      try {
        const rawState = window.localStorage.getItem(COMPARE_STATE_STORAGE_KEY);
        if (rawState) {
          const parsed = JSON.parse(rawState) as {
            selectedIds?: unknown;
            normalizeMode?: unknown;
            showCohortMedian?: unknown;
          };
          if (typeof parsed.showCohortMedian === "boolean") {
            setShowCohortMedian(parsed.showCohortMedian);
          }
          if (
            typeof parsed.normalizeMode === "string" &&
            ["none", "class", "ruleset", "class_ruleset"].includes(parsed.normalizeMode)
          ) {
            setNormalizeMode(parsed.normalizeMode as CompareNormalizeMode);
          }
          if (Array.isArray(parsed.selectedIds)) {
            const valid = parsed.selectedIds
              .filter((id): id is string => typeof id === "string" && availableById.has(id))
              .slice(0, 6);
            if (valid.length > 0) {
              setSelectedIds(valid);
            }
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    hydratedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist compare selection + mode locally
  useEffect(() => {
    if (typeof window === "undefined" || !hydratedRef.current) return;
    try {
      window.localStorage.setItem(
        COMPARE_STATE_STORAGE_KEY,
        JSON.stringify({ selectedIds, normalizeMode, showCohortMedian }),
      );
    } catch {
      // ignore storage errors
    }
  }, [selectedIds, normalizeMode, showCohortMedian]);

  useEffect(() => {
    const initialKey = initialSelectedIds.join(",");
    const currentKey = selectedIds.join(",");
    if (
      currentKey === initialKey &&
      normalizeMode === initialNormalizeMode &&
      dataset.summaries.length === initialSelectedIds.length
    ) {
      return;
    }

    if (typeof window !== "undefined") {
      const search = new URLSearchParams();
      if (selectedIds.length > 0) {
        search.set("ids", currentKey);
      }
      if (normalizeMode !== "none") {
        search.set("normalize", normalizeMode);
      }
      const qs = search.toString();
      const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
      window.history.replaceState(null, "", nextUrl);
    }

    if (selectedIds.length === 0) {
      setDataset({ summaries: [], levelingOverlay: [], goldOverlay: [] });
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);

    fetch(
      `/api/compare?ids=${encodeURIComponent(currentKey)}&normalize=${encodeURIComponent(
        normalizeMode,
      )}`,
    )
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
  }, [selectedIds, normalizeMode]);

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

  function applyNormalizeMode(nextMode: CompareNormalizeMode) {
    setNormalizeMode(nextMode);
    if (nextMode === "none" || !anchorCharacter) return;
    setSelectedIds((prev) => {
      const matching = prev.filter((id) => {
        const c = availableById.get(id);
        if (!c) return false;
        if (nextMode === "ruleset") return c.rulesetSlug === anchorCharacter.rulesetSlug;
        if (nextMode === "class") return c.classFile === anchorCharacter.classFile;
        return (
          c.rulesetSlug === anchorCharacter.rulesetSlug &&
          c.classFile === anchorCharacter.classFile
        );
      });
      return matching.length > 0 ? matching : [anchorCharacter.id];
    });
  }

  async function copyShareLink() {
    if (typeof window === "undefined" || selectedIds.length === 0) return;
    const search = new URLSearchParams();
    search.set("ids", selectedIds.join(","));
    if (normalizeMode !== "none") {
      search.set("normalize", normalizeMode);
    }
    const shareUrl = `${window.location.origin}/compare?${search.toString()}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleSavePreset() {
    const trimmed = presetName.trim();
    if (!trimmed || selectedIds.length === 0) return;
    setSavingPreset(true);
    setPresetMsg(null);

    try {
      if (isAuthenticated) {
        const res = await fetch("/api/compare/presets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: trimmed,
            characterIds: selectedIds,
            normalizeMode,
            showCohortMedian,
          }),
        });
        const body = (await res.json()) as { preset?: ComparePresetDto; error?: string };
        if (!res.ok || !body.preset) {
          setPresetMsg(body.error ?? "Failed to save preset.");
          return;
        }
        setPresets((prev) => [body.preset!, ...prev]);
        setPresetName("");
        setPresetMsg(`Saved preset “${body.preset.name}”.`);
      } else {
        const now = new Date().toISOString();
        const localPreset: ComparePresetDto = {
          id: `local-${Date.now()}`,
          name: trimmed,
          characterIds: [...selectedIds],
          normalizeMode,
          showCohortMedian,
          createdAt: now,
          updatedAt: now,
          localOnly: true,
        };
        const next = [localPreset, ...presets].slice(0, 20);
        setPresets(next);
        window.localStorage.setItem(COMPARE_PRESETS_STORAGE_KEY, JSON.stringify(next));
        setPresetName("");
        setPresetMsg("Saved local preset (sign in to sync across devices).");
      }
    } finally {
      setSavingPreset(false);
    }
  }

  async function handleDeletePreset(preset: ComparePresetDto) {
    setPresetMsg(null);
    if (isAuthenticated && !preset.localOnly) {
      const res = await fetch(`/api/compare/presets/${encodeURIComponent(preset.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      setPresets((prev) => prev.filter((p) => p.id !== preset.id));
      return;
    }

    const next = presets.filter((p) => p.id !== preset.id);
    setPresets(next);
    try {
      window.localStorage.setItem(COMPARE_PRESETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  function handleApplyPreset(preset: ComparePresetDto) {
    const valid = preset.characterIds.filter((id) => availableById.has(id)).slice(0, 6);
    if (valid.length === 0) {
      setPresetMsg("None of that preset's characters are currently visible.");
      return;
    }
    setNormalizeMode(preset.normalizeMode);
    setShowCohortMedian(preset.showCohortMedian);
    setSelectedIds(valid);
    setPresetMsg(`Loaded “${preset.name}”.`);
  }

  const cohort = dataset.cohortBenchmark ?? null;
  const cohortOverlayActive = Boolean(showCohortMedian && cohort?.sufficient && cohort.curve.length > 0);
  const sparseSummaries = dataset.summaries.filter(
    (s) => s.hasSparsePlayed || s.trackedLevelsCount < 2,
  );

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

      {/* Character Picker, Normalization & Presets */}
      <section className="mb-8 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Select Characters ({selectedIds.length}/6)
            </h2>
            {loading && (
              <span className="font-mono-tabular text-xs text-[var(--accent-gold)]">
                Updating charts...
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
              <Filter className="h-3 w-3" />
              Normalize:
            </span>
            <div
              role="group"
              aria-label="Normalize comparison scope"
              className="inline-flex flex-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
            >
              {NORMALIZE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={normalizeMode === opt.value}
                  onClick={() => applyNormalizeMode(opt.value)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    normalizeMode === opt.value
                      ? "bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Saved Presets Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Presets:
            </span>
            {presets.length === 0 ? (
              <span className="text-[11px] text-[var(--text-secondary)]/80">
                None saved yet
              </span>
            ) : (
              presets.map((preset) => (
                <span
                  key={preset.id}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className="font-medium text-[var(--text-primary)] hover:text-[var(--accent-gold)]"
                  >
                    {preset.name} ({preset.characterIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(preset)}
                    aria-label={`Delete preset ${preset.name}`}
                    className="text-[var(--text-secondary)] hover:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              maxLength={80}
              placeholder="Preset name..."
              className="w-40 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--border-brass)] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSavePreset}
              disabled={savingPreset || !presetName.trim() || selectedIds.length === 0}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-brass)]/70 bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-45"
            >
              <BookmarkPlus className="h-3 w-3" />
              {savingPreset ? "Saving..." : "Save Preset"}
            </button>
          </div>
        </div>

        {presetMsg && (
          <p className="text-[11px] text-[var(--accent-gold)]">{presetMsg}</p>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-amber-700/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            {errorMsg}
          </div>
        )}

        {filteredPickerCharacters.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
            No synced or public characters match this filter.{" "}
            <Link href="/sync" className="text-[var(--accent-gold)] underline">
              Sync Center
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {filteredPickerCharacters.map((char) => {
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
          {sparseSummaries.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-700/50 bg-amber-950/25 px-4 py-3 text-xs text-amber-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <span className="font-semibold text-amber-200">
                  Data Quality &amp; Sample-Size Note:
                </span>{" "}
                {sparseSummaries
                  .map(
                    (s) =>
                      `${s.character.firstName} (${s.playedCoveragePct}% /played coverage, ${s.trackedLevelsCount} leveled checkpoint${s.trackedLevelsCount === 1 ? "" : "s"})`,
                  )
                  .join(" · ")}
                . Curves become sharper after a few `/reload` or level-up syncs.
              </div>
            </div>
          )}

          {/* Charts Grid */}
          <section className="grid gap-6 lg:grid-cols-2">
            {/* Leveling Velocity Overlay */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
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

                {cohort && (
                  cohort.sufficient && cohort.curve.length > 0 ? (
                    <button
                      type="button"
                      aria-pressed={showCohortMedian}
                      onClick={() => setShowCohortMedian((prev) => !prev)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                        showCohortMedian
                          ? "border-purple-500/60 bg-purple-950/35 text-purple-200"
                          : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {cohort.scopeLabel} Median (n={cohort.sampleSize})
                    </button>
                  ) : (
                    <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      Cohort median: n={cohort.sampleSize}/{cohort.minSampleSize} min
                    </span>
                  )
                )}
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
                      {cohortOverlayActive && cohort && (
                        <Line
                          type="monotone"
                          dataKey={COHORT_MEDIAN_SERIES_KEY}
                          name={`Public Median (${cohort.scopeLabel}, n=${cohort.sampleSize})`}
                          stroke="#94a3b8"
                          strokeWidth={2}
                          strokeDasharray="5 5"
                          dot={{ r: 2 }}
                          connectNulls
                        />
                      )}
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
                          <div>{s.avgHoursPerLevel !== null ? `${s.avgHoursPerLevel}h/lvl avg` : "—"}</div>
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
        </div>
      )}
    </main>
  );
}
