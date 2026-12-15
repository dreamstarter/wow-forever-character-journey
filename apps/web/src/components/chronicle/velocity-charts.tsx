"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Clock, Coins, Compass, Skull } from "lucide-react";
import type {
  ChronicleAnalytics,
  GoldPoint,
  LevelingPoint,
  ZoneBreakdownEntry,
} from "@/lib/chronicle/analytics";
import { formatCopperText } from "@/lib/format/wow";

interface VelocityChartsProps {
  analytics: ChronicleAnalytics;
}

type LevelingChartMode = "cumulative" | "delta";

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
}: CustomTooltipProps<LevelingPoint>) {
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
        <span className="text-[#9AA6BD]">{point.zone}</span>
      </div>
      <div className="mt-1.5 space-y-0.5 font-mono tabular-nums">
        <div className="flex justify-between gap-4">
          <span className="text-[#9AA6BD]">Cumulative:</span>
          <span className="text-[#38BDF8]">
            {point.playedHours.toFixed(2)}h
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#9AA6BD]">Level Delta:</span>
          <span className="text-[#E5B85C]">
            +{point.deltaHours.toFixed(2)}h
          </span>
        </div>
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
}: CustomTooltipProps<ZoneBreakdownEntry>) {
  const entry = payload?.[0]?.payload;
  if (!active || !entry) {
    return null;
  }

  return (
    <div className="rounded-lg border border-[#263044] bg-[#0B0E14]/95 px-3 py-2 text-xs text-[#F1EDE4] shadow-xl">
      <div className="font-semibold text-[#F1EDE4]">{entry.zone}</div>
      <div className="mt-1 space-y-0.5 font-mono tabular-nums text-[#9AA6BD]">
        <div>
          Est. Time:{" "}
          <span className="text-[#38BDF8]">{entry.estimatedMinutes}m</span>
        </div>
        <div>
          Events: <span className="text-[#F1EDE4]">{entry.eventCount}</span>
        </div>
        {entry.deathCount > 0 && (
          <div>
            Deaths:{" "}
            <span className="text-[#EF4444]">{entry.deathCount}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function VelocityCharts({ analytics }: VelocityChartsProps) {
  const [levelingMode, setLevelingMode] =
    useState<LevelingChartMode>("cumulative");

  const goldCallouts = useMemo(
    () => analytics.goldCurve.filter((point) => Boolean(point.callout)),
    [analytics.goldCurve],
  );

  return (
    <div className="space-y-6">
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

        {analytics.levelingCurve.length === 0 ? (
          <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-[#263044] bg-[#0B0E14]/50 text-xs text-[#9AA6BD]">
            No `/played` level-up data recorded yet.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              {levelingMode === "cumulative" ? (
                <AreaChart
                  data={analytics.levelingCurve}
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
                    activeDot={{ r: 5, fill: "#38BDF8", stroke: "#0B0E14" }}
                  />
                </AreaChart>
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

      {/* Section 2: Gold Net-Worth (G / S / C) */}
      <section className="rounded-2xl border border-[#263044] bg-[#131822] p-4 shadow-lg sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#263044] bg-[#1A2130] text-[#E5B85C]">
            <Coins className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#F1EDE4]">
              Gold Net-Worth (G / S / C)
            </h3>
            <p className="text-xs text-[#9AA6BD]">
              Balance trajectory with major spend and windfall milestones
            </p>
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
          </>
        )}
      </section>

      {/* Section 3: Zone Activity & Death Hotspots */}
      <section className="rounded-2xl border border-[#263044] bg-[#131822] p-4 shadow-lg sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#263044] bg-[#1A2130] text-[#38BDF8]">
            <Compass className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#F1EDE4]">
              Zone Activity &amp; Death Hotspots
            </h3>
            <p className="text-xs text-[#9AA6BD]">
              Top zones by estimated time spent and recorded deaths
            </p>
          </div>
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
                  data={analytics.zoneBreakdown}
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
              {analytics.zoneBreakdown.map((entry) => (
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
                  {entry.deathCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded bg-[#EF4444]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#EF4444]">
                      <Skull className="h-3 w-3" />
                      {entry.deathCount}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
