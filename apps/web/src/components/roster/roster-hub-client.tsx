"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Check,
  Clock,
  Coins,
  Download,
  ExternalLink,
  Flame,
  Globe,
  Lock,
  Map as MapIcon,
  MapPin,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Skull,
  Sparkles,
  Trash2,
} from "lucide-react";
import { CornerBrackets, SectionDivider } from "@/components/ui/ornaments";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import {
  CURSEFORGE_ADDON_URL,
  WATCHER_RELEASE_DOWNLOAD_URL,
} from "@/lib/downloads";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  formatRaceName,
  getChronicleSharePath,
  getClassColor,
  getRulesetBadge,
} from "@/lib/format/wow";

interface RosterHubClientProps {
  isAuthenticated: boolean;
  bnetBattletag: string | null;
  ownedCharacters: RosterCharacterSummary[];
  publicShowcase: RosterCharacterSummary[];
}

const RULESET_FILTER_OPTIONS = [
  { key: "all", label: "All Rulesets" },
  { key: "normal", label: "Normal" },
  { key: "pvp", label: "PvP" },
  { key: "rp", label: "RP" },
  { key: "rp-pvp", label: "RP-PvP" },
  { key: "hardcore", label: "Hardcore" },
] as const;

export function RosterHubClient({
  isAuthenticated,
  bnetBattletag,
  ownedCharacters,
  publicShowcase,
}: RosterHubClientProps) {
  const [hardcoreOnly, setHardcoreOnly] = useState(false);
  const [rulesetFilter, setRulesetFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [ownedList, setOwnedList] = useState<RosterCharacterSummary[]>(ownedCharacters);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredOwned = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ownedList.filter((char) => {
      if (hardcoreOnly && !char.isHardcore) return false;
      if (rulesetFilter !== "all" && char.rulesetSlug.toLowerCase() !== rulesetFilter) return false;
      if (q) {
        const full = `${char.firstName} ${char.surname} ${char.lastZone ?? ""}`.toLowerCase();
        if (!full.includes(q)) return false;
      }
      return true;
    });
  }, [ownedList, hardcoreOnly, rulesetFilter, query]);

  const stats = useMemo(() => {
    const totalPlayed = ownedList.reduce((acc, c) => acc + c.totalPlayedSeconds, 0);
    const hcAlive = ownedList.filter((c) => c.isHardcore && c.hcStatus === "alive").length;
    const hcFallen = ownedList.filter((c) => c.isHardcore && c.hcStatus === "fallen").length;
    const totalEvents = ownedList.reduce((acc, c) => acc + c.counts.events, 0);
    return { totalPlayed, hcAlive, hcFallen, totalEvents };
  }, [ownedList]);

  async function removeOwnedCharacter(char: RosterCharacterSummary) {
    setDeletingId(char.id);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(char.region)}/${encodeURIComponent(char.slug)}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setOwnedList((prev) => prev.filter((item) => item.id !== char.id));
        setConfirmDeleteId(null);
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function copyShareUrl(char: RosterCharacterSummary) {
    const path = getChronicleSharePath(char);
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(char.id);
      setTimeout(() => setCopiedId((prev) => (prev === char.id ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  }

  function renderCharacterCard(char: RosterCharacterSummary, isOwned: boolean) {
    const classColor = getClassColor(char.classFile);
    const rulesetBadge = getRulesetBadge(char.rulesetSlug);
    const isFallen = char.isHardcore && char.hcStatus === "fallen";
    const ownerHref = isOwned
      ? `/c/${char.region.toLowerCase()}/${char.slug}`
      : getChronicleSharePath(char);
    const factionBorder =
      char.faction.toLowerCase() === "horde"
        ? "border-red-500/40"
        : "border-blue-500/40";

    const topAccentStyle = char.isHardcore
      ? { background: "linear-gradient(90deg, #dc2626 0%, #f87171 55%, transparent 100%)" }
      : { background: `linear-gradient(90deg, ${classColor} 0%, ${classColor}55 65%, transparent 100%)` };

    return (
      <article
        key={char.id}
        className={`hat-card-sheen group relative flex flex-col justify-between overflow-hidden rounded-xl border p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)] ${
          isFallen
            ? "border-red-900/70 bg-gradient-to-b from-[#1a1116] to-[var(--bg-surface)] hover:border-red-500/65"
            : char.isHardcore
              ? "border-red-800/50 bg-[var(--bg-surface)] hover:border-red-500/70"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-brass)]"
        }`}
      >
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px]" style={topAccentStyle} />

        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <div
                className={`relative flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-[var(--bg-elevated)] ${
                  char.isHardcore
                    ? "border-red-500 shadow-[0_0_16px_rgba(220,38,38,0.28)]"
                    : factionBorder
                }`}
              >
                {char.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={char.avatarUrl}
                    alt={`${char.firstName} ${char.surname}`}
                    className={`h-full w-full object-cover ${isFallen ? "grayscale contrast-125" : ""}`}
                  />
                ) : (
                  <span
                    className="font-display text-lg font-bold"
                    style={{ color: classColor }}
                  >
                    {char.firstName.slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <Link
                  href={ownerHref}
                  className="block truncate font-display text-base font-semibold tracking-wide text-[var(--text-primary)] transition group-hover:text-[var(--accent-gold)] sm:text-[17px]"
                >
                  {char.firstName} {char.surname}
                </Link>
                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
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

            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: rulesetBadge.bg,
                color: rulesetBadge.text,
                borderColor: rulesetBadge.border,
              }}
            >
              {char.isHardcore && <Skull className="h-3 w-3" />}
              {rulesetBadge.label}
            </span>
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

            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono-tabular text-[var(--text-secondary)] uppercase">
              {char.region} • {char.faction}
            </span>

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
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
          >
            <span>Open Chronicle</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>

          {char.isPublic ? (
            <button
              type="button"
              onClick={() => copyShareUrl(char)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
              title="Copy public read-only Chronicle URL"
            >
              {copiedId === char.id ? (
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
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
                title="Make character public in Settings to share"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Share</span>
              </Link>
            )
          )}

          {isOwned &&
            (confirmDeleteId === char.id ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={deletingId === char.id}
                  onClick={() => removeOwnedCharacter(char)}
                  className="rounded-lg border border-red-600 bg-red-900/70 px-2.5 py-2 text-[11px] font-semibold text-red-100"
                >
                  {deletingId === char.id ? "..." : "Confirm"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="rounded-lg border border-[var(--border-subtle)] px-2 py-2 text-[11px] text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(char.id)}
                className="inline-flex items-center justify-center rounded-lg border border-red-900/40 bg-red-950/20 p-2 text-red-300/80 transition hover:border-red-600/60 hover:bg-red-900/40 hover:text-red-100"
                title="Remove character from roster"
                aria-label={`Remove ${char.firstName} ${char.surname}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ))}
        </div>
      </article>
    );
  }

  const featuredShowcase = publicShowcase[0] ?? null;

  return (
    <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Hero / Hub Stage */}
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

            {/* Right Column: Live Featured Chronicle Preview framed in gold L-brackets */}
            <div className="lg:col-span-5">
              {featuredShowcase ? (
                (() => {
                  const featColor = getClassColor(featuredShowcase.classFile);
                  const featBadge = getRulesetBadge(featuredShowcase.rulesetSlug);
                  const featPath = getChronicleSharePath(featuredShowcase);
                  return (
                    <div className="relative rounded-xl border border-[var(--border-brass)]/50 bg-[#0c1018]/90 p-5 shadow-[0_14px_36px_rgba(0,0,0,0.5)]">
                      <CornerBrackets tone={featuredShowcase.isHardcore ? "crimson" : "gold"} size="md" />

                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-[10px] font-semibold tracking-widest text-[var(--accent-gold)] uppercase">
                          Featured Chronicle
                        </span>
                        <span
                          className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: featBadge.bg,
                            color: featBadge.text,
                            borderColor: featBadge.border,
                          }}
                        >
                          {featuredShowcase.isHardcore && <Skull className="h-2.5 w-2.5" />}
                          {featBadge.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-3.5">
                        <div
                          className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-[var(--bg-elevated)]"
                          style={{
                            borderColor: featuredShowcase.isHardcore ? "#ef4444" : featColor,
                            boxShadow: `0 0 20px ${featColor}33`,
                          }}
                        >
                          {featuredShowcase.avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={featuredShowcase.avatarUrl}
                              alt={`${featuredShowcase.firstName} ${featuredShowcase.surname}`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span
                              className="font-display text-lg font-bold"
                              style={{ color: featColor }}
                            >
                              {featuredShowcase.firstName.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-display text-lg font-semibold text-[var(--text-primary)]">
                            {featuredShowcase.firstName} {featuredShowcase.surname}
                          </div>
                          <div className="truncate text-xs text-[var(--text-secondary)]">
                            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                              Lv {featuredShowcase.currentLevel}
                            </span>{" "}
                            {formatRaceName(featuredShowcase.raceFile)}{" "}
                            <span style={{ color: featColor }} className="font-medium">
                              {formatClassName(featuredShowcase.classFile)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 p-2.5 text-xs">
                        <div>
                          <dt className="text-[10px] text-[var(--text-secondary)] uppercase">/played</dt>
                          <dd className="mt-0.5 font-mono-tabular font-semibold text-[var(--text-primary)]">
                            {formatPlayed(featuredShowcase.totalPlayedSeconds)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-[var(--text-secondary)] uppercase">Coin</dt>
                          <dd className="mt-0.5 truncate font-mono-tabular font-semibold text-amber-200">
                            {formatCopperText(featuredShowcase.currentMoneyCopper)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] text-[var(--text-secondary)] uppercase">Zone</dt>
                          <dd className="mt-0.5 truncate font-medium text-[var(--text-primary)]">
                            {featuredShowcase.lastZone ?? "Azeroth"}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]/80 pt-3 text-xs">
                        <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                          {featuredShowcase.counts.events} milestones • {featuredShowcase.counts.snapshots} gear scans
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
                })()
              ) : (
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
              )}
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

      {/* Signed-in Roster */}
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

              {RULESET_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRulesetFilter(opt.key)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    rulesetFilter === opt.key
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
              {filteredOwned.map((char) => renderCharacterCard(char, true))}
            </div>
          )}
        </section>
      )}

      {/* Public Chronicles Showcase */}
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
            {publicShowcase.map((char) => renderCharacterCard(char, false))}
          </div>
        )}
      </section>
      {/* Signed-Out Quick-Start Strip & Feature Bento */}
      {!isAuthenticated && (
        <>
          <SectionDivider className="my-10" />

          <section className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-[var(--text-primary)] sm:text-2xl">
                  From First Ding to Eternal Archive
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
                  Three effortless steps to preserve every hero&apos;s journey on WoW: Forever.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={CURSEFORGE_ADDON_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#f16436]/55 bg-[#f16436]/15 px-3.5 py-2 text-xs font-semibold text-[#ffbfa8] transition hover:border-[#f16436]/80 hover:bg-[#f16436]/25"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Install via CurseForge</span>
                </a>
                <a
                  href={WATCHER_RELEASE_DOWNLOAD_URL}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)]/70 bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Windows Sync Watcher + Addon (.zip)</span>
                </a>
              </div>
            </div>

            {/* Roman Numeral Progression Strip */}
            <div className="relative grid gap-5 md:grid-cols-3">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-7 right-24 left-24 hidden border-t border-dashed border-[var(--border-brass)]/40 md:block"
              />

              {[
                {
                  numeral: "I",
                  title: "Install HearthAndTrail",
                  body: "Grab the lightweight zero-UI Lua addon via CurseForge (#1877080) or our standalone Windows Sync Watcher.",
                },
                {
                  numeral: "II",
                  title: "Play WoW: Forever",
                  body: "Level-ups, zone borders, quests, loot drops, treasury shifts, 19-slot gear, and Hardcore deaths log automatically.",
                },
                {
                  numeral: "III",
                  title: "Share Your Chronicle",
                  body: "Unlock interactive Azeroth trail maps, Time Machine gear scrubs, Armory sheets, and public guild links.",
                },
              ].map((step) => (
                <div
                  key={step.numeral}
                  className="hat-card-sheen relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-5"
                >
                  <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-brass)] bg-[#0c1018] font-display text-sm font-bold text-[var(--accent-gold)] shadow-[0_0_16px_rgba(229,184,92,0.18)]">
                    {step.numeral}
                  </div>
                  <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {step.body}
                  </p>
                </div>
              ))}
            </div>

            {/* 4-Card Feature Bento */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="hat-card-sheen relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[var(--accent-gold)] via-[var(--accent-gold)]/40 to-transparent"
                />
                <MapIcon className="h-5 w-5 text-[var(--accent-gold)]" />
                <h3 className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                  Cartographic Azeroth Atlas
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Zoom across Eastern Kingdoms, Kalimdor, and calibrated zones with level-bracket
                  trails, dungeon portals, and screenshot pins.
                </p>
              </div>

              <div className="hat-card-sheen relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-sky-400 via-sky-400/40 to-transparent"
                />
                <Shield className="h-5 w-5 text-sky-400" />
                <h3 className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                  19-Slot Time Machine &amp; Sheet
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Scrub every gear upgrade from Level 1 alongside Battle.net Forever Armory talents,
                  professions, reputations, and Wowhead links.
                </p>
              </div>

              <div className="hat-card-sheen relative overflow-hidden rounded-xl border border-red-900/60 bg-gradient-to-b from-[#1a1116]/90 to-[var(--bg-surface)]/90 p-5">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-red-500 via-red-400/40 to-transparent"
                />
                <Skull className="h-5 w-5 text-red-400" />
                <h3 className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                  Hardcore Hall of the Fallen
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Honors fallen Hardcore heroes with automatic death screenshots, killer
                  attribution, final gear, and customizable memorial epitaphs.
                </p>
              </div>

              <div className="hat-card-sheen relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400 via-emerald-400/40 to-transparent"
                />
                <BarChart3 className="h-5 w-5 text-emerald-400" />
                <h3 className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                  Zero-Click Sync &amp; Analytics
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Sync automatically in the background via the Windows watcher or browser folder
                  picker—plus alt velocity charts and local combat log parsing.
                </p>
              </div>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
