"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Clock,
  Coins,
  Compass,
  Shield,
  Skull,
  TrendingUp,
} from "lucide-react";
import type {
  ChronicleAnalytics,
  GoldPoint,
  ZoneBreakdownEntry,
} from "@/lib/chronicle/analytics";
import type { ChronicleBenchmarks } from "@/lib/chronicle/benchmarks";
import { formatCopperText } from "@/lib/format/wow";

interface VelocityChartsProps {
  analytics: ChronicleAnalytics;
  benchmarks?: ChronicleBenchmarks;
  isHardcore?: boolean;
}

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

interface CustomTooltipPayloadItem<T> {
  payload?: T;
}

interface CustomTooltipProps<T> {
  active?: boolean;
  payload?: ReadonlyArray<CustomTooltipPayloadItem<T>>;
}

function LevelingTooltip({
  active,
  payload,
}: CustomTooltipProps<MergedLevelingDatum>) {
  const point = payload?.[0]?.payload;
  if (!active || !point) {
    return null;
  }

  return (
    <div className="rounded-lg border border-[#263044] bg-[#0B0E14]/95 px-3 py-2 text-xs text-[#F1EDE4] shadow-xl">
      <div className="flex items-center justify-between gap-4 border-b border-[#263044] pb-1">
        <span className="font-semibold text-[#E5B85C]">
          Level {point.level}
        </span>
        {point.zone && <span className="text-[#9AA6BD]">{point.zone}</span>}
      </div>
      <div className="mt-1.5 space-y-0.5 font-mono tabular-nums">
        {point.playedHours !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-[#9AA6BD]">Cumulative:</span>
            <span className="text-[#38BDF8]">
              {point.playedHours.toFixed(2)}h
            </span>
          </div>
        )}
        {point.deltaHours !== undefined && (
          <div className="flex justify-between gap-4">
            <span className="text-[#9AA6BD]">Level Delta:</span>
            <span className="text-[#E5B85C]">
              +{point.deltaHours.toFixed(2)}h
            </span>
          </div>
        )}
        {point.cohortMedianHours !== undefined && (
          <div className="flex justify-between gap-4 border-t border-[#263044]/60 pt-1">
            <span className="text-purple-300">
              Cohort Median (n={point.cohortSampleSize ?? "?"}):
            </span>
            <span className="text-purple-200">
              {point.cohortMedianHours.toFixed(2)}h
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function GoldTooltip({ active, payload }: CustomTooltipProps<GoldPoint>) {
  const point = payload?.[0]?.payload;
  if (!active || !point) {
    return null;
  }

  const isPositiveDelta = point.deltaCopper >= 0;
  const deltaPrefix = isPositiveDelta ? "+" : "-";

  return (
    <div className="rounded-lg border border-[#263044] bg-[#0B0E14]/95 px-3 py-2 text-xs text-[#F1EDE4] shadow-xl">
      <div className="flex items-center justify-between gap-4 border-b border-[#263044] pb-1">
        <span className="font-medium text-[#F1EDE4]">{point.dateLabel}</span>
        <span className="font-mono text-[#9AA6BD]">Lvl {point.level}</span>
      </div>
      <div className="mt-1.5 space-y-1 font-mono tabular-nums">
        <div className="font-semibold text-[#E5B85C]">
          {formatCopperText(point.moneyCopper)}
        </div>
        {point.deltaCopper !== 0 && (
          <div
            className={
              isPositiveDelta ? "text-emerald-400" : "text-rose-400"
            }
          >
            {deltaPrefix}
            {formatCopperText(Math.abs(point.deltaCopper))}
          </div>
        )}
      </div>
      {point.callout && (
        <div
          className={`mt-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
            point.callout.startsWith("Windfall")
              ? "border border-[#E5B85C]/50 bg-[#E5B85C]/15 text-[#E5B85C]"
              : "border border-rose-500/50 bg-rose-500/15 text-rose-300"
          }`}
        >
          {point.callout}
        </div>
      )}
    </div>
  );
}

function ZoneTooltip({
  active,
  payload,
}: CustomTooltipProps<ZoneBreakdownEntry & { cohortDeathsPerVisitor?: number | null; cohortVisitors?: number }>) {
  const entry = payload?.[0]?.payload;
  if (!active || !entry) {
    return null;
  }

  return (
    <div className="rounded-lg border border-[#263044] bg-[#0B0E14]/95 px-3 py-2 text-xs text-[#F1EDE4] shadow-xl">
      <div className="font-semibold text-[#F1EDE4]">{entry.zone}</div>
      <div className="mt-1 space-y-0.5 font-mono tabular-nums text-[#9AA6BD]">
        <div>
          Dwell Time:{" "}
          <span className="text-[#38BDF8]">{entry.estimatedMinutes}m</span>{" "}
          <span className="text-[10px] text-[#64748b]">
            ({entry.timeSource === "played" ? "/played" : entry.timeSource === "mixed" ? "mixed" : "est."})
          </span>
        </div>
        <div>
          Events: <span className="text-[#F1EDE4]">{entry.eventCount}</span>
        </div>
        {entry.goldPerHour !== null && (
          <div>
            Gold / hr:{" "}
            <span className={entry.goldPerHour >= 0 ? "text-emerald-400" : "text-rose-400"}>
              {entry.goldPerHour >= 0 ? "+" : ""}
              {entry.goldPerHour.toFixed(1)}g/h
            </span>
          </div>
        )}
        {entry.deathCount > 0 && (
          <div>
            Deaths:{" "}
            <span className="text-[#EF4444]">
              {entry.deathCount} ({entry.deathsPerHour.toFixed(2)}/hr)
            </span>
          </div>
        )}
        {entry.cohortDeathsPerVisitor !== undefined && entry.cohortDeathsPerVisitor !== null && (
          <div className="border-t border-[#263044]/60 pt-1 text-purple-200">
            Public cohort: {entry.cohortDeathsPerVisitor} deaths/hero (n={entry.cohortVisitors})
          </div>
        )}
      </div>
    </div>
  );
}

function formatZoneSourceBadge(source: ZoneBreakdownEntry["timeSource"]) {
  if (source === "played") {
    return { label: "/played", cls: "border-emerald-700/40 bg-emerald-950/35 text-emerald-300" };
  }
  if (source === "mixed") {
    return { label: "mixed", cls: "border-sky-700/40 bg-sky-950/35 text-sky-300" };
  }
  return { label: "est.", cls: "border-amber-700/40 bg-amber-950/35 text-amber-300" };
}

export function VelocityCharts({
  analytics,
  benchmarks,
  isHardcore = false,
}: VelocityChartsProps) {
  const [levelingMode, setLevelingMode] =
    useState<LevelingChartMode>("cumulative");
  const [showCohortOverlay, setShowCohortOverlay] = useState(true);

  const cohort = benchmarks?.levelingCohort;
  const cohortAvailable = Boolean(cohort?.sufficient && cohort.curve.length > 0);

  const mergedLevelingData = useMemo<MergedLevelingDatum[]>(() => {
    const map = new Map<number, MergedLevelingDatum>();
    for (const pt of analytics.levelingCurve) {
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
  }, [analytics.levelingCurve, cohort, showCohortOverlay]);

  const goldCallouts = useMemo(
    () => analytics.goldCurve.filter((point) => Boolean(point.callout)),
    [analytics.goldCurve],
  );

  const enrichedZones = useMemo(() => {
    return analytics.zoneBreakdown.map((entry) => {
      const cohortZone = benchmarks?.zoneLethality.zones[entry.zone];
      return {
        ...entry,
        cohortDeathsPerVisitor: cohortZone?.sufficient
          ? cohortZone.avgDeathsPerVisitor
          : null,
        cohortVisitors: cohortZone?.visitors ?? 0,
      };
    });
  }, [analytics.zoneBreakdown, benchmarks?.zoneLethality]);

  return (
    <div className="space-y-6">
      {analytics.dataQuality.hasSparsePlayed && analytics.dataQuality.note && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-700/50 bg-amber-950/25 px-4 py-3 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>{analytics.dataQuality.note}</span>
        </div>
      )}

      {/* Hardcore Cohort Survival Percentile Panel */}
      {isHardcore && benchmarks?.hardcoreSurvival && (
        <section className="rounded-2xl border border-red-900/55 bg-gradient-to-br from-[#1a1116] via-[#131822] to-[#111520] p-4 shadow-lg sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-800/60 bg-red-950/40 text-red-400">
                <Shield className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#F1EDE4]">
                  Hardcore Cohort Survival Benchmark
                </h3>
                <p className="text-xs text-[#9AA6BD]">
                  k-anonymous comparison across public Hardcore Chronicles (minimum n=
                  {benchmarks.hardcoreSurvival.minSampleSize})
                </p>
              </div>
            </div>

            <span className="rounded-full border border-red-800/50 bg-red-950/40 px-2.5 py-0.5 font-mono tabular-nums text-[11px] text-red-200">
              Cohort n={benchmarks.hardcoreSurvival.sampleSize}
            </span>
          </div>

          {!benchmarks.hardcoreSurvival.sufficient ? (
            <p className="mt-3 rounded-lg border border-dashed border-red-900/50 bg-[#0B0E14]/50 px-3 py-2.5 text-xs text-[#9AA6BD]">
              Insufficient public Hardcore cohort data ({benchmarks.hardcoreSurvival.sampleSize}/
              {benchmarks.hardcoreSurvival.minSampleSize} required) to display survival percentiles.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-4">
                {benchmarks.hardcoreSurvival.characterStanding && (
                  <div className="rounded-xl border border-red-900/40 bg-[#0B0E14]/65 px-3 py-2.5">
                    <div className="text-[11px] text-[#9AA6BD]">Level Survival Percentile</div>
                    <div className="mt-0.5 font-mono tabular-nums text-base font-bold text-[#E5B85C]">
                      {benchmarks.hardcoreSurvival.characterStanding.levelPercentile}th pct
                    </div>
                  </div>
                )}
                {benchmarks.hardcoreSurvival.characterStanding && (
                  <div className="rounded-xl border border-red-900/40 bg-[#0B0E14]/65 px-3 py-2.5">
                    <div className="text-[11px] text-[#9AA6BD]">/played Survival Percentile</div>
                    <div className="mt-0.5 font-mono tabular-nums text-base font-bold text-[#38BDF8]">
                      {benchmarks.hardcoreSurvival.characterStanding.playedPercentile}th pct
                    </div>
                  </div>
                )}
                <div className="rounded-xl border border-red-900/40 bg-[#0B0E14]/65 px-3 py-2.5">
                  <div className="text-[11px] text-[#9AA6BD]">Alive vs. Fallen</div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-bold text-[#F1EDE4]">
                    {benchmarks.hardcoreSurvival.aliveCount} alive ·{" "}
                    <span className="text-red-300">
                      {benchmarks.hardcoreSurvival.fallenCount} fallen
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-red-900/40 bg-[#0B0E14]/65 px-3 py-2.5">
                  <div className="text-[11px] text-[#9AA6BD]">Median Fallen Level</div>
                  <div className="mt-0.5 font-mono tabular-nums text-base font-bold text-red-200">
                    {benchmarks.hardcoreSurvival.medianFallenLevel !== null
                      ? `Level ${benchmarks.hardcoreSurvival.medianFallenLevel}`
                      : "n < 5 fallen"}
                  </div>
                </div>
              </div>

              {benchmarks.hardcoreSurvival.milestones.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  <span className="text-[#9AA6BD]">Cohort Reach Rates:</span>
                  {benchmarks.hardcoreSurvival.milestones.map((m) => (
                    <span
                      key={m.level}
                      className="rounded border border-[#263044] bg-[#0B0E14]/75 px-2 py-0.5 font-mono tabular-nums text-[#F1EDE4]"
                    >
                      L{m.level}: <strong className="text-[#E5B85C]">{m.reachedPct}%</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Section 1: Leveling Velocity */}
      <section className="rounded-2xl border border-[#263044] bg-[#131822] p-4 shadow-lg sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#263044] bg-[#1A2130] text-[#38BDF8]">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F1EDE4]">
                Leveling Velocity
              </h3>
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

        {analytics.levelingCurve.length === 0 ? (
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
                    <linearGradient
                      id="levelingAreaFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#38BDF8"
                        stopOpacity={0.35}
                      />
                      <stop
                        offset="95%"
                        stopColor="#38BDF8"
                        stopOpacity={0.02}
                      />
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
                  data={analytics.levelingCurve}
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
                  <Bar
                    dataKey="deltaHours"
                    fill="#E5B85C"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Section 2: Gold Net-Worth (G / S / C) & Gold/Hour */}
      <section className="rounded-2xl border border-[#263044] bg-[#131822] p-4 shadow-lg sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#263044] bg-[#1A2130] text-[#E5B85C]">
              <Coins className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F1EDE4]">
                Gold Net-Worth &amp; Economy Pace
              </h3>
              <p className="text-xs text-[#9AA6BD]">
                Treasury trajectory, spend/windfall milestones, and gold/hour by level bracket
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 font-mono tabular-nums text-xs">
            <span className="rounded-lg border border-[#263044] bg-[#0B0E14]/75 px-2.5 py-1 text-[#9AA6BD]">
              Earned:{" "}
              <strong className="text-emerald-400">
                {analytics.goldRates.earnedGoldPerHour !== null
                  ? `${analytics.goldRates.earnedGoldPerHour.toFixed(1)}g/hr`
                  : "n/a"}
              </strong>
            </span>
            <span className="rounded-lg border border-[#263044] bg-[#0B0E14]/75 px-2.5 py-1 text-[#9AA6BD]">
              Net:{" "}
              <strong
                className={
                  analytics.goldRates.netGoldPerHour !== null &&
                  analytics.goldRates.netGoldPerHour >= 0
                    ? "text-[#E5B85C]"
                    : "text-rose-400"
                }
              >
                {analytics.goldRates.netGoldPerHour !== null
                  ? `${analytics.goldRates.netGoldPerHour >= 0 ? "+" : ""}${analytics.goldRates.netGoldPerHour.toFixed(1)}g/hr`
                  : "n/a"}
              </strong>
            </span>
            <span className="rounded-lg border border-[#263044] bg-[#0B0E14]/75 px-2.5 py-1 text-[#9AA6BD]">
              Window: <strong className="text-[#F1EDE4]">{analytics.goldRates.trackedPlayedHours}h</strong>
            </span>
          </div>
        </div>

        {analytics.goldCurve.length === 0 ? (
          <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-[#263044] bg-[#0B0E14]/50 text-xs text-[#9AA6BD]">
            No copper balance samples recorded yet.
          </div>
        ) : (
          <>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={analytics.goldCurve}
                  margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="goldAreaFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#E5B85C"
                        stopOpacity={0.35}
                      />
                      <stop
                        offset="95%"
                        stopColor="#E5B85C"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#263044" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="dateLabel"
                    stroke="#9AA6BD"
                    tick={{ fill: "#9AA6BD", fontSize: 11 }}
                  />
                  <YAxis
                    stroke="#9AA6BD"
                    tick={{ fill: "#9AA6BD", fontSize: 11 }}
                    tickFormatter={(val: number | string) => `${val}g`}
                  />
                  <Tooltip content={<GoldTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="goldValue"
                    stroke="#E5B85C"
                    strokeWidth={2}
                    fill="url(#goldAreaFill)"
                    activeDot={{ r: 5, fill: "#E5B85C", stroke: "#0B0E14" }}
                  />
                  {goldCallouts.map((pt) => {
                    const isWindfall = pt.callout?.startsWith("Windfall");
                    return (
                      <ReferenceDot
                        key={`${pt.ts}-${pt.moneyCopper}`}
                        x={pt.dateLabel}
                        y={pt.goldValue}
                        r={5}
                        fill={isWindfall ? "#E5B85C" : "#FB7185"}
                        stroke="#0B0E14"
                        strokeWidth={2}
                      />
                    );
                  })}
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {goldCallouts.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-[#263044]/70 pt-3">
                {goldCallouts.map((pt) => {
                  const isWindfall = pt.callout?.startsWith("Windfall");
                  return (
                    <span
                      key={`badge-${pt.ts}-${pt.moneyCopper}`}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                        isWindfall
                          ? "border-[#E5B85C]/45 bg-[#E5B85C]/10 text-[#E5B85C]"
                          : "border-rose-500/45 bg-rose-500/10 text-rose-300"
                      }`}
                    >
                      <span className="font-mono text-[#9AA6BD]">
                        {pt.dateLabel}
                      </span>
                      <span>{pt.callout}</span>
                    </span>
                  );
                })}
              </div>
            )}

            {analytics.goldRates.byLevelBracket.length > 0 && (
              <div className="mt-4 border-t border-[#263044]/70 pt-3">
                <div className="mb-2 text-[11px] font-medium text-[#9AA6BD]">
                  Gold / Hour by Level Bracket
                </div>
                <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {analytics.goldRates.byLevelBracket.map((b) => (
                    <div
                      key={b.bracketKey}
                      className="rounded-lg border border-[#263044] bg-[#0B0E14]/65 px-2.5 py-2 text-[11px]"
                    >
                      <div className="font-semibold text-[#F1EDE4]">{b.label}</div>
                      <div className="mt-1 font-mono tabular-nums text-[#E5B85C]">
                        {b.earnedGoldPerHour !== null
                          ? `${b.earnedGoldPerHour.toFixed(1)}g/hr earned`
                          : "Span < 15m"}
                      </div>
                      <div className="font-mono tabular-nums text-[10px] text-[#9AA6BD]">
                        Net {b.netGold >= 0 ? "+" : ""}
                        {b.netGold.toFixed(1)}g · {b.playedHours}h
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Section 3: Zone Dwell Time & Death Exposure */}
      <section className="rounded-2xl border border-[#263044] bg-[#131822] p-4 shadow-lg sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#263044] bg-[#1A2130] text-[#38BDF8]">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F1EDE4]">
                Zone Dwell Time &amp; Death Exposure
              </h3>
              <p className="text-xs text-[#9AA6BD]">
                Prioritizes `/played` deltas between zone changes (falls back to bounded timestamps when sparse)
              </p>
            </div>
          </div>

          {analytics.deathExposure.totalDeaths > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-800/50 bg-red-950/35 px-2.5 py-1 font-mono tabular-nums text-xs text-red-200">
              <Skull className="h-3.5 w-3.5 text-red-400" />
              {analytics.deathExposure.totalDeaths} death
              {analytics.deathExposure.totalDeaths > 1 ? "s" : ""}
              {analytics.deathExposure.overallDeathsPerHour !== null
                ? ` · ${analytics.deathExposure.overallDeathsPerHour.toFixed(2)}/hr`
                : ""}
            </span>
          )}
        </div>

        {analytics.zoneBreakdown.length === 0 ? (
          <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-[#263044] bg-[#0B0E14]/50 text-xs text-[#9AA6BD]">
            No zone breadcrumbs recorded yet.
          </div>
        ) : (
          <>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={enrichedZones}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                >
                  <CartesianGrid stroke="#263044" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    stroke="#9AA6BD"
                    tick={{ fill: "#9AA6BD", fontSize: 11 }}
                    tickFormatter={(val: number | string) => `${val}m`}
                  />
                  <YAxis
                    type="category"
                    dataKey="zone"
                    width={130}
                    stroke="#9AA6BD"
                    tick={{ fill: "#F1EDE4", fontSize: 11 }}
                  />
                  <Tooltip content={<ZoneTooltip />} />
                  <Bar
                    dataKey="estimatedMinutes"
                    fill="#38BDF8"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 border-t border-[#263044]/70 pt-3">
              {enrichedZones.map((entry) => {
                const badge = formatZoneSourceBadge(entry.timeSource);
                return (
                  <div
                    key={entry.zone}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#263044] bg-[#1A2130]/75 px-2.5 py-1 text-xs"
                  >
                    <span className="font-medium text-[#F1EDE4]">
                      {entry.zone}
                    </span>
                    <span className="font-mono tabular-nums text-[#9AA6BD]">
                      {entry.estimatedMinutes}m · {entry.eventCount}ev
                    </span>
                    <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${badge.cls}`}>
                      {badge.label}
                    </span>
                    {entry.goldPerHour !== null && entry.goldPerHour !== 0 && (
                      <span className="font-mono tabular-nums text-[10px] text-[#E5B85C]">
                        {entry.goldPerHour >= 0 ? "+" : ""}
                        {entry.goldPerHour.toFixed(1)}g/h
                      </span>
                    )}
                    {entry.deathCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#EF4444]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#EF4444]">
                        <Skull className="h-3 w-3" />
                        {entry.deathCount} ({entry.deathsPerHour.toFixed(1)}/h)
                      </span>
                    )}
                    {entry.cohortDeathsPerVisitor !== null && (
                      <span className="font-mono tabular-nums text-[10px] text-purple-300">
                        cohort {entry.cohortDeathsPerVisitor}/hero (n={entry.cohortVisitors})
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {analytics.deathExposure.totalDeaths > 0 &&
              analytics.deathExposure.byLevelBracket.length > 0 && (
                <div className="mt-4 border-t border-[#263044]/70 pt-3">
                  <div className="mb-2 text-[11px] font-medium text-[#9AA6BD]">
                    Death Exposure by Level Bracket
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    {analytics.deathExposure.byLevelBracket.map((b) => (
                      <div
                        key={b.bracketKey}
                        className="rounded-lg border border-[#263044] bg-[#0B0E14]/65 px-2.5 py-2 text-[11px]"
                      >
                        <div className="font-semibold text-[#F1EDE4]">{b.label}</div>
                        <div className="mt-1 font-mono tabular-nums text-red-300">
                          {b.deathCount} death{b.deathCount === 1 ? "" : "s"}
                          {b.deathsPerHour !== null ? ` · ${b.deathsPerHour}/hr` : ""}
                        </div>
                        <div className="font-mono tabular-nums text-[10px] text-[#9AA6BD]">
                          {b.playedHours}h /played tracked
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </>
        )}
      </section>
    </div>
  );
}
