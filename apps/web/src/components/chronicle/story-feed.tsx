"use client";

import { useMemo, useState } from "react";
import { getLevelBracket } from "@hearth-and-trail/shared/coords";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  Compass,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Layers,
  MapPin,
  Route,
  ScrollText,
  Skull,
  Sparkles,
  Star,
  Swords,
} from "lucide-react";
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
import {
  formatCopperText,
  formatPlayed,
  getClassColor,
  getItemQualityMeta,
  getWowheadItemUrl,
} from "@/lib/format/wow";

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
  const [copiedCardEventId, setCopiedCardEventId] = useState<string | null>(null);

  const screenshotByEventId = useMemo(() => {
    const map = new Map<string, ChronicleScreenshotDto>();
    for (const s of screenshots) {
      if (s.eventId && !map.has(s.eventId)) {
        map.set(s.eventId, s);
      }
    }
    return map;
  }, [screenshots]);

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

  function renderEventHeadline(ev: ChronicleEventDto) {
    switch (ev.eventType) {
      case "LEVEL_UP":
        return (
          <span className="font-semibold text-[var(--accent-gold)]">
            Ding! Reached Level {ev.level}
          </span>
        );
      case "DEATH": {
        const killer =
          typeof ev.payload?.killerName === "string" && ev.payload.killerName
            ? ev.payload.killerName
            : "Unknown";
        return (
          <span className="font-semibold text-red-300">
            Slain by {killer} at Level {ev.level}
          </span>
        );
      }
      case "BOSS_KILL": {
        const bossName =
          (typeof ev.payload?.encounterName === "string" && ev.payload.encounterName.trim()) ||
          ev.note ||
          "Boss Encounter";
        const partyList = Array.isArray(ev.payload?.party)
          ? (ev.payload.party as Array<{ name?: string; class?: string; guild?: string }>)
          : [];
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-orange-300">Boss Slain: {bossName}</span>
              {ev.payload?.firstKill === true && (
                <span className="rounded border border-orange-400/40 bg-orange-950/50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-200">
                  First Kill
                </span>
              )}
            </div>
            {partyList.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {partyList.slice(0, 8).map((m, idx) => (
                  <span
                    key={`${ev.id}-p-${idx}`}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px]"
                    style={{ color: m.class ? getClassColor(m.class) : "#e2e8f0" }}
                    title={m.guild ? `<${m.guild}>` : undefined}
                  >
                    {m.name ?? "Ally"}
                  </span>
                ))}
                {partyList.length > 8 && (
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    +{partyList.length - 8} more
                  </span>
                )}
              </div>
            )}
          </div>
        );
      }
      case "PVP_KILL": {
        const target =
          (typeof ev.payload?.targetName === "string" && ev.payload.targetName.trim()) ||
          ev.note ||
          "Honorable Kill";
        return (
          <span className="font-semibold text-rose-300">
            PvP Victory vs {target}
          </span>
        );
      }
      case "ZONE_FIRST":
        return (
          <span className="font-semibold text-teal-300">
            Discovered {ev.zoneName ?? ev.instanceName ?? ev.note ?? "New Territory"}
          </span>
        );
      case "RARE_DROP":
      case "LOOT": {
        const rawItemId = ev.payload?.itemId;
        const itemId =
          typeof rawItemId === "number" && Number.isInteger(rawItemId) && rawItemId > 0
            ? rawItemId
            : null;
        const cached = itemId ? staticItems[itemId] : undefined;
        const itemName =
          cached?.name ??
          (typeof ev.payload?.itemName === "string" && ev.payload.itemName.trim()
            ? ev.payload.itemName.trim()
            : `Item #${itemId ?? "?"}`);
        const qualityMeta = getItemQualityMeta(
          cached?.quality ?? (ev.payload?.quality as string | number | undefined),
        );
        const itemPillContent = (
          <>
            {cached?.iconUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cached.iconUrl} alt="" className="h-3.5 w-3.5 rounded-sm" />
            )}
            <span>[{itemName}]</span>
            <span className="text-[10px] font-normal text-[var(--text-secondary)]">
              ({qualityMeta.label}
              {cached?.itemLevel ? ` • iLvl ${cached.itemLevel}` : ""})
            </span>
            {itemId && <ExternalLink className="h-2.5 w-2.5 opacity-60" />}
          </>
        );
        return (
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-[var(--text-secondary)]">Notable Loot:</span>
            {itemId ? (
              <a
                href={getWowheadItemUrl(itemId)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                title={`View ${itemName} on Wowhead Forever`}
                className="group/item relative inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-xs font-semibold transition hover:border-[var(--border-brass)]"
                style={{ color: qualityMeta.color }}
              >
                {itemPillContent}
              </a>
            ) : (
              <span
                className="group/item relative inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-xs font-semibold"
                style={{ color: qualityMeta.color }}
              >
                {itemPillContent}
              </span>
            )}
          </span>
        );
      }
      case "QUEST_MILESTONE":
      case "QUEST_TURN_IN": {
        const rawTitle =
          typeof ev.payload?.questTitle === "string" ? ev.payload.questTitle.trim() : "";
        const questTitle = rawTitle
          ? `“${rawTitle}”`
          : `Quest #${String(ev.payload?.questId ?? "?")}`;
        const rawXp = Number(ev.payload?.xpReward ?? 0);
        const xpReward = Number.isFinite(rawXp) && rawXp > 0 ? Math.round(rawXp) : 0;
        const rawMoney = Number(ev.payload?.moneyReward ?? 0);
        const moneyReward =
          Number.isFinite(rawMoney) && rawMoney > 0 ? Math.round(rawMoney) : 0;
        return (
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-amber-200">
              Completed {questTitle}
            </span>
            {xpReward > 0 && (
              <span className="rounded border border-violet-500/35 bg-violet-950/40 px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium text-violet-200">
                +{xpReward.toLocaleString()} XP
              </span>
            )}
            {moneyReward > 0 && (
              <span className="rounded border border-amber-600/35 bg-amber-950/35 px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium text-amber-200">
                +{formatCopperText(moneyReward)}
              </span>
            )}
          </span>
        );
      }
      case "ZONE_CHANGE":
        return (
          <span className="font-medium text-[var(--text-primary)]">
            Entered {ev.zoneName ?? ev.instanceName ?? "New Territory"}
          </span>
        );
      case "MONEY_DELTA": {
        const delta =
          typeof ev.payload?.deltaCopper === "number" ? ev.payload.deltaCopper : 0;
        return (
          <span className="text-[var(--text-primary)]">
            Treasury {delta >= 0 ? "+" : "-"}
            {formatCopperText(Math.abs(delta))}
          </span>
        );
      }
      case "LOGIN":
        return <span className="text-[var(--text-secondary)]">Entered Azeroth</span>;
      case "LOGOUT":
        return <span className="text-[var(--text-secondary)]">Logged out at rest</span>;
      default:
        return <span className="text-[var(--text-primary)]">{ev.eventType}</span>;
    }
  }

  function renderEventIcon(ev: ChronicleEventDto) {
    switch (ev.eventType) {
      case "LEVEL_UP":
        return <Star className="h-4 w-4 text-[var(--accent-gold)]" />;
      case "BOSS_KILL":
        return <Swords className="h-4 w-4 text-orange-400" />;
      case "PVP_KILL":
        return <Swords className="h-4 w-4 text-rose-400" />;
      case "ZONE_FIRST":
        return <Compass className="h-4 w-4 text-teal-400" />;
      case "DEATH":
        return <Skull className="h-4 w-4 text-red-400" />;
      case "RARE_DROP":
      case "LOOT":
        return <Sparkles className="h-4 w-4 text-purple-400" />;
      case "QUEST_MILESTONE":
      case "QUEST_TURN_IN":
        return <ScrollText className="h-4 w-4 text-amber-400" />;
      case "MONEY_DELTA":
        return <Coins className="h-4 w-4 text-amber-300" />;
      default:
        return ev.instanceId ? (
          <Swords className="h-4 w-4 text-sky-400" />
        ) : (
          <Compass className="h-4 w-4 text-[var(--text-secondary)]" />
        );
    }
  }

  function renderEventList(chapterEvents: ChronicleEventDto[]) {
    return (
      <ul className="divide-y divide-[var(--border-subtle)]/70">
        {chapterEvents.map((ev) => {
          const shot = screenshotByEventId.get(ev.id);
          const evMs = Date.parse(ev.occurredAt) || 0;
          const isFuture =
            activeTimestampMs !== null && evMs > activeTimestampMs + 1000;
          const isSelected = selectedEventId === ev.id;
          const isEditing = editingEventId === ev.id;

          return (
            <li
              key={ev.id}
              onClick={() => onSelectEvent(ev.id)}
              className={`cursor-pointer p-3.5 text-xs transition ${
                isSelected
                  ? "bg-[var(--bg-elevated)]/85 ring-1 ring-inset ring-[var(--border-brass)]"
                  : "hover:bg-[var(--bg-surface)]/80"
              } ${isFuture ? "opacity-55" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 shrink-0">{renderEventIcon(ev)}</div>
                  <div>
                    <div className="leading-snug">{renderEventHeadline(ev)}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
                      <span>
                        {ev.zoneName ?? ev.instanceName ?? "Azeroth"}
                        {ev.subzoneName ? ` • ${ev.subzoneName}` : ""}
                      </span>
                      {ev.coordX !== null && ev.coordY !== null && (
                        <span className="font-mono-tabular">
                          ({ev.coordX.toFixed(1)}, {ev.coordY.toFixed(1)})
                        </span>
                      )}
                      {ev.playedSeconds !== null && (
                        <span className="font-mono-tabular">
                          {formatPlayed(ev.playedSeconds)} /played
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <span
                  suppressHydrationWarning
                  className="shrink-0 font-mono-tabular text-[10px] text-[var(--text-secondary)]"
                >
                  {new Date(ev.occurredAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              </div>

              {/* Screenshot Thumbnail */}
              {shot?.signedUrl && (
                <div className="mt-2.5 pl-6">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenScreenshot(shot.id);
                    }}
                    className="group inline-flex items-center gap-2.5 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 transition hover:border-[var(--border-brass)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={shot.signedUrl}
                      alt={shot.caption ?? shot.originalFilename}
                      className="h-14 w-24 rounded object-cover"
                    />
                    <div className="pr-2 text-left">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-gold)]">
                        <Camera className="h-3 w-3" />
                        View Screenshot
                      </span>
                      <div className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                        {shot.originalFilename}
                      </div>
                    </div>
                  </button>
                </div>
              )}

              {/* Journal Note Display / Owner Editor */}
              {(ev.note || (isOwner && isEditing)) && (
                <div
                  className="mt-2.5 pl-6"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isEditing ? (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        maxLength={500}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Write a memory from this moment..."
                        className="flex-1 rounded-md border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={savingNote}
                          onClick={() => saveNote(ev.id)}
                          className="inline-flex items-center gap-1 rounded bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-gold)]"
                        >
                          <Check className="h-3 w-3" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingEventId(null)}
                          className="rounded px-2 py-1 text-[11px] text-[var(--text-secondary)]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md border-l-2 border-[var(--border-brass)] bg-[var(--bg-surface)]/80 px-3 py-1.5 text-xs italic text-[var(--text-primary)]/90">
                      “{ev.note}”
                    </div>
                  )}
                </div>
              )}

              {characterIsPublic &&
                characterShareId &&
                (ev.eventType === "LEVEL_UP" || ev.eventType === "DEATH") && (
                  <div
                    className="mt-1.5 flex flex-wrap items-center gap-3 pl-6"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <a
                      href={`/api/og/milestone?shareId=${encodeURIComponent(characterShareId)}&kind=${
                        ev.eventType === "DEATH" ? "fallen" : "level"
                      }&eventId=${encodeURIComponent(ev.id)}&v=${ev.level}`}
                      download={`milestone-lv${ev.level}.png`}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-gold)]/90 hover:text-[var(--accent-gold)]"
                    >
                      <Download className="h-3 w-3" />
                      Download Card
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        if (typeof window === "undefined") return;
                        const cardUrl = `${window.location.origin}/api/og/milestone?shareId=${encodeURIComponent(
                          characterShareId,
                        )}&kind=${ev.eventType === "DEATH" ? "fallen" : "level"}&eventId=${encodeURIComponent(
                          ev.id,
                        )}&v=${ev.level}`;
                        await navigator.clipboard.writeText(cardUrl).catch(() => undefined);
                        setCopiedCardEventId(ev.id);
                        setTimeout(
                          () => setCopiedCardEventId((prev) => (prev === ev.id ? null : prev)),
                          2000,
                        );
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {copiedCardEventId === ev.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          Copied Card Link
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy Card Link
                        </>
                      )}
                    </button>
                  </div>
                )}

              {isOwner && !isEditing && (
                <div
                  className="mt-1.5 pl-6"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEventId(ev.id);
                      setNoteDraft(ev.note ?? "");
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] transition hover:text-[var(--accent-gold)]"
                  >
                    <Edit3 className="h-3 w-3" />
                    {ev.note ? "Edit Note" : "Add Note"}
                  </button>
                </div>
              )}
            </li>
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
          {FILTER_CHIPS.map((chip) => (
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
