"use client";

import { useMemo, useState } from "react";
import { getLevelBracket } from "@hearth-and-trail/shared/coords";
import {
  Camera,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  Layers,
  MapPin,
  Route,
  ScrollText,
  Skull,
  Sparkles,
  Star,
  Swords,
} from "lucide-react";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { buildRouteChapters } from "@/lib/chronicle/route-chapters";
import {
  filterStoryFeedEvents,
  type StoryFeedFilterKey,
} from "@/lib/chronicle/story-feed-filters";
import type {
  ChronicleEventDto,
  ChronicleScreenshotDto,
  StaticItemDto,
} from "@/lib/chronicle/types";
import { formatCopperText } from "@/lib/format/wow";
import { StoryEventRow } from "./story-event-row";

const FILTER_CHIPS: Array<{ key: StoryFeedFilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "LEVEL_UP", label: "Level Ups" },
  { key: "BOSS_KILL", label: "Boss Kills" },
  { key: "SCREENSHOTS", label: "Screenshots" },
  { key: "DEATH", label: "Deaths" },
  { key: "LOOT", label: "Notable Loot" },
  { key: "DUNGEONS", label: "Dungeons" },
  { key: "QUEST_TURN_IN", label: "Quests" },
];

interface StoryFeedProps {
  events: ChronicleEventDto[];
  screenshots: ChronicleScreenshotDto[];
  staticItems: Record<number, StaticItemDto>;
  isOwner: boolean;
  characterShareId?: string;
  characterIsPublic?: boolean;
  activeTimestampMs: number | null;
  selectedEventId: string | null;
  totalEvents?: number;
  hasMoreEvents?: boolean;
  loadingMoreEvents?: boolean;
  onLoadMoreEvents?: () => void;
  onSelectEvent: (eventId: string) => void;
  onOpenScreenshot: (screenshotId: string) => void;
  onEventNoteSaved: (eventId: string, note: string | null) => void;
}

