"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Coins,
  ExternalLink,
  Flame,
  Globe,
  Lock,
  MapPin,
  Search,
  Share2,
  ShieldCheck,
  Skull,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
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

    return (
      <article
        key={char.id}
        className={`group flex flex-col justify-between rounded-xl border p-5 transition ${
          isFallen
            ? "border-red-900/70 bg-gradient-to-b from-[#1a1116] to-[var(--bg-surface)] hover:border-red-500/60"
            : char.isHardcore
              ? "border-red-800/50 bg-[var(--bg-surface)] hover:border-red-500/70"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-brass)]"
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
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

              <div>
                <Link
                  href={ownerHref}
                  className="font-display text-lg font-semibold tracking-wide text-[var(--text-primary)] transition group-hover:text-[var(--accent-gold)]"
                >
                  {char.firstName} {char.surname}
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

          <p className="mt-2.5 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
            {char.counts.events} events • {char.counts.snapshots} gear snapshots •{" "}
            {char.counts.screenshots} screenshots
          </p>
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

  return (
    <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Hero / Hub Banner */}
      <section className="mb-8 rounded-2xl border border-[var(--border-subtle)] bg-gradient-to-br from-[#141a26] via-[var(--bg-surface)] to-[#0f131c] p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-3 py-1 text-[11px] font-medium tracking-widest text-[var(--accent-gold)] uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              WoW: Forever Cartographic Chronicle
            </div>
            <h1 className="font-display text-3xl font-bold tracking-wide text-[var(--text-primary)] sm:text-4xl">
              {isAuthenticated ? "Your Azerothian Roster" : "Hearth and Trail"}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
              {isAuthenticated
                ? "Trace every ding, dungeon run, Hardcore trial, and piece of gear from Level 1 to 60+—combining local SavedVariables telemetry with Blizzard Forever Armory hydration."
                : "An archival trail atlas and Time Machine paper-doll for World of Warcraft: Forever. Sync your local SavedVariables & screenshots or explore public community Chronicles below."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/sync"
              className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/25"
            >
              Open Sync Center
            </Link>
            <Link
              href="/hall-of-the-fallen"
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-800/70 bg-red-950/35 px-4 py-2.5 text-xs font-semibold text-red-200 transition hover:bg-red-900/45"
            >
              <Skull className="h-3.5 w-3.5 text-red-400" />
              Hall of the Fallen
            </Link>
            {!isAuthenticated && (
              <Link
                href="/login?next=/"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)]"
              >
                Sign In / Create Account
              </Link>
            )}
          </div>
        </div>

        {isAuthenticated && (
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Synced Heroes</div>
              <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
                {ownedList.length}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--text-secondary)]">Total /played</div>
              <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-[var(--accent-gold)]">
                {formatPlayed(stats.totalPlayed)}
              </div>
            </div>
            <div className="rounded-lg border border-red-900/40 bg-red-950/15 px-3.5 py-2.5">
              <div className="text-[11px] text-red-200/80">Hardcore Status</div>
              <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-red-200">
                {stats.hcAlive} Alive • {stats.hcFallen} Fallen
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5">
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
        <div className="mb-4 flex items-center justify-between">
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
            className="text-xs font-medium text-red-300 hover:underline"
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
    </main>
  );
}
