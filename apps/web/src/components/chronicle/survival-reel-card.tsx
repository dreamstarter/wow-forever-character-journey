"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Camera, HeartPulse, Lock, MapPin, ShieldAlert, Swords } from "lucide-react";
import { extractCloseCallEntries } from "@/lib/chronicle/survival-reel";
import type {
  ChronicleCloseCallSummary,
  ChronicleEventDto,
  ChronicleScreenshotDto,
} from "@/lib/chronicle/types";
import { formatShortDate } from "@/lib/format/wow";

interface SurvivalReelCardProps {
  summary?: ChronicleCloseCallSummary;
  events: ChronicleEventDto[];
  screenshots: ChronicleScreenshotDto[];
  onSelectEvent: (eventId: string) => void;
  onOpenScreenshot: (screenshotId: string) => void;
}

export function SurvivalReelCard({
  summary,
  events,
  screenshots,
  onSelectEvent,
  onOpenScreenshot,
}: SurvivalReelCardProps) {
  const topEscapes = useMemo(() => {
    if (!summary?.unlocked) return [];
    return extractCloseCallEntries(events, screenshots).slice(0, 6);
  }, [summary?.unlocked, events, screenshots]);

  if (!summary || summary.totalCount === 0) {
    return null;
  }

  if (!summary.unlocked) {
    return (
      <section
        aria-label="Brushes with Death Survival Reel"
        className="rounded-2xl border border-rose-800/55 bg-gradient-to-r from-[#1c1015] via-[#13141b] to-[#13151d] p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-700/60 bg-rose-950/60">
              <HeartPulse className="h-5 w-5 text-rose-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Survived {summary.totalCount}{" "}
                  {summary.totalCount === 1 ? "Brush" : "Brushes"} with Death
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/45 bg-amber-950/40 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-amber-200 uppercase">
                  <Lock className="h-2.5 w-2.5" />
                  Solo Pro
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Unlock your Survival Reel, exact HP% escape moments, combat-exit screenshots, and
                Survival Luck Index with Solo Pro.
              </p>
            </div>
          </div>

          <Link
            href="/pricing"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-500/65 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
          >
            Unlock Survival Reel
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Brushes with Death Survival Reel"
      className="rounded-2xl border border-rose-800/55 bg-gradient-to-br from-[#1a0f14] via-[#12151d] to-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-700/60 bg-rose-950/60">
            <HeartPulse className="h-4.5 w-4.5 text-rose-400" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Brushes with Death — Survival Reel
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Closest combat-exit escapes recorded at ≤15% health (Patch 12.0 safe).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {summary.survivalLuckIndex !== null && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/50 bg-amber-950/40 px-3 py-1 font-mono-tabular font-semibold text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
              Luck {summary.survivalLuckIndex}/100
            </span>
          )}
          {summary.lowestHpPct !== null && (
            <span className="rounded-full border border-rose-600/55 bg-rose-950/55 px-3 py-1 font-mono-tabular font-semibold text-rose-200">
              Lowest: {summary.lowestHpPct.toFixed(1)}% HP
            </span>
          )}
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1 font-mono-tabular text-[var(--text-secondary)]">
            {summary.totalCount} total
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {topEscapes.map((escape) => {
          const barWidth = Math.min(100, Math.max(4, (escape.hpPct / 15) * 100));
          return (
            <article
              key={escape.id}
              onClick={() => onSelectEvent(escape.id)}
              className="group flex cursor-pointer flex-col justify-between rounded-xl border border-rose-900/45 bg-[var(--bg-canvas)]/75 p-3.5 text-xs transition hover:border-rose-500/65"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-sm font-bold text-rose-300">
                    {escape.hpPct.toFixed(1)}% HP
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                    Lv {escape.level} • {formatShortDate(escape.occurredAt)}
                  </span>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-rose-950/80">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-red-500 to-amber-400"
                    style={{ width: `${barWidth}%` }}
                  />
                </div>

                {escape.hp !== null && escape.maxHp !== null && (
                  <div className="mt-1 font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                    {escape.hp.toLocaleString()} / {escape.maxHp.toLocaleString()} HP remaining
                  </div>
                )}

                <div className="mt-2.5 space-y-1 text-[11px]">
                  <div className="flex items-center gap-1.5 text-[var(--text-primary)]">
                    <Swords className="h-3 w-3 shrink-0 text-rose-400" />
                    <span className="truncate">{escape.targetName ?? "Unknown foe"}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <MapPin className="h-3 w-3 shrink-0 text-[var(--accent-gold)]" />
                    <span className="truncate">
                      {escape.zoneName ?? "Azeroth"}
                      {escape.coordX !== null && escape.coordY !== null
                        ? ` (${escape.coordX.toFixed(1)}, ${escape.coordY.toFixed(1)})`
                        : ""}
                    </span>
                  </div>
                </div>
              </div>

              {escape.screenshotId && escape.screenshotUrl && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenScreenshot(escape.screenshotId!);
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 self-start rounded-md border border-rose-800/60 bg-rose-950/40 px-2.5 py-1 text-[10px] font-medium text-rose-200 transition hover:bg-rose-900/50"
                >
                  <Camera className="h-3 w-3" />
                  View Escape Screenshot
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
