"use client";

import Link from "next/link";
import {
  Check,
  Clock,
  Coins,
  ExternalLink,
  Globe,
  Lock,
  MapPin,
  Share2,
  ShieldCheck,
  Skull,
  Star,
  Users,
} from "lucide-react";
import { RemoveCharacterButton } from "@/components/characters/remove-character-button";
import { CharacterAvatar } from "@/components/ui/character-avatar";
import { RulesetBadge } from "@/components/ui/ruleset-badge";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import { buildGuildChroniclePath } from "@/lib/community/slugs";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  formatRaceName,
  getChronicleSharePath,
  getClassColor,
} from "@/lib/format/wow";

interface CharacterCardProps {
  char: RosterCharacterSummary;
  isOwned: boolean;
  isPinnedMain?: boolean;
  copied: boolean;
  onCopyShare: (char: RosterCharacterSummary) => void;
  onTogglePinMain?: (characterId: string) => void;
  onRemoved?: (characterId: string) => void;
}

export function CharacterCard({
  char,
  isOwned,
  isPinnedMain = false,
  copied,
  onCopyShare,
  onTogglePinMain,
  onRemoved,
}: CharacterCardProps) {
  const classColor = getClassColor(char.classFile);
  const isFallen = char.isHardcore && char.hcStatus === "fallen";
  const ownerHref = isOwned
    ? `/c/${char.region.toLowerCase()}/${char.slug}`
    : getChronicleSharePath(char);
  const factionBorder =
    char.faction.toLowerCase() === "horde" ? "border-red-500/40" : "border-blue-500/40";

  const topAccentStyle = char.isHardcore
    ? { background: "linear-gradient(90deg, #dc2626 0%, #f87171 55%, transparent 100%)" }
    : { background: `linear-gradient(90deg, ${classColor} 0%, ${classColor}55 65%, transparent 100%)` };

  const guildHref =
    char.guildName && char.guildSlug
      ? buildGuildChroniclePath(char.region, char.faction, char.guildSlug)
      : null;

  return (
    <article
      className={`hat-card-sheen group relative flex flex-col justify-between overflow-hidden rounded-xl border p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)] ${
        isFallen
          ? "border-red-900/70 bg-gradient-to-b from-[#1a1116] to-[var(--bg-surface)] hover:border-red-500/65"
          : char.isHardcore
            ? "border-red-800/50 bg-[var(--bg-surface)] hover:border-red-500/70"
            : isPinnedMain
              ? "border-[var(--border-brass)]/80 bg-[var(--bg-surface)] hover:border-[var(--accent-gold)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-brass)]"
      }`}
    >
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px]" style={topAccentStyle} />

      <div>
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <CharacterAvatar
              avatarUrl={char.avatarUrl}
              firstName={char.firstName}
              surname={char.surname}
              classFile={char.classFile}
              isHardcore={char.isHardcore}
              isFallen={isFallen}
              sizeClass="h-13 w-13"
              textClass="font-display text-lg font-bold"
              imgClassName={isFallen ? "contrast-125" : ""}
              borderClass={
                char.isHardcore
                  ? "border-red-500 shadow-[0_0_16px_rgba(220,38,38,0.28)]"
                  : factionBorder
              }
            />

            <div className="min-w-0 flex-1">
              <Link
                href={ownerHref}
                className="block font-display text-base font-semibold tracking-wide text-[var(--text-primary)] transition group-hover:text-[var(--accent-gold)] sm:text-[17px]"
              >
                {char.firstName}
              </Link>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                  Lv {char.currentLevel}
                </span>{" "}
                {formatRaceName(char.raceFile)}{" "}
                <span style={{ color: classColor }} className="font-medium">
                  {formatClassName(char.classFile)}
                </span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isOwned && onTogglePinMain && (
              <button
                type="button"
                aria-pressed={isPinnedMain}
                aria-label={
                  isPinnedMain
                    ? `Unpin ${char.firstName} as Main`
                    : `Pin ${char.firstName} as Main`
                }
                title={isPinnedMain ? "Pinned as Main (click to unpin)" : "Pin as Main"}
                onClick={() => onTogglePinMain(char.id)}
                className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition ${
                  isPinnedMain
                    ? "border-[var(--border-brass)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)] shadow-[0_0_10px_rgba(229,184,92,0.2)]"
                    : "border-[var(--border-subtle)]/80 bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)]/75 hover:border-[var(--border-brass)]/70 hover:text-[var(--accent-gold)]"
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${isPinnedMain ? "fill-current" : ""}`} />
              </button>
            )}
            <RulesetBadge rulesetSlug={char.rulesetSlug} isHardcore={char.isHardcore} size="sm" />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
          {char.isHardcore && (
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${
                isFallen
                  ? "border-red-700/60 bg-red-950/60 text-red-200"
                  : "border-emerald-700/50 bg-emerald-950/40 text-emerald-200"
              }`}
            >
              <Skull className="h-3 w-3" />
              {isFallen
                ? `Fallen at Lv ${char.fallenLevel ?? char.currentLevel}`
                : "Hardcore • Alive"}
            </span>
          )}

          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono-tabular text-[var(--text-secondary)]">
            {char.region.toUpperCase()}
            {char.surname ? ` • ${char.surname}` : ""}
            {` • ${char.faction.toUpperCase()}`}
          </span>

          {guildHref && char.guildName && (
            <Link
              href={guildHref}
              title={`Open <${char.guildName}> Guild Hall`}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-brass)]/65 bg-[var(--accent-gold)]/10 px-2 py-0.5 font-medium text-[var(--accent-gold)] transition hover:border-[var(--accent-gold)] hover:bg-[var(--accent-gold)]/20"
            >
              <Users className="h-3 w-3 shrink-0" />
              <span>&lt;{char.guildName}&gt;</span>
            </Link>
          )}

          {char.bnetVerifiedOwner && (
            <span
              title="Battle.net Verified Owner"
              className="inline-flex items-center gap-1 rounded-md border border-sky-700/50 bg-sky-950/40 px-2 py-0.5 text-sky-200"
            >
              <ShieldCheck className="h-3 w-3" />
              Verified
            </span>
          )}

          {isOwned && (
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${
                char.isPublic
                  ? "border-amber-700/50 bg-amber-950/30 text-amber-200"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
              }`}
            >
              {char.isPublic ? (
                <>
                  <Globe className="h-3 w-3" /> Public
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" /> Private
                </>
              )}
            </span>
          )}
        </div>

        {isFallen && char.fallenZone && (
          <p className="mt-3 rounded-lg border border-red-900/50 bg-red-950/25 px-3 py-2 text-xs text-red-200">
            Fallen in <span className="font-semibold">{char.fallenZone}</span>
            {char.fallenKiller ? ` — Slain by ${char.fallenKiller}` : ""}
          </p>
        )}

        <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-2.5 text-xs">
          <div>
            <dt className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)] uppercase">
              <Clock className="h-3 w-3 text-[var(--accent-gold)]" />
              /played
            </dt>
            <dd className="mt-0.5 font-mono-tabular font-medium text-[var(--text-primary)]">
              {formatPlayed(char.totalPlayedSeconds)}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)] uppercase">
              <Coins className="h-3 w-3 text-amber-400" />
              Coin
            </dt>
            <dd className="mt-0.5 truncate font-mono-tabular font-medium text-amber-200">
              {formatCopperText(char.currentMoneyCopper)}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)] uppercase">
              <MapPin className="h-3 w-3 text-sky-400" />
              Zone
            </dt>
            <dd className="mt-0.5 truncate font-medium text-[var(--text-primary)]">
              {char.lastZone ?? "Azeroth"}
            </dd>
          </div>
        </dl>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
          <span className="rounded-md border border-[var(--border-subtle)]/80 bg-[var(--bg-canvas)]/75 px-2 py-0.5">
            <strong className="text-[var(--text-primary)]">{char.counts.events}</strong> events
          </span>
          <span className="rounded-md border border-[var(--border-subtle)]/80 bg-[var(--bg-canvas)]/75 px-2 py-0.5">
            <strong className="text-[var(--text-primary)]">{char.counts.snapshots}</strong> snapshots
          </span>
          <span className="rounded-md border border-[var(--border-subtle)]/80 bg-[var(--bg-canvas)]/75 px-2 py-0.5">
            <strong className="text-[var(--text-primary)]">{char.counts.screenshots}</strong> shots
          </span>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
        <Link
          href={ownerHref}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-brass)]/80 bg-[var(--accent-gold)]/14 px-3 py-2 text-xs font-semibold text-[var(--accent-gold)] shadow-[inset_0_1px_0_rgba(247,220,148,0.18)] transition hover:border-[var(--accent-gold)] hover:bg-[var(--accent-gold)]/24 hover:text-[#fde68a] hover:shadow-[0_0_18px_rgba(229,184,92,0.22)]"
        >
          <span>Open Chronicle</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>

        {char.isPublic ? (
          <button
            type="button"
            onClick={() => onCopyShare(char)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-transparent bg-transparent px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)]/85 transition hover:border-[var(--border-subtle)] hover:bg-[var(--bg-canvas)]/70 hover:text-[var(--text-primary)]"
            title="Copy public read-only Chronicle URL"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </>
            )}
          </button>
        ) : (
          isOwned && (
            <Link
              href="/settings"
              className="inline-flex items-center gap-1 rounded-lg border border-transparent bg-transparent px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)]/85 transition hover:border-[var(--border-subtle)] hover:bg-[var(--bg-canvas)]/70 hover:text-[var(--text-primary)]"
              title="Make character public in Settings to share"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Share</span>
            </Link>
          )
        )}

        {isOwned && onRemoved && (
          <RemoveCharacterButton
            character={char}
            onRemoved={onRemoved}
            label=""
            className="inline-flex items-center justify-center rounded-lg border border-red-900/40 bg-red-950/20 p-2 text-red-300/80 transition hover:border-red-600/60 hover:bg-red-900/40 hover:text-red-100"
          />
        )}
      </div>
    </article>
  );
}
