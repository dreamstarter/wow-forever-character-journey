"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Coins } from "lucide-react";
import { ChartTooltipFrame } from "@/components/ui/chart-theme";
import type { ChronicleAnalytics, GoldPoint } from "@/lib/chronicle/analytics";
import { formatCopperText } from "@/lib/format/wow";

function GoldTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: GoldPoint }>;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  const isPositiveDelta = point.deltaCopper >= 0;
  const deltaPrefix = isPositiveDelta ? "+" : "-";

  return (
    <ChartTooltipFrame className="text-[#F1EDE4]">
      <div className="flex items-center justify-between gap-4 border-b border-[#263044] pb-1">
        <span className="font-medium text-[#F1EDE4]">{point.dateLabel}</span>
        <span className="font-mono text-[#9AA6BD]">Lvl {point.level}</span>
      </div>
      <div className="mt-1.5 space-y-1 font-mono tabular-nums">
        <div className="font-semibold text-[#E5B85C]">
          {formatCopperText(point.moneyCopper)}
        </div>
        {point.deltaCopper !== 0 && (
          <div className={isPositiveDelta ? "text-emerald-400" : "text-rose-400"}>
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
    </ChartTooltipFrame>
  );
}

interface GoldEconomyChartProps {
  goldCurve: ChronicleAnalytics["goldCurve"];
  goldRates: ChronicleAnalytics["goldRates"];
}

export function GoldEconomyChart({ goldCurve, goldRates }: GoldEconomyChartProps) {
  const goldCallouts = useMemo(
    () => goldCurve.filter((point) => Boolean(point.callout)),
    [goldCurve],
  );

  return (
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
              {goldRates.earnedGoldPerHour !== null
                ? `${goldRates.earnedGoldPerHour.toFixed(1)}g/hr`
                : "n/a"}
            </strong>
          </span>
          <span className="rounded-lg border border-[#263044] bg-[#0B0E14]/75 px-2.5 py-1 text-[#9AA6BD]">
            Net:{" "}
            <strong
              className={
                goldRates.netGoldPerHour !== null && goldRates.netGoldPerHour >= 0
                  ? "text-[#E5B85C]"
                  : "text-rose-400"
              }
            >
              {goldRates.netGoldPerHour !== null
                ? `${goldRates.netGoldPerHour >= 0 ? "+" : ""}${goldRates.netGoldPerHour.toFixed(1)}g/hr`
                : "n/a"}
            </strong>
          </span>
          <span className="rounded-lg border border-[#263044] bg-[#0B0E14]/75 px-2.5 py-1 text-[#9AA6BD]">
            Window: <strong className="text-[#F1EDE4]">{goldRates.trackedPlayedHours}h</strong>
          </span>
        </div>
      </div>

      {goldCurve.length === 0 ? (
        <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-[#263044] bg-[#0B0E14]/50 text-xs text-[#9AA6BD]">
          No copper balance samples recorded yet.
        </div>
      ) : (
        <>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart
                data={goldCurve}
                margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="goldAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E5B85C" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#E5B85C" stopOpacity={0.02} />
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
                    <span className="font-mono text-[#9AA6BD]">{pt.dateLabel}</span>
                    <span>{pt.callout}</span>
                  </span>
                );
              })}
            </div>
          )}

          {goldRates.byLevelBracket.length > 0 && (
            <div className="mt-4 border-t border-[#263044]/70 pt-3">
              <div className="mb-2 text-[11px] font-medium text-[#9AA6BD]">
                Gold / Hour by Level Bracket
              </div>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {goldRates.byLevelBracket.map((b) => (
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
  );
}
