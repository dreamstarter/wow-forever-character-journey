"use client";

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
import { Coins, Gauge } from "lucide-react";
import { DARK_CHART_TOOLTIP_STYLE } from "@/components/ui/chart-theme";
import type { LevelingCohortBenchmark } from "@/lib/chronicle/benchmarks";
import {
  COHORT_MEDIAN_SERIES_KEY,
  type ComparisonDataset,
} from "@/lib/chronicle/compare";
import { formatClassName } from "@/lib/format/wow";

interface CompareChartsGridProps {
  dataset: ComparisonDataset;
  cohort: LevelingCohortBenchmark | null;
  showCohortMedian: boolean;
  onToggleCohortMedian: () => void;
  cohortOverlayActive: boolean;
}

export function CompareChartsGrid({
  dataset,
  cohort,
  showCohortMedian,
  onToggleCohortMedian,
  cohortOverlayActive,
}: CompareChartsGridProps) {
  return (
    <section className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 pb-8">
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

          {cohort &&
            (cohort.sufficient && cohort.curve.length > 0 ? (
              <button
                type="button"
                aria-pressed={showCohortMedian}
                onClick={onToggleCohortMedian}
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
            ))}
        </div>

        {dataset.levelingOverlay.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
            Selected characters have no level-up or timed snapshot points yet.
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={dataset.levelingOverlay}
                margin={{ top: 8, right: 12, left: 0, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="level"
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                  label={{
                    value: "Level",
                    position: "insideBottomRight",
                    offset: -4,
                    fill: "#94a3b8",
                    fontSize: 11,
                  }}
                />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} unit="h" />
                <Tooltip contentStyle={DARK_CHART_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "12px" }} />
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

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 pb-8">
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
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={dataset.goldOverlay}
                margin={{ top: 8, right: 12, left: 0, bottom: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="level"
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                  label={{
                    value: "Level",
                    position: "insideBottomRight",
                    offset: -4,
                    fill: "#94a3b8",
                    fontSize: 11,
                  }}
                />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} unit="g" />
                <Tooltip contentStyle={DARK_CHART_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "12px" }} />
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
  );
}
