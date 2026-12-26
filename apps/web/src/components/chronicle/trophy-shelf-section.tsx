"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Award, Crown, Lock, Plane, Skull, Sparkles, Swords } from "lucide-react";
import type { ChronicleExtrasPayload, ChronicleTrophyItem } from "@/lib/chronicle/types";
import {
  formatClassName,
  formatPlayed,
  formatShortDate,
  getClassColor,
} from "@/lib/format/wow";

type ShelfTab = "mounts" | "pets" | "titles" | "rivalry";

interface TrophyShelfSectionProps {
  extras?: ChronicleExtrasPayload;
}

function TrophyCard({
  item,
  rarityUnlocked,
}: {
  item: ChronicleTrophyItem;
  rarityUnlocked: boolean;
}) {
  const displayName = item.name.replace("%s", "").trim() || item.name;
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 transition hover:border-[var(--border-brass)]/70">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
            {displayName}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
            {item.earnedLevel !== null && (
              <span className="font-mono-tabular text-[var(--accent-gold)]">
                Lv {item.earnedLevel}
              </span>
            )}
            {item.earnedZone && <span>{item.earnedZone}</span>}
            {item.earnedAt && (
              <span suppressHydrationWarning className="font-mono-tabular">
                {formatShortDate(item.earnedAt)}
              </span>
            )}
          </div>
        </div>
        {rarityUnlocked && item.rarityPct !== null && (
          <span className="shrink-0 rounded-full border border-purple-500/40 bg-purple-950/35 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-purple-200">
            {item.rarityPct.toFixed(1)}%
          </span>
        )}
      </div>
    </div>
  );
}