export function StoryFeed({
  events,
  screenshots,
  staticItems,
  isOwner,
  characterShareId,
  characterIsPublic = false,
  activeTimestampMs,
  selectedEventId,
  totalEvents,
  hasMoreEvents = false,
  loadingMoreEvents = false,
  onLoadMoreEvents,
  onSelectEvent,
  onOpenScreenshot,
  onEventNoteSaved,
}: StoryFeedProps) {
  const [filter, setFilter] = useState<StoryFeedFilterKey>("all");
  const [viewMode, setViewMode] = useState<"route" | "brackets">("route");
  const [showSmallMoneyDeltas, setShowSmallMoneyDeltas] = useState(false);
  const [collapsedChapters, setCollapsedChapters] = useState<Record<string, boolean>>({});
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const { isCopied, copy } = useCopyToClipboard();

  const screenshotByEventId = useMemo(() => {
    const map = new Map<string, ChronicleScreenshotDto>();
    for (const s of screenshots) {
      if (s.eventId && !map.has(s.eventId)) {
        map.set(s.eventId, s);
      }
    }
    return map;
  }, [screenshots]);

  const hasCloseCalls = useMemo(
    () => events.some((ev) => ev.eventType === "CLOSE_CALL"),
    [events],
  );

  const visibleFilterChips = useMemo(() => {
    if (!hasCloseCalls) return FILTER_CHIPS;
    const next = [...FILTER_CHIPS];
    const deathIdx = next.findIndex((c) => c.key === "DEATH");
    next.splice(deathIdx >= 0 ? deathIdx + 1 : next.length, 0, {
      key: "CLOSE_CALL",
      label: "Close Calls",
    });
    return next;
  }, [hasCloseCalls]);

  const { filteredEvents, smallMoneyTotalCount, hiddenSmallMoneyCount } = useMemo(
    () =>
      filterStoryFeedEvents(events, {
        filter,
        showSmallMoneyDeltas,
        screenshotEventIds: new Set(screenshotByEventId.keys()),
      }),
    [events, filter, showSmallMoneyDeltas, screenshotByEventId],
  );

  const routeChapters = useMemo(
    () => buildRouteChapters(filteredEvents, screenshots),
    [filteredEvents, screenshots],
  );

  const chapters = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        label: string;
        color: string;
        zones: Map<string, number>;
        items: ChronicleEventDto[];
      }
    >();

    for (const ev of filteredEvents) {
      const bracket = getLevelBracket(ev.level);
      let group = groups.get(bracket.key);
      if (!group) {
        group = {
          key: bracket.key,
          label: bracket.label,
          color: bracket.color,
          zones: new Map(),
          items: [],
        };
        groups.set(bracket.key, group);
      }
      group.items.push(ev);
      const zone = ev.zoneName ?? ev.instanceName;
      if (zone) {
        group.zones.set(zone, (group.zones.get(zone) ?? 0) + 1);
      }
    }

    return Array.from(groups.values()).map((g) => {
      const topZones = Array.from(g.zones.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([name]) => name);
      return {
        ...g,
        subtitle: topZones.length > 0 ? topZones.join(" & ") : "Azeroth",
      };
    });
  }, [filteredEvents]);

  async function saveNote(eventId: string) {
    setSavingNote(true);
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(eventId)}/note`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: noteDraft.trim() || null }),
      });
      if (res.ok) {
        const data = (await res.json()) as { event?: { note: string | null } };
        onEventNoteSaved(eventId, data.event?.note ?? null);
        setEditingEventId(null);
      }
    } finally {
      setSavingNote(false);
    }
  }

  function renderEventList(chapterEvents: ChronicleEventDto[]) {
    return (
      <ul className="divide-y divide-[var(--border-subtle)]/70">
        {chapterEvents.map((ev) => {
          const evMs = Date.parse(ev.occurredAt) || 0;
          const isFuture =
            activeTimestampMs !== null && evMs > activeTimestampMs + 1000;
          return (
            <StoryEventRow
              key={ev.id}
              ev={ev}
              shot={screenshotByEventId.get(ev.id)}
              staticItems={staticItems}
              isFuture={isFuture}
              isSelected={selectedEventId === ev.id}
              isOwner={isOwner}
              isEditing={editingEventId === ev.id}
              noteDraft={noteDraft}
              savingNote={savingNote}
              characterShareId={characterShareId}
              characterIsPublic={characterIsPublic}
              copiedCard={isCopied(ev.id)}
              onSelect={() => onSelectEvent(ev.id)}
              onOpenScreenshot={onOpenScreenshot}
              onStartEdit={() => {
                setEditingEventId(ev.id);
                setNoteDraft(ev.note ?? "");
              }}
              onCancelEdit={() => setEditingEventId(null)}
              onNoteDraftChange={setNoteDraft}
              onSaveNote={() => void saveNote(ev.id)}
              onCopyCardLink={(url) => void copy(url, ev.id)}
            />
          );
        })}
      </ul>
    );
  }

  return (
    <section className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="border-b border-[var(--border-subtle)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Milestone Story Feed
          </h2>
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Story feed grouping"
              className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === "route"}
                onClick={() => setViewMode("route")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  viewMode === "route"
                    ? "bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Route className="h-3 w-3" />
                Route Chapters
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "brackets"}
                onClick={() => setViewMode("brackets")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  viewMode === "brackets"
                    ? "bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Layers className="h-3 w-3" />
                Level Brackets
              </button>
            </div>
            <span
              className="font-mono-tabular text-xs text-[var(--text-secondary)]"
              title={
                hiddenSmallMoneyCount > 0
                  ? `${hiddenSmallMoneyCount} micro coin delta(s) under 1g hidden from Story Feed (preserved in Gold Chart)`
                  : undefined
              }
            >
              {filteredEvents.length} of {events.length} events
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {visibleFilterChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilter(chip.key)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                filter === chip.key
                  ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {chip.label}
            </button>
          ))}

          {filter === "all" && smallMoneyTotalCount > 0 && (
            <button
              type="button"
              onClick={() => setShowSmallMoneyDeltas((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                showSmallMoneyDeltas
                  ? "border-amber-600/60 bg-amber-950/40 text-amber-200"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Coins className="h-3 w-3 text-amber-400" />
              {showSmallMoneyDeltas
                ? `Showing < 1g coin deltas (${smallMoneyTotalCount})`
                : `Show < 1g coin deltas (+${smallMoneyTotalCount})`}
            </button>
          )}
        </div>
      </div>

      <div className="max-h-[540px] space-y-4 overflow-y-auto p-4 hat-scrollbar-dark">
        {filteredEvents.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-secondary)]">
            No chronicle entries match the selected filter.
          </p>
        ) : viewMode === "route" ? (
          routeChapters.map((chapter) => {
            const isCollapsed = Boolean(collapsedChapters[chapter.id]);
            const levelText =
              chapter.levelRange.min === chapter.levelRange.max
                ? `Lv ${chapter.levelRange.min}`
                : `Lv ${chapter.levelRange.min}–${chapter.levelRange.max}`;
            const isDungeon = chapter.kind === "dungeon";

            return (
              <div
                key={chapter.id}
                className={`overflow-hidden rounded-xl border bg-[var(--bg-canvas)]/55 ${
                  isDungeon ? "border-sky-800/60" : "border-[var(--border-subtle)]"
                }`}
              >
                <div
                  className={`border-b px-3.5 py-2.5 ${
                    isDungeon
                      ? "border-sky-900/50 bg-sky-950/25"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedChapters((prev) => ({
                          ...prev,
                          [chapter.id]: !prev[chapter.id],
                        }))
                      }
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                      )}
                      {isDungeon ? (
                        <Swords className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                      ) : (
                        <span
                          className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: chapter.bracketColor }}
                        />
                      )}
                      <span className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                        {chapter.title}
                      </span>
                      <span className="shrink-0 rounded bg-[var(--bg-canvas)]/80 px-1.5 py-0.5 font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                        {levelText}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {chapter.durationMinutes !== null && (
                        <span
                          className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#38BDF8]"
                          title={
                            chapter.durationSource === "played"
                              ? "Measured from /played anchors"
                              : "Estimated from bounded wall-clock span"
                          }
                        >
                          <Clock className="h-2.5 w-2.5" />
                          {chapter.durationSource === "played"
                            ? `${chapter.durationMinutes}m /played`
                            : `~${chapter.durationMinutes}m est.`}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectEvent(chapter.anchorEventId)}
                        title="Focus this route chapter on the Azeroth Atlas"
                        className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--accent-gold)]"
                      >
                        <MapPin className="h-2.5 w-2.5" />
                        Locate
                      </button>
                      <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                        {chapter.events.length}
                      </span>
                    </div>
                  </div>

                  {(chapter.questCount > 0 ||
                    chapter.levelUps.length > 0 ||
                    chapter.deathCount > 0 ||
                    chapter.lootCount > 0 ||
                    chapter.screenshots.length > 0) && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6 text-[10px]">
                      {chapter.questCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-700/40 bg-amber-950/30 px-1.5 py-0.5 font-mono-tabular text-amber-200">
                          <ScrollText className="h-2.5 w-2.5 text-amber-400" />
                          {chapter.questCount} quest{chapter.questCount > 1 ? "s" : ""}
                          {chapter.totalQuestXp > 0
                            ? ` • +${chapter.totalQuestXp.toLocaleString()} XP`
                            : ""}
                          {chapter.totalQuestMoneyCopper > 0
                            ? ` • +${formatCopperText(chapter.totalQuestMoneyCopper)}`
                            : ""}
                        </span>
                      )}
                      {chapter.levelUps.map((lvl) => (
                        <span
                          key={`ding-${chapter.id}-${lvl}`}
                          className="inline-flex items-center gap-1 rounded border border-[var(--border-brass)]/50 bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono-tabular font-semibold text-[var(--accent-gold)]"
                        >
                          <Star className="h-2.5 w-2.5" />
                          Ding L{lvl}
                        </span>
                      ))}
                      {chapter.lootCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded border border-purple-700/40 bg-purple-950/30 px-1.5 py-0.5 font-mono-tabular text-purple-200">
                          <Sparkles className="h-2.5 w-2.5 text-purple-300" />
                          {chapter.lootCount} notable drop{chapter.lootCount > 1 ? "s" : ""}
                        </span>
                      )}
                      {chapter.screenshots.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-700/40 bg-emerald-950/30 px-1.5 py-0.5 font-mono-tabular text-emerald-200">
                          <Camera className="h-2.5 w-2.5" />
                          {chapter.screenshots.length} shot{chapter.screenshots.length > 1 ? "s" : ""}
                        </span>
                      )}
                      {chapter.deathCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded border border-red-700/50 bg-red-950/40 px-1.5 py-0.5 font-mono-tabular font-semibold text-red-300">
                          <Skull className="h-2.5 w-2.5" />
                          {chapter.deathCount} death{chapter.deathCount > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {!isCollapsed && renderEventList(chapter.events)}
              </div>
            );
          })
        ) : (
          chapters.map((chapter) => {
            const isCollapsed = Boolean(collapsedChapters[chapter.key]);
            return (
              <div
                key={chapter.key}
                className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedChapters((prev) => ({
                      ...prev,
                      [chapter.key]: !prev[chapter.key],
                    }))
                  }
                  className="flex w-full items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-3.5 py-2.5 text-left"
                >
                  <div className="flex items-center gap-2">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-[var(--text-secondary)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
                    )}
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: chapter.color }}
                    />
                    <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      {chapter.label}: {chapter.subtitle}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    {chapter.items.length} entries
                  </span>
                </button>

                {!isCollapsed && renderEventList(chapter.items)}
              </div>
            );
          })
        )}

        {hasMoreEvents && onLoadMoreEvents && (
          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={onLoadMoreEvents}
              disabled={loadingMoreEvents}
              className="w-full rounded-lg border border-[var(--border-brass)]/60 bg-[var(--bg-canvas)] px-4 py-2 text-xs font-medium text-[var(--accent-gold)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-50"
            >
              {loadingMoreEvents
                ? "Loading more timeline events..."
                : `Load Older Events (showing ${events.length} of ${totalEvents ?? events.length})`}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
