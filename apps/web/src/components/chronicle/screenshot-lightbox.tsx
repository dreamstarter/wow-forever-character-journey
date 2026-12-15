"use client";

import { useEffect, useMemo } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Sword,
  X,
} from "lucide-react";
import type {
  ChronicleEventDto,
  ChronicleScreenshotDto,
  ChronicleSnapshotDto,
  StaticItemDto,
} from "@/lib/chronicle/types";
import { formatPlayed, getItemQualityMeta } from "@/lib/format/wow";

interface ScreenshotLightboxProps {
  characterName: string;
  characterFallbackLevel: number;
  screenshots: ChronicleScreenshotDto[];
  events: ChronicleEventDto[];
  snapshots: ChronicleSnapshotDto[];
  staticItems: Record<number, StaticItemDto>;
  activeScreenshotId: string | null;
  onSelectScreenshot: (id: string) => void;
  onClose: () => void;
}

function formatCaptureDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) {
    return iso;
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(ms));
}

export function ScreenshotLightbox({
  characterName,
  characterFallbackLevel,
  screenshots,
  events,
  snapshots,
  staticItems,
  activeScreenshotId,
  onSelectScreenshot,
  onClose,
}: ScreenshotLightboxProps) {
  const availableScreenshots = useMemo(
    () => screenshots.filter((shot) => Boolean(shot.signedUrl)),
    [screenshots],
  );

  const activeIndex = useMemo(() => {
    if (!activeScreenshotId) {
      return -1;
    }
    return availableScreenshots.findIndex(
      (shot) => shot.id === activeScreenshotId,
    );
  }, [activeScreenshotId, availableScreenshots]);

  const activeShot =
    activeIndex >= 0 ? (availableScreenshots[activeIndex] ?? null) : null;

  useEffect(() => {
    if (!activeShot) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (availableScreenshots.length <= 1) {
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        const prevIndex =
          (activeIndex - 1 + availableScreenshots.length) %
          availableScreenshots.length;
        const prevShot = availableScreenshots[prevIndex];
        if (prevShot) {
          onSelectScreenshot(prevShot.id);
        }
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        const nextIndex = (activeIndex + 1) % availableScreenshots.length;
        const nextShot = availableScreenshots[nextIndex];
        if (nextShot) {
          onSelectScreenshot(nextShot.id);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, activeShot, availableScreenshots, onClose, onSelectScreenshot]);

  const correlatedEvent = useMemo(() => {
    if (!activeShot?.eventId) {
      return null;
    }
    return events.find((ev) => ev.id === activeShot.eventId) ?? null;
  }, [activeShot, events]);

  const nearestSnapshot = useMemo(() => {
    if (!activeShot || snapshots.length === 0) {
      return null;
    }
    const shotMs = Date.parse(activeShot.capturedAt);
    if (!Number.isFinite(shotMs)) {
      return snapshots[0] ?? null;
    }

    let best: ChronicleSnapshotDto | null = null;
    let bestDiff = Number.POSITIVE_INFINITY;

    for (const snap of snapshots) {
      const snapMs = Date.parse(snap.capturedAt);
      if (!Number.isFinite(snapMs)) {
        continue;
      }
      const diff = Math.abs(snapMs - shotMs);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = snap;
      }
    }

    return best;
  }, [activeShot, snapshots]);

  if (!activeScreenshotId || !activeShot || !activeShot.signedUrl) {
    return null;
  }

  const level =
    correlatedEvent?.level ?? nearestSnapshot?.level ?? characterFallbackLevel;
  const zone =
    correlatedEvent?.zoneName ??
    correlatedEvent?.instanceName ??
    nearestSnapshot?.zoneName ??
    nearestSnapshot?.instanceName ??
    "Unknown Zone";
  const coordX = correlatedEvent?.coordX ?? nearestSnapshot?.coordX ?? null;
  const coordY = correlatedEvent?.coordY ?? nearestSnapshot?.coordY ?? null;
  const coordsText =
    coordX !== null && coordY !== null
      ? `${coordX.toFixed(1)}, ${coordY.toFixed(1)}`
      : null;
  const playedSeconds =
    correlatedEvent?.playedSeconds ?? nearestSnapshot?.playedSeconds ?? null;

  const mainHandSlot = nearestSnapshot?.equipment["16"] ?? null;
  const mainHandStatic = mainHandSlot
    ? (staticItems[mainHandSlot.itemId] ?? null)
    : null;
  const mainHandName = mainHandStatic?.name ?? mainHandSlot?.name ?? null;
  const mainHandQuality = getItemQualityMeta(
    mainHandStatic?.quality ?? mainHandSlot?.quality,
  );

  const hasMultiple = availableScreenshots.length > 1;

  function stepPrevious() {
    const prevIndex =
      (activeIndex - 1 + availableScreenshots.length) %
      availableScreenshots.length;
    const prevShot = availableScreenshots[prevIndex];
    if (prevShot) {
      onSelectScreenshot(prevShot.id);
    }
  }

  function stepNext() {
    const nextIndex = (activeIndex + 1) % availableScreenshots.length;
    const nextShot = availableScreenshots[nextIndex];
    if (nextShot) {
      onSelectScreenshot(nextShot.id);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Screenshot lightbox for ${characterName}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-[60] flex flex-col justify-between bg-[#0B0E14]/92 p-4 backdrop-blur-md sm:p-6"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 text-xs text-[#9AA6BD]">
          <Camera className="h-4 w-4 text-[#E5B85C]" />
          <span className="font-medium text-[#F1EDE4]">{characterName}</span>
          {hasMultiple && (
            <span className="rounded border border-[#263044] bg-[#131822] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#E5B85C]">
              {activeIndex + 1} / {availableScreenshots.length}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close screenshot lightbox"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#263044] bg-[#131822] text-[#F1EDE4] transition hover:border-[#E5B85C]/60 hover:text-[#E5B85C] focus:outline-none focus:ring-2 focus:ring-[#E5B85C]/60"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Main Image Stage */}
      <div
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            onClose();
          }
        }}
        className="relative my-3 flex min-h-0 flex-1 items-center justify-center"
      >
        {hasMultiple && (
          <button
            type="button"
            onClick={stepPrevious}
            aria-label="Previous screenshot"
            className="absolute left-1 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#263044] bg-[#131822]/90 text-[#F1EDE4] shadow-lg transition hover:border-[#E5B85C]/70 hover:text-[#E5B85C] focus:outline-none focus:ring-2 focus:ring-[#E5B85C]/60 sm:left-3"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={activeShot.signedUrl}
          alt={
            activeShot.caption ||
            `${characterName} screenshot in ${zone} at level ${level}`
          }
          className="max-h-[72vh] max-w-full rounded-xl border border-[#263044] bg-black object-contain shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
        />

        {hasMultiple && (
          <button
            type="button"
            onClick={stepNext}
            aria-label="Next screenshot"
            className="absolute right-1 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#263044] bg-[#131822]/90 text-[#F1EDE4] shadow-lg transition hover:border-[#E5B85C]/70 hover:text-[#E5B85C] focus:outline-none focus:ring-2 focus:ring-[#E5B85C]/60 sm:right-3"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Telemetry Footer */}
      <footer className="mx-auto w-full max-w-5xl rounded-xl border border-[#263044] bg-[#131822]/95 px-4 py-3 text-xs text-[#9AA6BD] shadow-xl sm:px-5 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="text-sm font-semibold text-[#F1EDE4]">
              {characterName}
            </span>
            <span className="rounded border border-[#E5B85C]/40 bg-[#E5B85C]/10 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#E5B85C]">
              Level {level}
            </span>
            <span className="inline-flex items-center gap-1 text-[#F1EDE4]">
              <MapPin className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>{zone}</span>
              {coordsText && (
                <span className="font-mono tabular-nums text-[#9AA6BD]">
                  ({coordsText})
                </span>
              )}
            </span>
            {playedSeconds !== null && (
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#9AA6BD]" />
                {formatPlayed(playedSeconds)} /played
              </span>
            )}
          </div>

          <span className="font-mono text-[11px] tabular-nums text-[#9AA6BD]">
            {formatCaptureDate(activeShot.capturedAt)}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#263044]/70 pt-2">
          <p className="text-xs text-[#F1EDE4]/90">
            {activeShot.caption ? (
              activeShot.caption
            ) : (
              <span className="font-mono text-[#9AA6BD]">
                {activeShot.originalFilename}
              </span>
            )}
          </p>

          {mainHandName && (
            <span className="inline-flex items-center gap-1.5 text-xs">
              <Sword className="h-3.5 w-3.5 text-[#9AA6BD]" />
              <span className="text-[#9AA6BD]">Main Hand:</span>
              <span
                className="font-medium"
                style={{ color: mainHandQuality.color }}
              >
                {mainHandName}
              </span>
            </span>
          )}
        </div>
      </footer>
    </div>
  );
}