export function TrophyShelfSection({ extras }: TrophyShelfSectionProps) {
  const [activeTab, setActiveTab] = useState<ShelfTab>("mounts");

  const grouped = useMemo(() => {
    const items = extras?.trophies.items ?? [];
    return {
      mounts: items.filter((i) => i.kind === "mount"),
      pets: items.filter((i) => i.kind === "pet"),
      titles: items.filter((i) => i.kind === "title"),
    };
  }, [extras?.trophies.items]);

  if (!extras) {
    return null;
  }

  const hasTrophies =
    extras.trophies.mountsCount > 0 ||
    extras.trophies.petsCount > 0 ||
    extras.trophies.titlesCount > 0;
  const hasRivalry =
    extras.nemesisSummary.totalDeaths > 0 ||
    extras.duelSummary.total > 0 ||
    extras.flightSummary.totalFlights > 0;

  if (!hasTrophies && !hasRivalry) {
    return null;
  }

  const tabItems: Array<{ key: ShelfTab; label: string; count: number }> = [
    { key: "mounts", label: "Mounts", count: extras.trophies.mountsCount },
    { key: "pets", label: "Pets", count: extras.trophies.petsCount },
    { key: "titles", label: "Titles", count: extras.trophies.titlesCount },
    {
      key: "rivalry",
      label: "Nemesis & Duels",
      count: extras.nemesisSummary.totalDeaths + extras.duelSummary.total,
    },
  ];

  const isProUnlocked = extras.trophies.unlocked;

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold text-[var(--accent-gold)]">
            <Award className="h-5 w-5" />
            Trophy Case &amp; Rivalry Ledger
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Timestamped mounts, companions, titles, corpse-run stats, and 1v1 duel history.
          </p>
        </div>

        {!isProUnlocked && (
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-brass)]/60 bg-[var(--bg-canvas)] px-3 py-1.5 text-[11px] font-medium text-[var(--accent-gold)] transition hover:bg-[var(--bg-elevated)]"
          >
            <Lock className="h-3 w-3" />
            Unlock Rarity % &amp; Matchups with Solo Pro
          </Link>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        {tabItems.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono-tabular text-[10px] opacity-75">({tab.count})</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        {activeTab === "mounts" &&
          (grouped.mounts.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {grouped.mounts.map((item) => (
                <TrophyCard
                  key={`mount-${item.collectionId}`}
                  item={item}
                  rarityUnlocked={isProUnlocked}
                />
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              No mounts recorded yet — sync in-game after learning a mount.
            </p>
          ))}

        {activeTab === "pets" &&
          (grouped.pets.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {grouped.pets.map((item) => (
                <TrophyCard
                  key={`pet-${item.collectionId}`}
                  item={item}
                  rarityUnlocked={isProUnlocked}
                />
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              No companion pets recorded yet.
            </p>
          ))}

        {activeTab === "titles" &&
          (grouped.titles.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {grouped.titles.map((item) => (
                <TrophyCard
                  key={`title-${item.collectionId}`}
                  item={item}
                  rarityUnlocked={isProUnlocked}
                />
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              No character titles unlocked yet.
            </p>
          ))}

        {activeTab === "rivalry" && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-rose-800/45 bg-rose-950/20 p-3.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-200/80">
                  <Skull className="h-3.5 w-3.5 text-rose-400" />
                  Top Nemesis
                </div>
                <div className="mt-1 truncate text-sm font-bold text-[var(--text-primary)]">
                  {extras.nemesisSummary.topNemesis?.name ?? "None yet"}
                </div>
                <div className="mt-0.5 font-mono-tabular text-[11px] text-rose-300">
                  {extras.nemesisSummary.topNemesis
                    ? `${extras.nemesisSummary.topNemesis.kills} kill(s) • ${extras.nemesisSummary.topNemesis.lastZone ?? "Azeroth"}`
                    : `${extras.nemesisSummary.totalDeaths} total deaths`}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                <div className="text-[11px] text-[var(--text-secondary)]">Ghost &amp; Corpse Run</div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-[var(--text-primary)]">
                  {formatPlayed(extras.nemesisSummary.totalGhostSeconds)}
                </div>
                <div className="mt-0.5 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                  {extras.nemesisSummary.totalCorpseRunYards.toLocaleString()} yd run back
                </div>
              </div>

              <div className="rounded-xl border border-amber-700/45 bg-amber-950/20 p-3.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-200/85">
                  <Swords className="h-3.5 w-3.5 text-amber-400" />
                  1v1 Duel Record
                </div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-[var(--text-primary)]">
                  {extras.duelSummary.wins}W – {extras.duelSummary.losses}L ({extras.duelSummary.winRatePct}%)
                </div>
                <div className="mt-0.5 font-mono-tabular text-[11px] text-amber-300">
                  Best streak: {extras.duelSummary.bestWinStreak}W
                </div>
              </div>

              <div className="rounded-xl border border-sky-700/45 bg-sky-950/20 p-3.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-200/85">
                  <Plane className="h-3.5 w-3.5 text-sky-400" />
                  Flight Paths
                </div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-[var(--text-primary)]">
                  {extras.flightSummary.totalFlights} ride{extras.flightSummary.totalFlights === 1 ? "" : "s"}
                </div>
                <div className="mt-0.5 font-mono-tabular text-[11px] text-sky-300">
                  {extras.flightSummary.estimatedAirMiles} air miles • {formatPlayed(extras.flightSummary.totalFlightSeconds)}
                </div>
              </div>
            </div>

            {extras.duelSummary.unlocked && extras.duelSummary.classMatchups.length > 0 && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-gold)]">
                  <Crown className="h-3.5 w-3.5" />
                  Class Matchup Matrix
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {extras.duelSummary.classMatchups.map((m) => (
                    <div
                      key={m.classFile}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                    >
                      <span style={{ color: getClassColor(m.classFile) }} className="font-semibold">
                        {formatClassName(m.classFile)}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                        {m.wins}W–{m.losses}L ({m.winRatePct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!extras.duelSummary.unlocked && extras.duelSummary.total > 0 && (
              <div className="flex items-center justify-between rounded-xl border border-dashed border-[var(--border-brass)]/50 bg-[var(--bg-canvas)] px-4 py-3 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" />
                  Class matchup matrix, Skull Mortality Heatmap, and flight-path map arcs unlock with Solo Pro.
                </span>
                <Link href="/pricing" className="font-semibold text-[var(--accent-gold)] hover:underline">
                  Upgrade
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
