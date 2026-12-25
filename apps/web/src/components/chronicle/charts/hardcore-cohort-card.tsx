"use client";

import { Shield } from "lucide-react";
import type { HardcoreSurvivalBenchmark } from "@/lib/chronicle/benchmarks";

interface HardcoreCohortCardProps {
  benchmark: HardcoreSurvivalBenchmark;
}

export function HardcoreCohortCard({ benchmark }: HardcoreCohortCardProps) {
  return (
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
              {benchmark.minSampleSize})
            </p>
          </div>
        </div>

        <span className="rounded-full border border-red-800/50 bg-red-950/40 px-2.5 py-0.5 font-mono tabular-nums text-[11px] text-red-200">
          Cohort n={benchmark.sampleSize}
        </span>
      </div>

      {!benchmark.sufficient ? (
        <p className="mt-3 rounded-lg border border-dashed border-red-900/50 bg-[#0B0E14]/50 px-3 py-2.5 text-xs text-[#9AA6BD]">
          Insufficient public Hardcore cohort data ({benchmark.sampleSize}/
          {benchmark.minSampleSize} required) to display survival percentiles.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            {benchmark.characterStanding && (
              <div className="rounded-xl border border-red-900/40 bg-[#0B0E14]/65 px-3 py-2.5">
                <div className="text-[11px] text-[#9AA6BD]">Level Survival Percentile</div>
                <div className="mt-0.5 font-mono tabular-nums text-base font-bold text-[#E5B85C]">
                  {benchmark.characterStanding.levelPercentile}th pct
                </div>
              </div>
            )}
            {benchmark.characterStanding && (
              <div className="rounded-xl border border-red-900/40 bg-[#0B0E14]/65 px-3 py-2.5">
                <div className="text-[11px] text-[#9AA6BD]">/played Survival Percentile</div>
                <div className="mt-0.5 font-mono tabular-nums text-base font-bold text-[#38BDF8]">
                  {benchmark.characterStanding.playedPercentile}th pct
                </div>
              </div>
            )}
            <div className="rounded-xl border border-red-900/40 bg-[#0B0E14]/65 px-3 py-2.5">
              <div className="text-[11px] text-[#9AA6BD]">Alive vs. Fallen</div>
              <div className="mt-0.5 font-mono tabular-nums text-base font-bold text-[#F1EDE4]">
                {benchmark.aliveCount} alive ·{" "}
                <span className="text-red-300">{benchmark.fallenCount} fallen</span>
              </div>
            </div>
            <div className="rounded-xl border border-red-900/40 bg-[#0B0E14]/65 px-3 py-2.5">
              <div className="text-[11px] text-[#9AA6BD]">Median Fallen Level</div>
              <div className="mt-0.5 font-mono tabular-nums text-base font-bold text-red-200">
                {benchmark.medianFallenLevel !== null
                  ? `Level ${benchmark.medianFallenLevel}`
                  : "n < 5 fallen"}
              </div>
            </div>
          </div>

          {benchmark.milestones.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
              <span className="text-[#9AA6BD]">Cohort Reach Rates:</span>
              {benchmark.milestones.map((m) => (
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
  );
}
