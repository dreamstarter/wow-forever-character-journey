"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { BarChart3, Columns2, Map as MapIcon, Shield } from "lucide-react";
import type { CSSProperties } from "react";
import { getClassColor } from "@/lib/format/wow";
import {
  findDefaultSnapshotIndex,
  findNearestPopulatedEquipmentSnapshot,
  findPreviousPopulatedEquipmentSnapshot,
} from "@/lib/chronicle/snapshot-fallback";
import { SectionDivider } from "@/components/ui/ornaments";
import type {
  ChronicleCharacterDto,
  ChronicleEventDto,
  ChronicleScreenshotDto,
  ChronicleWorkspacePayload,
} from "@/lib/chronicle/types";
import { AzerothMapWrapper } from "./azeroth-map-wrapper";
import { CharacterSheetPanel } from "./character-sheet-panel";
import { ChronicleHeader } from "./chronicle-header";
import { HardcoreMemorialCard } from "./hardcore-memorial-card";
import { HearthChaptersRibbon } from "./hearth-chapters-ribbon";
import { PaperDoll } from "./paper-doll";
import { PersonalSplitsCard } from "./personal-splits-card";
import { PublicChronicleCta } from "./public-chronicle-cta";
import { ScreenshotLightbox } from "./screenshot-lightbox";
import { StoryFeed } from "./story-feed";
import { SurvivalReelCard } from "./survival-reel-card";
import { TimeMachineDock, type ScrubMode } from "./time-machine-dock";
import { TrophyShelfSection } from "./trophy-shelf-section";

const VelocityCharts = dynamic(
  () => import("./velocity-charts").then((mod) => mod.VelocityCharts),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-72 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)]">
        Loading leveling &amp; gold analytics...
      </div>
    ),
  },
);

type WorkspaceTab = "split" | "map" | "analytics" | "gear";

interface ChronicleWorkspaceClientProps {
  initialData: ChronicleWorkspacePayload;
}

