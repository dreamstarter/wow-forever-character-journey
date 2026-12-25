"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  Copy,
  Filter,
  GitCompareArrows,
} from "lucide-react";
import { RulesetBadge } from "@/components/ui/ruleset-badge";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import {
  type CompareNormalizeMode,
  type ComparisonDataset,
} from "@/lib/chronicle/compare";
import type { ComparePresetDto } from "@/lib/chronicle/compare-presets-schema";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import {
  formatClassName,
  formatPlayed,
  getClassColor,
} from "@/lib/format/wow";
import { CompareChartsGrid } from "./compare-charts-grid";
import { CompareLedgerTable } from "./compare-ledger-table";
import { ComparePresetsBar } from "./compare-presets-bar";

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
  const { isCopied, copy } = useCopyToClipboard();
  const copiedLink = isCopied("share");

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

  function copyShareLink() {
    if (typeof window === "undefined" || selectedIds.length === 0) return;
    const search = new URLSearchParams();
    search.set("ids", selectedIds.join(","));
    if (normalizeMode !== "none") {
      search.set("normalize", normalizeMode);
    }
    void copy(`${window.location.origin}/compare?${search.toString()}`, "share");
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

        <ComparePresetsBar
          presets={presets}
          presetName={presetName}
          onPresetNameChange={setPresetName}
          savingPreset={savingPreset}
          canSave={selectedIds.length > 0}
          presetMsg={presetMsg}
          onApplyPreset={handleApplyPreset}
          onDeletePreset={(preset) => void handleDeletePreset(preset)}
          onSavePreset={() => void handleSavePreset()}
        />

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
                      <RulesetBadge
                        rulesetSlug={char.rulesetSlug}
                        isHardcore={char.isHardcore}
                        hcStatus={char.hcStatus}
                        showHardcoreStatus={char.isHardcore && char.hcStatus === "fallen"}
                        className="px-1.5"
                      />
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

          <CompareChartsGrid
            dataset={dataset}
            cohort={cohort}
            showCohortMedian={showCohortMedian}
            onToggleCohortMedian={() => setShowCohortMedian((prev) => !prev)}
            cohortOverlayActive={cohortOverlayActive}
          />

          <CompareLedgerTable summaries={dataset.summaries} />
        </div>
      )}
    </main>
  );
}
