"use client";

import { AlertTriangle } from "lucide-react";
import type { ChronicleAnalytics } from "@/lib/chronicle/analytics";
import type { ChronicleBenchmarks } from "@/lib/chronicle/benchmarks";
import { GoldEconomyChart } from "./charts/gold-economy-chart";
import { HardcoreCohortCard } from "./charts/hardcore-cohort-card";
import { LevelingVelocityChart } from "./charts/leveling-velocity-chart";
import { ZoneExposureChart } from "./charts/zone-exposure-chart";

interface VelocityChartsProps {
  analytics: ChronicleAnalytics;
  benchmarks?: ChronicleBenchmarks;
  isHardcore?: boolean;
}

export function VelocityCharts({
  analytics,
  benchmarks,
  isHardcore = false,
}: VelocityChartsProps) {
  return (
    <div className="space-y-6">
      {analytics.dataQuality.hasSparsePlayed && analytics.dataQuality.note && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-700/50 bg-amber-950/25 px-4 py-3 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>{analytics.dataQuality.note}</span>
        </div>
      )}

      {isHardcore && benchmarks?.hardcoreSurvival && (
        <HardcoreCohortCard benchmark={benchmarks.hardcoreSurvival} />
      )}

      <LevelingVelocityChart
        levelingCurve={analytics.levelingCurve}
        cohort={benchmarks?.levelingCohort}
      />

      <GoldEconomyChart
        goldCurve={analytics.goldCurve}
        goldRates={analytics.goldRates}
      />

      <ZoneExposureChart
        zoneBreakdown={analytics.zoneBreakdown}
        deathExposure={analytics.deathExposure}
        zoneLethality={benchmarks?.zoneLethality}
      />
    </div>
  );
}
