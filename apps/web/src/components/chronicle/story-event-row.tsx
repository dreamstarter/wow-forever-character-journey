"use client";

import {
  Award,
  Camera,
  Check,
  Coins,
  Compass,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Hammer,
  HeartPulse,
  Home,
  Plane,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Star,
  Swords,
  Timer,
} from "lucide-react";
import type {
  ChronicleEventDto,
  ChronicleScreenshotDto,
  StaticItemDto,
} from "@/lib/chronicle/types";
import {
  formatCopperText,
  formatPlayed,
  formatShortDate,
  getClassColor,
  getItemQualityMeta,
  getWowheadItemUrl,
} from "@/lib/format/wow";

function renderEventHeadline(
  ev: ChronicleEventDto,
  staticItems: Record<number, StaticItemDto>,
) {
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
    case "CLOSE_CALL": {
      const rawPct = ev.payload?.hpPct;
      const hpPct =
        typeof rawPct === "number" && Number.isFinite(rawPct) ? rawPct.toFixed(1) : "≤15";
      const target =
        typeof ev.payload?.targetName === "string" && ev.payload.targetName.trim()
          ? ev.payload.targetName.trim()
          : null;
      return (
        <span className="font-semibold text-rose-300">
          Close Call! Survived at {hpPct}% HP{target ? ` vs ${target}` : ""}
        </span>
      );
    }
    case "BOSS_WIPE": {
      const bossName =
        (typeof ev.payload?.encounterName === "string" && ev.payload.encounterName.trim()) ||
        ev.note ||
        "Boss Encounter";
      const pull =
        typeof ev.payload?.pullIndex === "number" ? ` • Pull #${ev.payload.pullIndex}` : "";
      const dur =
        typeof ev.payload?.durationSeconds === "number" && ev.payload.durationSeconds > 0
          ? ` (${formatPlayed(ev.payload.durationSeconds)})`
          : "";
      return (
        <span className="font-semibold text-amber-300">
          Wipe on {bossName}
          {pull}
          {dur}
        </span>
      );
    }
    case "INSTANCE_SPLIT": {
      const instName =
        (typeof ev.payload?.instanceName === "string" && ev.payload.instanceName.trim()) ||
        ev.instanceName ||
        "Dungeon";
      const dur =
        typeof ev.payload?.durationSeconds === "number" ? ev.payload.durationSeconds : 0;
      const deathless = ev.payload?.deathless === true;
      return (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-sky-300">
            Cleared {instName} in {formatPlayed(dur)}
          </span>
          {deathless && (
            <span className="rounded border border-emerald-500/40 bg-emerald-950/50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">
              Deathless
            </span>
          )}
        </span>
      );
    }
    case "CRAFT_MASTERWORK": {
      const itemName =
        (typeof ev.payload?.itemName === "string" && ev.payload.itemName.trim()) ||
        ev.note ||
        "Masterwork Item";
      const qMeta = getItemQualityMeta(
        (ev.payload?.quality as number | string | undefined) ?? 3,
      );
      return (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-[var(--text-secondary)]">Crafted Masterwork:</span>
          <span className="font-semibold" style={{ color: qMeta.color }}>
            [{itemName}]
          </span>
        </span>
      );
    }
    case "REPUTATION_RANK_UP": {
      const factionName =
        typeof ev.payload?.factionName === "string" ? ev.payload.factionName : "Faction";
      const standingName =
        typeof ev.payload?.standingName === "string" ? ev.payload.standingName : "New Rank";
      return (
        <span className="font-semibold text-emerald-300">
          Reached {standingName} with {factionName}
        </span>
      );
    }
    case "HEARTH_BIND_CHANGE": {
      const loc =
        typeof ev.payload?.bindLocation === "string"
          ? ev.payload.bindLocation
          : ev.zoneName ?? "New Inn";
      return (
        <span className="font-semibold text-amber-200">
          Bound Hearthstone to {loc}
        </span>
      );
    }
    case "FLIGHT_PATH": {
      const from = typeof ev.payload?.startZone === "string" ? ev.payload.startZone : "Origin";
      const to = typeof ev.payload?.endZone === "string" ? ev.payload.endZone : ev.zoneName ?? "Destination";
      const dur = typeof ev.payload?.durationSeconds === "number" ? ev.payload.durationSeconds : 0;
      return (
        <span className="font-medium text-sky-200">
          Flew {from} → {to} {dur > 0 ? `(${formatPlayed(dur)})` : ""}
        </span>
      );
    }
    case "MILESTONE_SKILL": {
      const label =
        typeof ev.payload?.kind === "string" && ev.payload.kind === "weapon_skill"
          ? `${String(ev.payload?.skillName ?? "Weapon")} reached ${String(ev.payload?.threshold ?? "")}`
          : `Learned ${String(ev.payload?.name ?? ev.note ?? "Skill")}`;
      return <span className="font-semibold text-sky-300">{label}</span>;
    }
    case "CORPSE_RUN": {
      const ghost = typeof ev.payload?.ghostSeconds === "number" ? ev.payload.ghostSeconds : 0;
      const yards = typeof ev.payload?.corpseRunYards === "number" ? ev.payload.corpseRunYards : 0;
      return (
        <span className="font-medium text-zinc-300">
          Corpse run completed in {formatPlayed(ghost)}{yards > 0 ? ` (${yards.toLocaleString()} yd)` : ""}
        </span>
      );
    }
    case "DUEL_RESULT": {
      const won = ev.payload?.outcome === "win";
      const opp = typeof ev.payload?.opponentName === "string" ? ev.payload.opponentName : "Challenger";
      return (
        <span className={`font-semibold ${won ? "text-emerald-300" : "text-rose-300"}`}>
          {won ? `Duel Victory vs ${opp}` : `Lost Duel to ${opp}`}
        </span>
      );
    }
    case "COLLECTION_EARNED": {
      const kind = typeof ev.payload?.kind === "string" ? ev.payload.kind : "trophy";
      const name = String(ev.payload?.name ?? ev.note ?? "Trophy").replace("%s", "").trim();
      return (
        <span className="font-semibold text-purple-300">
          Earned {kind}: {name}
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
      return <span className="font-semibold text-rose-300">PvP Victory vs {target}</span>;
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
      const moneyReward = Number.isFinite(rawMoney) && rawMoney > 0 ? Math.round(rawMoney) : 0;
      return (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-amber-200">Completed {questTitle}</span>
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
      const delta = typeof ev.payload?.deltaCopper === "number" ? ev.payload.deltaCopper : 0;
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
    case "CLOSE_CALL":
      return <HeartPulse className="h-4 w-4 text-rose-400" />;
    case "BOSS_WIPE":
      return <Swords className="h-4 w-4 text-amber-400" />;
    case "INSTANCE_SPLIT":
      return <Timer className="h-4 w-4 text-sky-400" />;
    case "CRAFT_MASTERWORK":
      return <Hammer className="h-4 w-4 text-purple-300" />;
    case "REPUTATION_RANK_UP":
      return <Shield className="h-4 w-4 text-emerald-400" />;
    case "HEARTH_BIND_CHANGE":
      return <Home className="h-4 w-4 text-amber-300" />;
    case "FLIGHT_PATH":
      return <Plane className="h-4 w-4 text-sky-400" />;
    case "MILESTONE_SKILL":
      return <Sparkles className="h-4 w-4 text-sky-300" />;
    case "CORPSE_RUN":
      return <Skull className="h-4 w-4 text-zinc-400" />;
    case "DUEL_RESULT":
      return <Swords className="h-4 w-4 text-amber-400" />;
    case "COLLECTION_EARNED":
      return <Award className="h-4 w-4 text-purple-300" />;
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

interface StoryEventRowProps {
  ev: ChronicleEventDto;
  shot: ChronicleScreenshotDto | undefined;
  staticItems: Record<number, StaticItemDto>;
  isFuture: boolean;
  isSelected: boolean;
  isOwner: boolean;
  isEditing: boolean;
  noteDraft: string;
  savingNote: boolean;
  characterShareId?: string;
  characterIsPublic: boolean;
  copiedCard: boolean;
  onSelect: () => void;
  onOpenScreenshot: (id: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onNoteDraftChange: (value: string) => void;
  onSaveNote: () => void;
  onCopyCardLink: (url: string) => void;
}

export function StoryEventRow({
  ev,
  shot,
  staticItems,
  isFuture,
  isSelected,
  isOwner,
  isEditing,
  noteDraft,
  savingNote,
  characterShareId,
  characterIsPublic,
  copiedCard,
  onSelect,
  onOpenScreenshot,
  onStartEdit,
  onCancelEdit,
  onNoteDraftChange,
  onSaveNote,
  onCopyCardLink,
}: StoryEventRowProps) {
  return (
    <li
      onClick={onSelect}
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
            <div className="leading-snug">{renderEventHeadline(ev, staticItems)}</div>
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
          {formatShortDate(ev.occurredAt)}
        </span>
      </div>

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

      {(ev.note || (isOwner && isEditing)) && (
        <div className="mt-2.5 pl-6" onClick={(e) => e.stopPropagation()}>
          {isEditing ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                maxLength={500}
                value={noteDraft}
                onChange={(e) => onNoteDraftChange(e.target.value)}
                placeholder="Write a memory from this moment..."
                className="flex-1 rounded-md border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={onSaveNote}
                  className="inline-flex items-center gap-1 rounded bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-gold)]"
                >
                  <Check className="h-3 w-3" />
                  Save
                </button>
                <button
                  type="button"
                  onClick={onCancelEdit}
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
              onClick={() => {
                if (typeof window === "undefined") return;
                const cardUrl = `${window.location.origin}/api/og/milestone?shareId=${encodeURIComponent(
                  characterShareId,
                )}&kind=${ev.eventType === "DEATH" ? "fallen" : "level"}&eventId=${encodeURIComponent(
                  ev.id,
                )}&v=${ev.level}`;
                onCopyCardLink(cardUrl);
              }}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {copiedCard ? (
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
        <div className="mt-1.5 pl-6" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={onStartEdit}
            className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] transition hover:text-[var(--accent-gold)]"
          >
            <Edit3 className="h-3 w-3" />
            {ev.note ? "Edit Note" : "Add Note"}
          </button>
        </div>
      )}
    </li>
  );
}
