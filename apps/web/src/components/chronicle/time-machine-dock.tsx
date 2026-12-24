"use client";

import { ChevronLeft, ChevronRight, History, Pause, Play, Shield } from "lucide-react";
import { resolveSnapshotMoneyCopper } from "@/lib/chronicle/snapshot-fallback";
import type { ChronicleSnapshotDto } from "@/lib/chronicle/types";
import { formatCopperText, formatPlayed } from "@/lib/format/wow";

export type ScrubMode = "level" | "date" | "played";

interface TimeMachineDockProps {
  snapshots: ChronicleSnapshotDto[];
  characterMoneyCopper?: number;
  activeIndex: number;
  onChangeIndex: (idx: number) => void;
  scrubMode: ScrubMode;
  onChangeMode: (mode: ScrubMode) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  playbackSpeed: 1 | 2 | 5;
  onChangeSpeed: (speed: 1 | 2 | 5) => void;
  onOpenPaperDoll: () => void;
}

export function TimeMachineDock({
  snapshots,
  characterMoneyCopper = 0,
  activeIndex,
  onChangeIndex,
  scrubMode,
  onChangeMode,
  isPlaying,
  onTogglePlay,
  playbackSpeed,
  onChangeSpeed,
  onOpenPaperDoll,
}: TimeMachineDockProps) {
  if (snapshots.length === 0) {
    return null;
  }

  const maxIndex = snapshots.length - 1;
  const safeIndex = Math.min(Math.max(activeIndex, 0), maxIndex);
  const current = snapshots[safeIndex]!;

  const maxLevel = snapshots.reduce((m, s) => Math.max(m, s.level), 60);

  function formatScrubberBadge() {
    if (scrubMode === "level") {
      return `Lv ${current.level} / ${Math.max(60, maxLevel)}`;
    }
    if (scrubMode === "played") {
      return current.playedSeconds !== null
        ? `${formatPlayed(current.playedSeconds)} /played`
        : `Level ${current.level}`;
    }
    return new Date(current.capturedAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  return (
    <div className="sticky bottom-0 z-40 border-t border-[var(--border-brass)]/65 bg-[#101520]/94 px-4 py-2 shadow-[0_-10px_28px_rgba(0,0,0,0.62)] backdrop-blur-md sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-1.5 lg:flex-row lg:items-center lg:gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 lg:contents">
          {/* Play/Pause + Speed + Mode */}
          <div className="flex items-center gap-1.5 lg:order-1 lg:shrink-0">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? "Pause Time Machine" : "Play Time Machine"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{isPlaying ? "Pause" : "Replay"}</span>
            </button>

            <div className="hidden items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px] sm:inline-flex">
              {([1, 2, 5] as const).map((speed) => (
                <button
                  key={speed}
                  type="button"
                  onClick={() => onChangeSpeed(speed)}
                  className={`rounded px-1.5 py-0.5 font-mono-tabular transition ${
                    playbackSpeed === speed
                      ? "bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px]">
              {(
                [
                  { key: "level", label: "Level" },
                  { key: "date", label: "Date" },
                  { key: "played", label: "/played" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.key}
                  type="button"
                  onClick={() => onChangeMode(mode.key)}
                  className={`rounded px-2 py-0.5 font-medium transition ${
                    scrubMode === mode.key
                      ? "bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Snapshot Readout & Paper-Doll Button */}
          <div className="flex items-center gap-2.5 text-xs lg:order-3 lg:shrink-0">
            <span className="inline-flex max-w-[260px] items-center gap-1.5 font-mono-tabular text-[var(--text-primary)] lg:max-w-[320px] xl:max-w-[380px]">
              <History className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />
              <strong suppressHydrationWarning className="shrink-0">
                {formatScrubberBadge()}
              </strong>
              <span className="max-w-[140px] truncate text-[var(--text-secondary)] xl:max-w-[180px]">
                • {current.zoneName ?? current.instanceName ?? "Azeroth"}
              </span>
              {current.moneyCopper !== null && (
                <span className="hidden shrink-0 text-amber-200 xl:inline">
                  •{" "}
                  {formatCopperText(
                    resolveSnapshotMoneyCopper(current, null, characterMoneyCopper),
                  )}
                </span>
              )}
            </span>

            <button
              type="button"
              onClick={onOpenPaperDoll}
              aria-label="Open Paper-Doll"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)] hover:text-[var(--accent-gold)]"
            >
              <Shield className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              <span className="hidden sm:inline">Paper-Doll</span>
            </button>
          </div>
        </div>

        {/* Scrubber Slider */}
        <div className="flex items-center gap-2 lg:order-2 lg:flex-1">
          <button
            type="button"
            disabled={safeIndex <= 0}
            onClick={() => onChangeIndex(Math.max(0, safeIndex - 1))}
            aria-label="Previous snapshot"
            className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <div className="relative flex flex-1 flex-col gap-1">
            <input
              type="range"
              min={0}
              max={maxIndex}
              value={safeIndex}
              onChange={(e) => onChangeIndex(Number(e.target.value))}
              aria-label="Time Machine Snapshot Scrubber"
              className="h-1.5 w-full cursor-pointer accent-[#e5b85c]"
            />
            {scrubMode === "level" && (
              <div className="flex justify-between px-0.5 text-[9px] font-mono-tabular text-[var(--text-secondary)]/75">
                {[1, 10, 20, 30, 40, 50, 60].map((lvl) => (
                  <span key={lvl}>{lvl}</span>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={safeIndex >= maxIndex}
            onClick={() => onChangeIndex(Math.min(maxIndex, safeIndex + 1))}
            aria-label="Next snapshot"
            className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <span className="hidden w-11 text-right font-mono-tabular text-[11px] text-[var(--text-secondary)] sm:inline">
            {safeIndex + 1}/{snapshots.length}
          </span>
        </div>
      </div>
    </div>
  );
}
