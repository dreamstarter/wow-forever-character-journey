"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CharacterAvatar } from "@/components/ui/character-avatar";
import { CornerBrackets } from "@/components/ui/ornaments";
import { RulesetBadge } from "@/components/ui/ruleset-badge";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  formatRaceName,
  getChronicleSharePath,
  getClassColor,
} from "@/lib/format/wow";

interface FeaturedChronicleCardProps {
  featured: RosterCharacterSummary | null;
}

export function FeaturedChronicleCard({ featured }: FeaturedChronicleCardProps) {
  if (!featured) {
    return (
      <div className="relative rounded-xl border border-[var(--border-brass)]/50 bg-[#0c1018]/90 p-5 text-center shadow-[0_14px_36px_rgba(0,0,0,0.5)]">
        <CornerBrackets tone="gold" size="md" />
        <Image
          src="/brand/hearth-and-trail-icon.png"
          alt="Hearth and Trail Emblem"
          width={64}
          height={64}
          className="mx-auto h-16 w-16 rounded-xl border border-[var(--border-brass)]/70 object-cover shadow-[0_0_24px_rgba(229,184,92,0.25)]"
        />
        <div className="mt-3 font-display text-base font-semibold text-[var(--text-primary)]">
          Built for WoW: Forever
        </div>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Realmless slugs, Battle.net Forever Armory hydration, and permanent Hardcore
          memorial archives.
        </p>
      </div>
    );
  }

  const featColor = getClassColor(featured.classFile);
  const featPath = getChronicleSharePath(featured);

  return (
    <div className="relative rounded-xl border border-[var(--border-brass)]/50 bg-[#0c1018]/90 p-5 shadow-[0_14px_36px_rgba(0,0,0,0.5)]">
      <CornerBrackets tone={featured.isHardcore ? "crimson" : "gold"} size="md" />

      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="font-mono-tabular text-[10px] font-semibold tracking-widest text-[var(--accent-gold)] uppercase">
          Featured Chronicle
        </span>
        <RulesetBadge rulesetSlug={featured.rulesetSlug} isHardcore={featured.isHardcore} />
      </div>

      <div className="flex items-center gap-3.5">
        <CharacterAvatar
          avatarUrl={featured.avatarUrl}
          firstName={featured.firstName}
          surname={featured.surname}
          classFile={featured.classFile}
          isHardcore={featured.isHardcore}
          sizeClass="h-14 w-14"
          textClass="font-display text-lg font-bold"
          borderClass={featured.isHardcore ? "border-red-500" : "border-[var(--border-brass)]"}
        />
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-lg font-semibold text-[var(--text-primary)]">
            {featured.firstName} {featured.surname}
          </div>
          <div className="truncate text-xs text-[var(--text-secondary)]">
            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
              Lv {featured.currentLevel}
            </span>{" "}
            {formatRaceName(featured.raceFile)}{" "}
            <span style={{ color: featColor }} className="font-medium">
              {formatClassName(featured.classFile)}
            </span>
          </div>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 p-2.5 text-xs">
        <div>
          <dt className="text-[10px] text-[var(--text-secondary)] uppercase">/played</dt>
          <dd className="mt-0.5 font-mono-tabular font-semibold text-[var(--text-primary)]">
            {formatPlayed(featured.totalPlayedSeconds)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] text-[var(--text-secondary)] uppercase">Coin</dt>
          <dd className="mt-0.5 truncate font-mono-tabular font-semibold text-amber-200">
            {formatCopperText(featured.currentMoneyCopper)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] text-[var(--text-secondary)] uppercase">Zone</dt>
          <dd className="mt-0.5 truncate font-medium text-[var(--text-primary)]">
            {featured.lastZone ?? "Azeroth"}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]/80 pt-3 text-xs">
        <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
          {featured.counts.events} milestones • {featured.counts.snapshots} gear scans
        </span>
        <Link
          href={featPath}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-[var(--accent-gold)] transition hover:underline"
        >
          <span>Open this Chronicle</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