export function ChronicleWorkspaceClient({
  initialData,
}: ChronicleWorkspaceClientProps) {
  const [character, setCharacter] = useState<ChronicleCharacterDto>(initialData.character);
  const [events, setEvents] = useState<ChronicleEventDto[]>(initialData.events);
  const [screenshots, setScreenshots] = useState<ChronicleScreenshotDto[]>(
    initialData.screenshots,
  );
  const [totalEvents, setTotalEvents] = useState<number>(initialData.totalEvents);
  const [loadingMoreEvents, setLoadingMoreEvents] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("split");

  const snapshots = initialData.snapshots;
  const [activeSnapshotIndex, setActiveSnapshotIndex] = useState<number>(() =>
    findDefaultSnapshotIndex(snapshots),
  );
  const [scrubMode, setScrubMode] = useState<ScrubMode>("level");
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 5>(1);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [lightboxScreenshotId, setLightboxScreenshotId] = useState<string | null>(null);
  const [focusDeathCounter, setFocusDeathCounter] = useState(0);

  const activeSnapshot =
    snapshots.length > 0
      ? snapshots[Math.min(Math.max(activeSnapshotIndex, 0), snapshots.length - 1)] ?? null
      : null;

  const equipmentResolution = useMemo(
    () => findNearestPopulatedEquipmentSnapshot(snapshots, activeSnapshotIndex),
    [snapshots, activeSnapshotIndex],
  );

  const previousEquipmentSnapshot = useMemo(
    () =>
      findPreviousPopulatedEquipmentSnapshot(
        snapshots,
        (equipmentResolution.snapshot ?? activeSnapshot)?.id ?? null,
      ),
    [snapshots, equipmentResolution.snapshot, activeSnapshot],
  );

  const activeTimestampMs = useMemo(() => {
    if (!activeSnapshot) return null;
    const ms = Date.parse(activeSnapshot.capturedAt);
    return Number.isFinite(ms) ? ms : null;
  }, [activeSnapshot]);

  const deathEvent = useMemo(() => {
    if (character.fallenEventId) {
      const exact = events.find((e) => e.id === character.fallenEventId);
      if (exact) return exact;
    }
    return events.find((e) => e.eventType === "DEATH") ?? null;
  }, [character.fallenEventId, events]);

  const deathScreenshot = useMemo(() => {
    if (!deathEvent) return null;
    return screenshots.find((s) => s.eventId === deathEvent.id) ?? null;
  }, [deathEvent, screenshots]);

  const handleLoadMoreEvents = useCallback(async () => {
    if (loadingMoreEvents || events.length >= totalEvents) return;
    setLoadingMoreEvents(true);
    try {
      const shareQuery = !initialData.canonicalAllowed
        ? `&shareId=${encodeURIComponent(character.shareId)}`
        : "";
      const res = await fetch(
        `/api/characters/${encodeURIComponent(character.region)}/${encodeURIComponent(
          character.slug,
        )}/timeline?limit=1500&offset=${events.length}${shareQuery}`,
      );
      if (!res.ok) return;
      const body = (await res.json()) as {
        events?: ChronicleEventDto[];
        totalEvents?: number;
        screenshots?: ChronicleScreenshotDto[];
      };
      const nextEvents = body.events;
      if (nextEvents && nextEvents.length > 0) {
        setEvents((prev) => {
          const seen = new Set(prev.map((e) => e.id));
          const merged = [...prev];
          for (const ev of nextEvents) {
            if (!seen.has(ev.id)) {
              seen.add(ev.id);
              merged.push(ev);
            }
          }
          return merged;
        });
      }
      if (typeof body.totalEvents === "number") {
        setTotalEvents(body.totalEvents);
      }
      if (body.screenshots && body.screenshots.length > 0) {
        setScreenshots(body.screenshots);
      }
    } finally {
      setLoadingMoreEvents(false);
    }
  }, [
    loadingMoreEvents,
    events.length,
    totalEvents,
    initialData.canonicalAllowed,
    character.shareId,
    character.region,
    character.slug,
  ]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || snapshots.length <= 1) return;

    const intervalMs = Math.round(1200 / playbackSpeed);
    const timer = window.setInterval(() => {
      setActiveSnapshotIndex((prev) => {
        if (prev >= snapshots.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed, snapshots.length]);

  // Keyboard shortcuts (Left/Right arrow to scrub, Space to Play/Pause)
  useEffect(() => {
    if (snapshots.length <= 1 || lightboxScreenshotId) return;

    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        setActiveSnapshotIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        setActiveSnapshotIndex((prev) => Math.min(snapshots.length - 1, prev + 1));
      } else if (e.key === " ") {
        e.preventDefault();
        setIsPlaying((prev) => {
          if (!prev && activeSnapshotIndex >= snapshots.length - 1) {
            setActiveSnapshotIndex(0);
          }
          return !prev;
        });
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [snapshots.length, lightboxScreenshotId, activeSnapshotIndex]);

  const handleSelectEvent = useCallback(
    (eventId: string) => {
      setSelectedEventId(eventId);
      const ev = events.find((e) => e.id === eventId);
      if (!ev || snapshots.length === 0) return;

      const evMs = Date.parse(ev.occurredAt);
      if (!Number.isFinite(evMs)) return;

      // Sync Time Machine scrubber to nearest snapshot at or before the selected event
      let bestIdx = 0;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < snapshots.length; i += 1) {
        const snapMs = Date.parse(snapshots[i]!.capturedAt);
        const dist = Math.abs(snapMs - evMs);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      setIsPlaying(false);
      setActiveSnapshotIndex(bestIdx);
    },
    [events, snapshots],
  );

  const handleJumpToFinalMoments = useCallback(() => {
    setIsPlaying(false);
    if (snapshots.length > 0) {
      const deathSnapIdx = snapshots.findIndex((s) => s.reason === "DEATH");
      setActiveSnapshotIndex(deathSnapIdx >= 0 ? deathSnapIdx : snapshots.length - 1);
    }
    if (deathEvent) {
      setSelectedEventId(deathEvent.id);
    }
    if (activeTab === "analytics" || activeTab === "gear") {
      setActiveTab("split");
    }
    setFocusDeathCounter((n) => n + 1);
  }, [snapshots, deathEvent, activeTab]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && activeSnapshotIndex >= snapshots.length - 1) {
        setActiveSnapshotIndex(0);
      }
      return !prev;
    });
  }, [activeSnapshotIndex, snapshots.length]);

  const isHardcoreFallen = character.isHardcore && character.hcStatus === "fallen";
  const themeStyle = useMemo<CSSProperties | undefined>(() => {
    const theme = character.profileTheme ?? "standard";
    if (theme === "parchment") {
      return {
        "--bg-canvas": "#1d160f",
        "--bg-surface": "#261d14",
        "--bg-elevated": "#332619",
        "--border-brass": "#c89b4b",
        "--accent-gold": "#e6bc6a",
      } as CSSProperties;
    }
    if (theme === "dark_fantasy") {
      return {
        "--bg-canvas": "#0d0917",
        "--bg-surface": "#150f24",
        "--bg-elevated": "#211738",
        "--border-brass": "#8b5cf6",
        "--accent-gold": "#c4b5fd",
      } as CSSProperties;
    }
    if (theme === "class_themed") {
      const cc = getClassColor(character.classFile);
      return {
        "--border-brass": cc,
        "--accent-gold": cc,
      } as CSSProperties;
    }
    return undefined;
  }, [character.profileTheme, character.classFile]);

  return (
    <div
      style={themeStyle}
      className="flex min-h-[calc(100vh-3.5rem)] flex-col justify-between bg-[var(--bg-canvas)] transition-colors"
    >
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <ChronicleHeader
          character={character}
          isOwner={initialData.isOwner}
          hardcoreStanding={initialData.benchmarks?.hardcoreSurvival?.characterStanding ?? null}
          hardcoreSampleSize={initialData.benchmarks?.hardcoreSurvival?.sampleSize ?? 0}
          extras={initialData.extras}
          onCharacterUpdated={(patch) =>
            setCharacter((prev) => ({ ...prev, ...patch }))
          }
        />

        {initialData.extras && (
          <HearthChaptersRibbon
            hearthChapters={initialData.extras.hearthChapters}
            skillMilestones={initialData.extras.skillMilestones}
          />
        )}

        <HardcoreMemorialCard
          character={character}
          isOwner={initialData.isOwner}
          deathEvent={deathEvent}
          deathScreenshot={deathScreenshot}
          onJumpToFinalMoments={handleJumpToFinalMoments}
          onOpenScreenshot={(shotId) => setLightboxScreenshotId(shotId)}
          onEpitaphSaved={(epitaph) =>
            setCharacter((prev) => ({ ...prev, fallenEpitaph: epitaph }))
          }
        />

        <SurvivalReelCard
          summary={initialData.closeCallSummary}
          events={events}
          screenshots={screenshots}
          onSelectEvent={handleSelectEvent}
          onOpenScreenshot={(shotId) => setLightboxScreenshotId(shotId)}
        />

        <SectionDivider className="my-1" />

        {/* Workspace Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Chronicle Views">
            {(
              [
                { key: "split", label: "Chronicle Split", icon: Columns2 },
                { key: "map", label: "Azeroth Atlas", icon: MapIcon },
                { key: "analytics", label: "Velocity & Gold Charts", icon: BarChart3 },
                { key: "gear", label: "Paper-Doll & Sheet", icon: Shield },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition ${
                    active
                      ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <span className="hidden font-mono-tabular text-[11px] text-[var(--text-secondary)] md:inline">
            Shortcuts: ← / → scrub snapshots • Space play/pause • Esc close lightbox
          </span>
        </div>

        {/* Active View Panes */}
        {activeTab === "split" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <AzerothMapWrapper
                events={events}
                screenshots={screenshots}
                snapshots={snapshots}
                staticItems={initialData.staticItems}
                breadcrumbs={initialData.breadcrumbs}
                trailMeta={initialData.trailMeta}
                flightSummary={initialData.extras?.flightSummary}
                activeSnapshot={activeSnapshot}
                activeTimestampMs={activeTimestampMs}
                isHardcoreFallen={isHardcoreFallen}
                focusDeathCounter={focusDeathCounter}
                selectedEventId={selectedEventId}
                onSelectEvent={handleSelectEvent}
                onOpenScreenshot={(shotId) => setLightboxScreenshotId(shotId)}
              />
            </div>

            <div className="lg:col-span-5">
              <StoryFeed
                events={events}
                screenshots={screenshots}
                staticItems={initialData.staticItems}
                isOwner={initialData.isOwner}
                characterShareId={character.shareId}
                characterIsPublic={character.isPublic}
                activeTimestampMs={activeTimestampMs}
                selectedEventId={selectedEventId}
                totalEvents={totalEvents}
                hasMoreEvents={events.length < totalEvents}
                loadingMoreEvents={loadingMoreEvents}
                onLoadMoreEvents={handleLoadMoreEvents}
                onSelectEvent={handleSelectEvent}
                onOpenScreenshot={(shotId) => setLightboxScreenshotId(shotId)}
                onEventNoteSaved={(eventId, note) =>
                  setEvents((prev) =>
                    prev.map((ev) => (ev.id === eventId ? { ...ev, note } : ev)),
                  )
                }
              />
            </div>
          </div>
        )}

        {activeTab === "map" && (
          <AzerothMapWrapper
            events={events}
            screenshots={screenshots}
            snapshots={snapshots}
            staticItems={initialData.staticItems}
            breadcrumbs={initialData.breadcrumbs}
            trailMeta={initialData.trailMeta}
            flightSummary={initialData.extras?.flightSummary}
            activeSnapshot={activeSnapshot}
            activeTimestampMs={activeTimestampMs}
            isHardcoreFallen={isHardcoreFallen}
            focusDeathCounter={focusDeathCounter}
            selectedEventId={selectedEventId}
            onSelectEvent={handleSelectEvent}
            onOpenScreenshot={(shotId) => setLightboxScreenshotId(shotId)}
            tall
          />
        )}

        {activeTab === "analytics" && (
          <div className="space-y-6">
            <PersonalSplitsCard
              events={events}
              unlocked={Boolean(initialData.trailMeta?.unlocked)}
            />
            <VelocityCharts
              analytics={initialData.analytics}
              benchmarks={initialData.benchmarks}
              isHardcore={character.isHardcore}
            />
          </div>
        )}

        {activeTab === "gear" && (
          <div className="space-y-6">
            <PaperDoll
              character={character}
              snapshot={activeSnapshot}
              previousSnapshot={previousEquipmentSnapshot}
              fallbackEquipmentSnapshot={
                equipmentResolution.isFallback ? equipmentResolution.snapshot : null
              }
              staticItems={initialData.staticItems}
            />
            <CharacterSheetPanel
              character={character}
              snapshots={snapshots}
              activeTimestampMs={activeTimestampMs}
              equipmentSnapshot={equipmentResolution.snapshot ?? activeSnapshot}
              staticItems={initialData.staticItems}
            />
          </div>
        )}

        <TrophyShelfSection extras={initialData.extras} />

        {!initialData.isOwner && <PublicChronicleCta />}
      </main>

      <TimeMachineDock
        snapshots={snapshots}
        characterMoneyCopper={character.currentMoneyCopper}
        activeIndex={activeSnapshotIndex}
        onChangeIndex={(idx) => {
          setIsPlaying(false);
          setActiveSnapshotIndex(idx);
        }}
        scrubMode={scrubMode}
        onChangeMode={setScrubMode}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        playbackSpeed={playbackSpeed}
        onChangeSpeed={setPlaybackSpeed}
        onOpenPaperDoll={() => setActiveTab("gear")}
      />

      <ScreenshotLightbox
        characterName={`${character.firstName} ${character.surname}`}
        characterFallbackLevel={character.currentLevel}
        screenshots={screenshots}
        events={events}
        snapshots={snapshots}
        staticItems={initialData.staticItems}
        activeScreenshotId={lightboxScreenshotId}
        onSelectScreenshot={(id) => setLightboxScreenshotId(id)}
        onClose={() => setLightboxScreenshotId(null)}
      />
    </div>
  );
}
