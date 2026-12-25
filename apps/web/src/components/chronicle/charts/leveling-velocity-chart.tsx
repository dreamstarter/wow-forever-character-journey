"use client";

import { useMemo, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Clock, TrendingUp } from "lucide-react";
import { ChartTooltipFrame } from "@/components/ui/chart-theme";
import type { ChronicleAnalytics } from "@/lib/chronicle/analytics";
import type { LevelingCohortBenchmark } from "@/lib/chronicle/benchmarks";

type LevelingChartMode = "cumulative" | "delta";

interface MergedLevelingDatum {
  level: number;
  playedHours?: number;
  deltaHours?: number;
  zone?: string;
  occurredAt?: string;
  cohortMedianHours?: number;
  cohortSampleSize?: number;
}

function LevelingTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: MergedLevelingDatum }>;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <ChartTooltipFrame className="text-[#F1EDE4]">
      <div className="flex items-center justify-between gap-4 border-b border-[#263044] pb-1">
        <span className="font-semibold text-[#E5B85C]">Level {point.level}</span>
        {point.zone && <span className="text-[#9AA6BD]">{point.zone}</span>}
      </div>
      <div className="mt-1.5 space-y-0.5 font-mono tabular-nums">
        {point.playedHours !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-[#9AA6BD]">Cumulative:</span>
            <span className="text-[#38BDF8]">{point.playedHours.toFixed(2)}h</span>
          </div>
        )}
        {point.deltaHours !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-[#9AA6BD]">Level Delta:</span>
            <span className="text-[#E5B85C]">+{point.deltaHours.toFixed(2)}h</span>
          </div>
        )}
        {point.cohortMedianHours !== undefined && (
          <div className="flex justify-between gap-4 border-t border-[#263044]/60 pt-1">
            <span className="text-purple-300">
              Cohort Median (n={point.cohortSampleSize ?? "?"}):
            </span>
            <span className="text-purple-200">{point.cohortMedianHours.toFixed(2)}h</span>
          </div>
        )}
      </div>
    </ChartTooltipFrame>
  );
}

interface LevelingVelocityChartProps {
  levelingCurve: ChronicleAnalytics["levelingCurve"];
  cohort?: LevelingCohortBenchmark;
}

