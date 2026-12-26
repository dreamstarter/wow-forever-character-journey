"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  Coins,
  Globe,
  Info,
  Lock,
  RefreshCw,
  Share2,
  ShieldCheck,
  Skull,
  Sparkles,
  Users,
} from "lucide-react";
import { CharacterAvatar } from "@/components/ui/character-avatar";
import { RulesetBadge } from "@/components/ui/ruleset-badge";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { buildGuildChroniclePath } from "@/lib/community/slugs";
import type { ChronicleCharacterDto, ChronicleExtrasPayload } from "@/lib/chronicle/types";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  formatRaceName,
  getChronicleSharePath,
  getClassColor,
} from "@/lib/format/wow";

interface ChronicleHeaderProps {
  character: ChronicleCharacterDto;
  isOwner: boolean;
  hardcoreStanding?: { levelPercentile: number; playedPercentile: number } | null;
  hardcoreSampleSize?: number;
  extras?: ChronicleExtrasPayload;
  onCharacterUpdated: (patch: Partial<ChronicleCharacterDto>) => void;
}

export function ChronicleHeader({
  character,
  isOwner,
  hardcoreStanding = null,
  hardcoreSampleSize = 0,
  extras,
  onCharacterUpdated,
}: ChronicleHeaderProps) {
  const { isCopied, copy } = useCopyToClipboard();
  const copied = isCopied("share");
  const [togglingPublic, setTogglingPublic] = useState(false);
  const [refreshingBnet, setRefreshingBnet] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleChangeTheme(nextTheme: string) {
    setSavingTheme(true);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(character.region)}/${encodeURIComponent(character.slug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profileTheme: nextTheme }),
        },
      );
      const data = (await res.json()) as {
        error?: string;
        upgradeUrl?: string;
        character?: { profileTheme?: ChronicleCharacterDto["profileTheme"] };
      };
      if (!res.ok) {
        setStatusMessage(
          data.upgradeUrl
            ? `${data.error ?? "Solo Pro required."} Visit /pricing to unlock custom themes.`
            : data.error ?? "Failed to update theme.",
        );
        return;
      }
      onCharacterUpdated({
        profileTheme: data.character?.profileTheme ?? (nextTheme as ChronicleCharacterDto["profileTheme"]),
      });
    } finally {
      setSavingTheme(false);
    }
  }

  const classColor = getClassColor(character.classFile);
  const isFallen = character.isHardcore && character.hcStatus === "fallen";
  const sharePath = getChronicleSharePath(character);

  function handleCopyShare() {
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${sharePath}` : sharePath;
    void copy(fullUrl, "share");
  }

  async function handleTogglePublic() {
    setTogglingPublic(true);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(character.region)}/${encodeURIComponent(character.slug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isPublic: !character.isPublic }),
        },
      );
      const data = (await res.json()) as {
        error?: string;
        character?: { isPublic: boolean };
      };
      if (!res.ok) {
        setStatusMessage(data.error ?? "Failed to update visibility.");
        return;
      }
      onCharacterUpdated({ isPublic: data.character?.isPublic ?? !character.isPublic });
    } finally {
      setTogglingPublic(false);
    }
  }

  async function handleRefreshArmory() {
    setRefreshingBnet(true);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(character.region)}/${encodeURIComponent(character.slug)}/refresh`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ force: true }),
        },
      );
      const data = (await res.json()) as {
        error?: string;
        status?: string;
        character?: Partial<ChronicleCharacterDto>;
      };
      if (!res.ok) {
        setStatusMessage(data.error ?? "Armory refresh failed.");
        return;
      }
      if (data.character) {
        onCharacterUpdated(data.character);
      } else if (data.status) {
        onCharacterUpdated({ bnetSyncStatus: data.status });
      }
      setStatusMessage("Battle.net Armory sync check completed.");
    } finally {
      setRefreshingBnet(false);
    }
  }

  return (
    <header
      className={`hat-card-sheen relative overflow-hidden rounded-2xl border p-5 sm:p-6 ${
        isFallen
          ? "border-red-900/75 bg-gradient-to-br from-[#1d1016] via-[#13141c] to-[#0f131b]"
          : character.isHardcore
            ? "border-red-800/60 bg-gradient-to-br from-[#1a1319] via-[var(--bg-surface)] to-[#111520]"
            : "border-[var(--border-subtle)] bg-gradient-to-br from-[#151c29] via-[var(--bg-surface)] to-[#111520]"
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background: character.isHardcore
            ? "linear-gradient(90deg, #dc2626 0%, #f87171 55%, transparent 100%)"
            : `linear-gradient(90deg, ${classColor} 0%, ${classColor}55 65%, transparent 100%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -left-10 h-52 w-52 rounded-full blur-2xl"
        style={{
          background:
            isFallen || character.isHardcore
              ? "radial-gradient(circle, rgba(220,38,38,0.16), transparent 70%)"
              : `radial-gradient(circle, ${classColor}22, transparent 70%)`,
        }}
      />
      <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div className="flex items-start gap-4 sm:items-center">
          <CharacterAvatar
            avatarUrl={character.avatarUrl}
            firstName={character.firstName}
            surname={character.surname}
            classFile={character.classFile}
            isHardcore={character.isHardcore}
            isFallen={isFallen}
            sizeClass="h-16 w-16 sm:h-20 sm:w-20"
            textClass="font-display text-2xl font-bold"
            imgClassName={isFallen ? "contrast-125" : ""}
            borderClass={
              character.isHardcore
                ? "border-red-500 shadow-[0_0_24px_rgba(220,38,38,0.35)]"
                : character.faction.toLowerCase() === "horde"
                  ? "border-red-500/50"
                  : "border-blue-500/50"
            }
          />

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-wide text-[var(--text-primary)] sm:text-3xl">
                {character.firstName} {character.surname}
              </h1>
              <RulesetBadge
                rulesetSlug={character.rulesetSlug}
                isHardcore={character.isHardcore}
                size="sm"
              />

              {character.isHardcore && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    isFallen
                      ? "border-red-600/70 bg-red-950/80 text-red-200"
                      : "border-emerald-600/60 bg-emerald-950/50 text-emerald-200"
                  }`}
                >
                  <Skull className="h-3 w-3" />
                  {isFallen
                    ? `Fallen at Level ${character.fallenLevel ?? character.currentLevel}${
                        character.fallenZone ? ` in ${character.fallenZone}` : ""
                      }`
                    : `Hardcore • Alive • ${formatPlayed(character.totalPlayedSeconds)} Survived`}
                </span>
              )}

              {character.isHardcore && hardcoreStanding && hardcoreSampleSize >= 5 && (
                <span
                  title={`Survival percentile among ${hardcoreSampleSize} public Hardcore characters`}
                  className="inline-flex items-center gap-1 rounded-full border border-red-700/45 bg-red-950/35 px-2.5 py-0.5 font-mono-tabular text-[11px] font-medium text-red-200"
                >
                  Top {Math.max(1, 100 - hardcoreStanding.levelPercentile)}% HC Survival • n={hardcoreSampleSize}
                </span>
              )}

              {extras?.nemesisSummary?.topNemesis && (
                <span
                  title={`Slain ${extras.nemesisSummary.topNemesis.kills} time(s) by ${extras.nemesisSummary.topNemesis.name}`}
                  className="inline-flex max-w-[260px] items-center gap-1 truncate rounded-full border border-rose-700/45 bg-rose-950/35 px-2.5 py-0.5 text-[11px] font-medium text-rose-200"
                >
                  <Skull className="h-3 w-3 shrink-0 text-rose-400" />
                  <span className="truncate">
                    Nemesis: {extras.nemesisSummary.topNemesis.name} ({extras.nemesisSummary.topNemesis.kills}×)
                  </span>
                </span>
              )}

              {extras?.duelSummary && extras.duelSummary.total > 0 && (
                <span
                  title={`1v1 Duel Record (${extras.duelSummary.winRatePct}% win rate)`}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-600/45 bg-amber-950/35 px-2.5 py-0.5 font-mono-tabular text-[11px] font-medium text-amber-200"
                >
                  Duels {extras.duelSummary.wins}W–{extras.duelSummary.losses}L
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
              <span>
                <strong className="font-mono-tabular text-[var(--text-primary)]">
                  Level {character.currentLevel}
                </strong>{" "}
                {formatRaceName(character.raceFile)}{" "}
                <span style={{ color: classColor }} className="font-semibold">
                  {formatClassName(character.classFile)}
                </span>
              </span>
              <span className="font-mono-tabular uppercase">
                {character.region} • {character.faction}
              </span>
              <span className="inline-flex items-center gap-1 font-mono-tabular text-[var(--text-primary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                {formatPlayed(character.totalPlayedSeconds)} /played
              </span>
              <span className="inline-flex items-center gap-1 font-mono-tabular text-amber-200">
                <Coins className="h-3.5 w-3.5 text-amber-400" />
                {formatCopperText(character.currentMoneyCopper)}
              </span>
              {character.bnetVerifiedOwner && (
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Battle.net Verified
                </span>
              )}
              {character.guildName && (
                character.isPublic && character.guildOptIn && character.guildSlug ? (
                  <Link
                    href={buildGuildChroniclePath(
                      character.region,
                      character.faction,
                      character.guildSlug,
                    )}
                    className="inline-flex items-center gap-1 text-amber-200 hover:text-[var(--accent-gold)] hover:underline"
                  >
                    <Users className="h-3.5 w-3.5 text-amber-400" />
                    &lt;{character.guildName}&gt;
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-200/85">
                    <Users className="h-3.5 w-3.5 text-amber-400" />
                    &lt;{character.guildName}&gt;
                  </span>
                )
              )}
            </div>
          </div>
        </div>

        {/* Actions: Owner vs Clean Spectator Mode */}
        <div className="flex flex-wrap items-center gap-2.5">
          {isOwner ? (
            <>
              <button
                type="button"
                disabled={togglingPublic}
                onClick={handleTogglePublic}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  character.isPublic
                    ? "border-emerald-700/70 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/50"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
                }`}
              >
                {character.isPublic ? (
                  <>
                    <Globe className="h-3.5 w-3.5" />
                    <span>Public Chronicle</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    <span>Private Only</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyShare}
                disabled={!character.isPublic}
                title={
                  character.isPublic
                    ? `Copy public link (${sharePath})`
                    : "Enable Public Chronicle first to share this URL"
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Link Copied</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                    <span>Share Link</span>
                  </>
                )}
              </button>

              <select
                aria-label="Chronicle Theme"
                value={character.profileTheme ?? "standard"}
                disabled={savingTheme}
                onChange={(e) => handleChangeTheme(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-brass)] focus:outline-none disabled:opacity-50"
              >
                <option value="standard">Theme: Standard</option>
                <option value="parchment">Theme: Parchment (Pro)</option>
                <option value="dark_fantasy">Theme: Dark Fantasy (Pro)</option>
                <option value="class_themed">Theme: Class Hall (Pro)</option>
              </select>

              {character.bnetVerifiedOwner && (
                <Link
                  href={`/c/${character.region}/${character.slug}/poster`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)] hover:text-[var(--accent-gold)]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                  <span>Journey Poster</span>
                </Link>
              )}

              <button
                type="button"
                disabled={refreshingBnet}
                onClick={handleRefreshArmory}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingBnet ? "animate-spin" : ""}`}
                />
                <span>{refreshingBnet ? "Refreshing..." : "Refresh Armory"}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Copied Link</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Copy Chronicle Link</span>
                  </>
                )}
              </button>
              <Link
                href="/sync"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                <span>Track your own journey</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Owner-only calm Battle.net < Level 10 / 404 guidance */}
      {isOwner && character.bnetSyncStatus === "under_level_10" && (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-sky-800/50 bg-sky-950/30 px-4 py-2.5 text-xs text-sky-200">
          <Info className="h-4 w-4 shrink-0 text-sky-400" />
          <span>
            Level {character.currentLevel} — Blizzard Forever Armory begins indexing at Level 10.
            Local addon snapshots, trail coordinates, and share IDs are fully active.
          </span>
        </div>
      )}

      {isOwner &&
        character.currentLevel >= 10 &&
        character.bnetSyncStatus === "privacy_or_404" && (
          <div className="mt-4 rounded-xl border border-amber-700/50 bg-amber-950/25 px-4 py-3 text-xs text-amber-100">
            <p className="font-semibold text-amber-200">
              Blizzard Forever Armory returned 404 — local addon Chronicle remains complete:
            </p>
            <ol className="mt-1.5 list-inside list-decimal space-y-0.5 text-amber-100/85">
              <li>Confirm the character has logged out completely since reaching Level 10.</li>
              <li>Enable &ldquo;Community Sites and Apps&rdquo; in Battle.net Account Privacy Settings.</li>
              <li>Allow 20–40 minutes for Blizzard&apos;s initial post-logout Armory indexing.</li>
            </ol>
          </div>
        )}

      {statusMessage && (
        <p className="mt-3 font-mono-tabular text-xs text-[var(--accent-gold)]">
          {statusMessage}
        </p>
      )}
    </header>
  );
}
