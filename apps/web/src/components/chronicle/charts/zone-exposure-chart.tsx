"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Compass, Skull } from "lucide-react";
import { ChartTooltipFrame } from "@/components/ui/chart-theme";
import type { ChronicleAnalytics, ZoneBreakdownEntry } from "@/lib/chronicle/analytics";
import type { ZoneLethalityBenchmark } from "@/lib/chronicle/benchmarks";

type EnrichedZoneEntry = ZoneBreakdownEntry & {
  cohortDeathsPerVisitor?: number | null;
  cohortVisitors?: number;
};

function ZoneTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: EnrichedZoneEntry }>;
}) {
  const entry = payload?.[0]?.payload;
  if (!active || !entry) return null;

  return (
    <ChartTooltipFrame className="text-[#F1EDE4]">
      <div className="font-semibold text-[#F1EDE4]">{entry.zone}</div>
      <div className="mt-1 space-y-0.5 font-mono tabular-nums text-[#9AA6BD]">
        <div>
          Dwell Time: <span className="text-[#38BDF8]">{entry.estimatedMinutes}m</span>{" "}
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
    </ChartTooltipFrame>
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

interface ZoneExposureChartProps {
  zoneBreakdown: ChronicleAnalytics["zoneBreakdown"];
  deathExposure: ChronicleAnalytics["deathExposure"];
  zoneLethality?: ZoneLethalityBenchmark;
}

export function ZoneExposureChart({
  zoneBreakdown,
  deathExposure,
  zoneLethality,
}: ZoneExposureChartProps) {
  const enrichedZones = useMemo(() => {
    return zoneBreakdown.map((entry) => {
      const cohortZone = zoneLethality?.zones[entry.zone];
      return {
        ...entry,
        cohortDeathsPerVisitor: cohortZone?.sufficient ? cohortZone.avgDeathsPerVisitor : null,
        cohortVisitors: cohortZone?.visitors ?? 0,
      };
    });
  }, [zoneBreakdown, zoneLethality]);

  return (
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

        {deathExposure.totalDeaths > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-800/50 bg-red-950/35 px-2.5 py-1 font-mono tabular-nums text-xs text-red-200">
            <Skull className="h-3.5 w-3.5 text-red-400" />
            {deathExposure.totalDeaths} death{deathExposure.totalDeaths > 1 ? "s" : ""}
            {deathExposure.overallDeathsPerHour !== null
              ? ` · ${deathExposure.overallDeathsPerHour.toFixed(2)}/hr`
              : ""}
          </span>
        )}
      </div>

      {zoneBreakdown.length === 0 ? (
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
                <Bar dataKey="estimatedMinutes" fill="#38BDF8" radius={[0, 4, 4, 0]} />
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
                  <span className="font-medium text-[#F1EDE4]">{entry.zone}</span>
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

          {deathExposure.totalDeaths > 0 && deathExposure.byLevelBracket.length > 0 && (
            <div className="mt-4 border-t border-[#263044]/70 pt-3">
              <div className="mb-2 text-[11px] font-medium text-[#9AA6BD]">
                Death Exposure by Level Bracket
              </div>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {deathExposure.byLevelBracket.map((b) => (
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
  );
}
