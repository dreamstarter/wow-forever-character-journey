import type { Metadata } from "next";
import { CombatLogAnalyzerClient } from "@/components/combat-logs/combat-log-analyzer-client";

export const metadata: Metadata = {
  title: "Combat Log Analyzer — Hearth and Trail",
  description:
    "100% local in-browser streaming WoWCombatLog.txt analyzer for boss DPS/HPS timelines and Hardcore death recaps.",
};

export default function CombatLogsPage() {
  return <CombatLogAnalyzerClient />;
}