export function LevelingVelocityChart({ levelingCurve, cohort }: LevelingVelocityChartProps) {
  const [levelingMode, setLevelingMode] = useState<LevelingChartMode>("cumulative");
  const [showCohortOverlay, setShowCohortOverlay] = useState(true);
  const cohortAvailable = Boolean(cohort?.sufficient && cohort.curve.length > 0);

  const mergedLevelingData = useMemo<MergedLevelingDatum[]>(() => {
    const map = new Map<number, MergedLevelingDatum>();
    for (const pt of levelingCurve) {
      map.set(pt.level, {
        level: pt.level,
        playedHours: pt.playedHours,
        deltaHours: pt.deltaHours,
        zone: pt.zone,
        occurredAt: pt.occurredAt,
      });
    }
    if (showCohortOverlay && cohort?.sufficient) {
      for (const cpt of cohort.curve) {
        const existing = map.get(cpt.level);
        if (existing) {
          existing.cohortMedianHours = cpt.medianHours;
          existing.cohortSampleSize = cpt.sampleSize;
        } else {
          map.set(cpt.level, {
            level: cpt.level,
            cohortMedianHours: cpt.medianHours,
            cohortSampleSize: cpt.sampleSize,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.level - b.level);
  }, [levelingCurve, cohort, showCohortOverlay]);

  return (
    <section className="rounded-2xl border border-[#263044] bg-[#131822] p-4 shadow-lg sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#263044] bg-[#1A2130] text-[#38BDF8]">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#F1EDE4]">Leveling Velocity</h3>
            <p className="text-xs text-[#9AA6BD]">
              Time invested per character level from addon `/played` anchors
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cohort && !cohort.sufficient && (
            <span className="rounded-lg border border-[#263044] bg-[#0B0E14]/70 px-2.5 py-1 font-mono tabular-nums text-[11px] text-[#9AA6BD]">
              Cohort pace: n={cohort.sampleSize}/{cohort.minSampleSize} min
            </span>
          )}

          {cohortAvailable && levelingMode === "cumulative" && (
            <button
              type="button"
              aria-pressed={showCohortOverlay}
              onClick={() => setShowCohortOverlay((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                showCohortOverlay
                  ? "border-purple-500/60 bg-purple-950/35 text-purple-200"
                  : "border-[#263044] bg-[#0B0E14] text-[#9AA6BD] hover:text-[#F1EDE4]"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              {cohort?.scopeLabel} Median (n={cohort?.sampleSize})
            </button>
          )}

          <div
            role="group"
            aria-label="Leveling velocity chart mode"
            className="inline-flex rounded-lg border border-[#263044] bg-[#0B0E14] p-0.5"
          >
            <button
              type="button"
              aria-pressed={levelingMode === "cumulative"}
              onClick={() => setLevelingMode("cumulative")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                levelingMode === "cumulative"
                  ? "bg-[#1A2130] text-[#38BDF8] shadow-sm"
                  : "text-[#9AA6BD] hover:text-[#F1EDE4]"
              }`}
            >
              Cumulative /played
            </button>
            <button
              type="button"
              aria-pressed={levelingMode === "delta"}
              onClick={() => setLevelingMode("delta")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                levelingMode === "delta"
                  ? "bg-[#1A2130] text-[#E5B85C] shadow-sm"
                  : "text-[#9AA6BD] hover:text-[#F1EDE4]"
              }`}
            >
              Hours per Level
            </button>
          </div>
        </div>
      </div>

      {levelingCurve.length === 0 ? (
        <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-[#263044] bg-[#0B0E14]/50 text-xs text-[#9AA6BD]">
          No `/played` level-up data recorded yet.
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            {levelingMode === "cumulative" ? (
              <ComposedChart
                data={mergedLevelingData}
                margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="levelingAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#263044" strokeDasharray="3 3" />
                <XAxis
                  dataKey="level"
                  stroke="#9AA6BD"
                  tick={{ fill: "#9AA6BD", fontSize: 11 }}
                  tickFormatter={(val: number | string) => `L${val}`}
                />
                <YAxis
                  stroke="#9AA6BD"
                  tick={{ fill: "#9AA6BD", fontSize: 11 }}
                  tickFormatter={(val: number | string) => `${val}h`}
                />
                <Tooltip content={<LevelingTooltip />} />
                <Area
                  type="monotone"
                  dataKey="playedHours"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  fill="url(#levelingAreaFill)"
                  connectNulls
                  activeDot={{ r: 5, fill: "#38BDF8", stroke: "#0B0E14" }}
                />
                {showCohortOverlay && cohortAvailable && (
                  <Line
                    type="monotone"
                    dataKey="cohortMedianHours"
                    stroke="#A855F7"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={{ r: 2.5, fill: "#A855F7" }}
                    connectNulls
                  />
                )}
              </ComposedChart>
            ) : (
              <BarChart
                data={levelingCurve}
                margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid stroke="#263044" strokeDasharray="3 3" />
                <XAxis
                  dataKey="level"
                  stroke="#9AA6BD"
                  tick={{ fill: "#9AA6BD", fontSize: 11 }}
                  tickFormatter={(val: number | string) => `L${val}`}
                />
                <YAxis
                  stroke="#9AA6BD"
                  tick={{ fill: "#9AA6BD", fontSize: 11 }}
                  tickFormatter={(val: number | string) => `${val}h`}
                />
                <Tooltip content={<LevelingTooltip />} />
                <Bar dataKey="deltaHours" fill="#E5B85C" radius={[4, 4, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
