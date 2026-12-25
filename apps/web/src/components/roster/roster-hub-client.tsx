"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Flame, Search, Skull, Sparkles } from "lucide-react";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import {
  PINNED_MAIN_STORAGE_KEY,
  sortRosterCharacters,
} from "@/lib/chronicle/roster-sort";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import { CURSEFORGE_ADDON_URL } from "@/lib/downloads";
import { formatPlayed, getChronicleSharePath, RULESET_OPTIONS } from "@/lib/format/wow";
import { CharacterCard } from "./character-card";
import { FeaturedChronicleCard } from "./featured-chronicle-card";
import { LandingFeatureShowcase } from "./landing-feature-showcase";

interface RosterHubClientProps {
  isAuthenticated: boolean;
  bnetBattletag: string | null;
  ownedCharacters: RosterCharacterSummary[];
  publicShowcase: RosterCharacterSummary[];
}

export function RosterHubClient({
  isAuthenticated,
  bnetBattletag,
  ownedCharacters,
  publicShowcase,
}: RosterHubClientProps) {
  const [hardcoreOnly, setHardcoreOnly] = useState(false);
  const [rulesetFilter, setRulesetFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [pinnedMainId, setPinnedMainId] = useState<string | null>(null);
  const { isCopied, copy } = useCopyToClipboard();
  const [ownedList, setOwnedList] = useState<RosterCharacterSummary[]>(ownedCharacters);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PINNED_MAIN_STORAGE_KEY);
      if (saved) setPinnedMainId(saved);
    } catch {
      // Ignore storage access errors in private browsing
    }
  }, []);

  function handleTogglePinMain(characterId: string) {
    setPinnedMainId((prev) => {
      const next = prev === characterId ? null : characterId;
      try {
        if (next) {
          window.localStorage.setItem(PINNED_MAIN_STORAGE_KEY, next);
        } else {
          window.localStorage.removeItem(PINNED_MAIN_STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  const filteredOwned = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = ownedList.filter((char) => {
      if (hardcoreOnly && !char.isHardcore) return false;
      if (rulesetFilter !== "all" && char.rulesetSlug.toLowerCase() !== rulesetFilter) return false;
      if (q) {
        const full = `${char.firstName} ${char.surname} ${char.guildName ?? ""} ${char.lastZone ?? ""}`.toLowerCase();
        if (!full.includes(q)) return false;
      }
      return true;
    });
    return sortRosterCharacters(filtered, pinnedMainId);
  }, [ownedList, hardcoreOnly, rulesetFilter, query, pinnedMainId]);

  const stats = useMemo(() => {
    const totalPlayed = ownedList.reduce((acc, c) => acc + c.totalPlayedSeconds, 0);
    const hcAlive = ownedList.filter((c) => c.isHardcore && c.hcStatus === "alive").length;
    const hcFallen = ownedList.filter((c) => c.isHardcore && c.hcStatus === "fallen").length;
    const totalEvents = ownedList.reduce((acc, c) => acc + c.counts.events, 0);
    return { totalPlayed, hcAlive, hcFallen, totalEvents };
  }, [ownedList]);

  function copyShareUrl(char: RosterCharacterSummary) {
    const path = getChronicleSharePath(char);
    const fullUrl = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    void copy(fullUrl, char.id);
  }

  return (
    <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <section className="hat-card-sheen relative mb-8 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-gradient-to-br from-[#161e2e]/95 via-[var(--bg-surface)]/95 to-[#0d121b]/95 p-6 shadow-[0_20px_50px_rgba(0,0,0,0.42)] sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-[var(--accent-gold)]/10 blur-3xl"
        />

        {isAuthenticated ? (
          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-brass)]/75 bg-[var(--bg-canvas)]/90 px-3 py-1 text-[11px] font-medium tracking-widest text-[var(--accent-gold)] uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                WoW: Forever Cartographic Chronicle
              </div>
              <h1 className="font-display text-3xl font-bold tracking-wide text-[var(--text-primary)] sm:text-4xl">
                Your Azerothian Roster
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
                Trace every ding, dungeon run, Hardcore trial, and piece of gear from Level 1
                to 60+—combining local SavedVariables telemetry with Blizzard Forever Armory
                hydration.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
              <Link
                href="/sync"
                className="hat-btn-gold inline-flex shrink-0 items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
              >
                <span>Open Sync Center</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/hall-of-the-fallen"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-800/70 bg-red-950/35 px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-red-200 transition hover:bg-red-900/45"
              >
                <Skull className="h-3.5 w-3.5 text-red-400" />
                Hall of the Fallen
              </Link>
            </div>
          </div>
        ) : (
          <div className="relative grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-brass)]/75 bg-[var(--bg-canvas)]/90 px-3 py-1 text-[11px] font-medium tracking-widest text-[var(--accent-gold)] uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                WoW: Forever Cartographic Chronicle
              </div>
              <h1 className="font-display text-3xl font-bold tracking-wide text-[var(--text-primary)] sm:text-5xl">
                Hearth and Trail
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                An archival trail atlas, 19-slot Time Machine paper-doll, and Hardcore memorial
                keeper for <span className="text-[var(--text-primary)]">World of Warcraft: Forever</span>.
                Sync your local SavedVariables &amp; screenshots or explore live community Chronicles below.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
                <Link
                  href="/sync"
                  className="hat-btn-gold inline-flex shrink-0 items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
                >
                  <span>Start Your Chronicle</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/hall-of-the-fallen"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-800/70 bg-red-950/35 px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-red-200 transition hover:bg-red-900/45"
                >
                  <Skull className="h-3.5 w-3.5 text-red-400" />
                  Hall of the Fallen
                </Link>
                <Link
                  href="/login?next=/"
                  className="inline-flex shrink-0 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 px-4 py-2.5 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] transition hover:border-[var(--border-brass)]"
                >
                  Sign In
                </Link>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                <a
                  href={CURSEFORGE_ADDON_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent-gold)] transition hover:underline"
                >
                  <span>CurseForge #1877080</span>
                  <ExternalLink className="h-3 w-3 opacity-70" />
                </a>
                <span>•</span>
                <span>Free &amp; MIT Open Source</span>
                <span>•</span>
                <span>Zero-UI Patch 12.0 Addon</span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <FeaturedChronicleCard featured={publicShowcase[0] ?? null} />
            </div>
          </div>
        )}

        {isAuthenticated && (
          <div className="relative mt-6 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-4">
            <div className="hat-card-sheen rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Synced Heroes</div>
              <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                {ownedList.length}
              </div>
            </div>
            <div className="hat-card-sheen rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Total /played</div>
              <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-[var(--accent-gold)]">
                {formatPlayed(stats.totalPlayed)}
              </div>
            </div>
            <div className="hat-card-sheen rounded-lg border border-red-900/40 bg-red-950/15 px-3.5 py-2.5">
              <div className="text-[11px] text-red-200/80">Hardcore Status</div>
              <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-red-200">
                {stats.hcAlive} Alive • {stats.hcFallen} Fallen
              </div>
            </div>
            <div className="hat-card-sheen rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Battle.net Link</div>
              <div className="mt-0.5 truncate font-mono-tabular text-sm font-semibold text-[var(--text-primary)]">
                {bnetBattletag ? (
                  <span className="text-sky-300">{bnetBattletag}</span>
                ) : (
                  <Link href="/api/auth/battlenet/connect" className="text-[var(--accent-gold)] underline">
                    Discover Roster →
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {isAuthenticated && (
        <section className="mb-12">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setHardcoreOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  hardcoreOnly
                    ? "border-red-500 bg-red-900/60 text-red-100"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-red-700/60 hover:text-red-200"
                }`}
              >
                <Flame className="h-3.5 w-3.5 text-red-400" />
                Hardcore Only
              </button>

              <button
                type="button"
                onClick={() => setRulesetFilter("all")}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  rulesetFilter === "all"
                    ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                All Rulesets
              </button>
              {RULESET_OPTIONS.map((opt) => (
                <button
                  key={opt.slug}
                  type="button"
                  onClick={() => setRulesetFilter(opt.slug)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    rulesetFilter === opt.slug
                      ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter hero or zone..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--border-brass)] focus:outline-none sm:w-56"
              />
            </div>
          </div>

          {filteredOwned.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-10 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {ownedList.length === 0
                  ? "No characters synced yet."
                  : "No characters match the active filters."}
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                {ownedList.length === 0
                  ? "Connect your _forever_ folder in Sync Center or link Battle.net to populate your roster."
                  : "Clear your ruleset or search filter to view all characters."}
              </p>
              {ownedList.length === 0 && (
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <Link
                    href="/sync"
                    className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)]"
                  >
                    Go to Sync Center
                  </Link>
                  <Link
                    href="/api/auth/battlenet/connect"
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-primary)]"
                  >
                    Connect Battle.net Roster
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filteredOwned.map((char) => (
                <CharacterCard
                  key={char.id}
                  char={char}
                  isOwned
                  isPinnedMain={char.id === pinnedMainId}
                  onTogglePinMain={handleTogglePinMain}
                  copied={isCopied(char.id)}
                  onCopyShare={copyShareUrl}
                  onRemoved={(id) => {
                    setOwnedList((prev) => prev.filter((item) => item.id !== id));
                    if (pinnedMainId === id) {
                      handleTogglePinMain(id);
                    }
                  }}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <section>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              Public Community Chronicles
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Read-only journeys shared publicly by WoW: Forever adventurers.
            </p>
          </div>
          <Link
            href="/hall-of-the-fallen"
            className="shrink-0 whitespace-nowrap text-xs font-medium text-red-300 hover:underline"
          >
            Browse Fallen Hardcore Memorials →
          </Link>
        </div>

        {publicShowcase.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-xs text-[var(--text-secondary)]">
            No public Chronicles have been shared yet. Toggle{" "}
            <strong className="text-[var(--text-primary)]">Public</strong> on any synced character
            in{" "}
            <Link href="/settings" className="text-[var(--accent-gold)] underline">
              Settings
            </Link>{" "}
            to publish a read-only link.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {publicShowcase.map((char) => (
              <CharacterCard
                key={char.id}
                char={char}
                isOwned={false}
                copied={isCopied(char.id)}
                onCopyShare={copyShareUrl}
              />
            ))}
          </div>
        )}
      </section>

      {!isAuthenticated && <LandingFeatureShowcase />}
    </main>
  );
}
