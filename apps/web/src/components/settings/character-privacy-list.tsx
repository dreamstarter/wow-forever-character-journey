"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Compass, Copy, Globe, Lock, Trophy, Users } from "lucide-react";
import { RemoveCharacterButton } from "@/components/characters/remove-character-button";
import { RulesetBadge } from "@/components/ui/ruleset-badge";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import { buildGuildChroniclePath } from "@/lib/community/slugs";
import { formatClassName, getChronicleSharePath, getClassColor } from "@/lib/format/wow";

interface CharacterPrivacyListProps {
  characters: RosterCharacterSummary[];
  onCharactersChange: (updater: (prev: RosterCharacterSummary[]) => RosterCharacterSummary[]) => void;
  onError: (msg: string | null) => void;
}

export function CharacterPrivacyList({
  characters,
  onCharactersChange,
  onError,
}: CharacterPrivacyListProps) {
  const { isCopied, copy } = useCopyToClipboard();
  const [togglingCharId, setTogglingCharId] = useState<string | null>(null);

  async function patchCharacterPrivacy(
    char: RosterCharacterSummary,
    patch: {
      isPublic?: boolean;
      allowDirectoryListing?: boolean;
      guildOptIn?: boolean;
      leaderboardOptIn?: boolean;
      leaveGuild?: boolean;
    },
  ) {
    onError(null);
    setTogglingCharId(char.id);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(char.region)}/${encodeURIComponent(char.slug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        },
      );
      const data = (await res.json()) as {
        error?: string;
        character?: Partial<RosterCharacterSummary>;
      };
      if (!res.ok) {
        onError(data.error ?? "Failed to update character privacy.");
        return;
      }
      onCharactersChange((prev) =>
        prev.map((item) =>
          item.id === char.id ? { ...item, ...(data.character ?? patch) } : item,
        ),
      );
    } finally {
      setTogglingCharId(null);
    }
  }

  function copyShareUrl(char: RosterCharacterSummary) {
    const path = getChronicleSharePath(char);
    const fullUrl = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    void copy(fullUrl, char.id);
  }

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
      <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
        Character Privacy, Guild &amp; Leaderboard Controls
      </h2>
      <p className="mt-1 text-xs text-[var(--text-secondary)]">
        <strong className="text-[var(--text-primary)]">Public Link</strong> unlocks unlisted
        direct sharing; <strong className="text-[var(--text-primary)]">Directory</strong> lists
        the hero on homepage &amp; Hall of the Fallen;{" "}
        <strong className="text-[var(--text-primary)]">Guild</strong> shares into the Guild
        Chronicle; and <strong className="text-[var(--text-primary)]">Leaderboards</strong>{" "}
        (Battle.net verified only) enters verified progression boards.
      </p>

      {characters.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
          No characters synced yet. Visit{" "}
          <Link href="/sync" className="text-[var(--accent-gold)] underline">
            Sync Center
          </Link>{" "}
          to upload SavedVariables.
        </p>
      ) : (
        <div className="mt-4 divide-y divide-[var(--border-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50">
          {characters.map((char) => {
            const sharePath = getChronicleSharePath(char);
            return (
              <div
                key={char.id}
                className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/c/${char.region}/${char.slug}`}
                      className="font-display text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-gold)]"
                    >
                      {char.firstName} {char.surname}
                    </Link>
                    <RulesetBadge rulesetSlug={char.rulesetSlug} isHardcore={char.isHardcore} />
                    <span
                      className="text-xs font-medium"
                      style={{ color: getClassColor(char.classFile) }}
                    >
                      Lv {char.currentLevel} {formatClassName(char.classFile)}
                    </span>
                  </div>
                  <p className="mt-1 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    Share URL: {sharePath}{" "}
                    {char.bnetVerifiedOwner
                      ? "(Canonical Verified)"
                      : "(Share ID — unverified / < Lv 10)"}
                    {char.guildName ? ` • <${char.guildName}>` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={togglingCharId === char.id}
                    onClick={() => patchCharacterPrivacy(char, { isPublic: !char.isPublic })}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      char.isPublic
                        ? "border-emerald-700/70 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/50"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {char.isPublic ? (
                      <>
                        <Globe className="h-3.5 w-3.5" />
                        <span>Public Link</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>Private</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={togglingCharId === char.id || !char.isPublic}
                    onClick={() =>
                      patchCharacterPrivacy(char, {
                        allowDirectoryListing: !char.allowDirectoryListing,
                      })
                    }
                    title="Allow listing on homepage directory, public cohort medians, and community Hall of the Fallen"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      char.isPublic && char.allowDirectoryListing
                        ? "border-sky-700/70 bg-sky-950/40 text-sky-200"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Compass className="h-3.5 w-3.5" />
                    <span>Directory</span>
                  </button>

                  {char.guildName && (
                    <>
                      <button
                        type="button"
                        disabled={togglingCharId === char.id || !char.isPublic}
                        onClick={() =>
                          patchCharacterPrivacy(char, { guildOptIn: !char.guildOptIn })
                        }
                        title={`Opt in to ${char.guildName} Guild Chronicle`}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          char.isPublic && char.guildOptIn
                            ? "border-amber-700/70 bg-amber-950/40 text-amber-200"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                        }`}
                      >
                        <Users className="h-3.5 w-3.5" />
                        <span>Guild</span>
                      </button>
                      {char.isPublic && char.guildOptIn && char.guildSlug && (
                        <Link
                          href={buildGuildChroniclePath(
                            char.region,
                            char.faction,
                            char.guildSlug,
                          )}
                          className="rounded-lg border border-amber-700/40 bg-[var(--bg-surface)] px-2 py-1.5 text-[11px] text-amber-200 hover:border-[var(--border-brass)]"
                        >
                          Open Guild
                        </Link>
                      )}
                      <button
                        type="button"
                        disabled={togglingCharId === char.id}
                        onClick={() => patchCharacterPrivacy(char, { leaveGuild: true })}
                        title="Remove guild affiliation from this character"
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-[11px] text-[var(--text-secondary)] hover:text-rose-300"
                      >
                        Leave Guild
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    disabled={
                      togglingCharId === char.id ||
                      !char.isPublic ||
                      !char.bnetVerifiedOwner
                    }
                    onClick={() =>
                      patchCharacterPrivacy(char, {
                        leaderboardOptIn: !char.leaderboardOptIn,
                      })
                    }
                    title={
                      !char.bnetVerifiedOwner
                        ? "Requires Battle.net verification to prevent unverified leaderboard tampering"
                        : "Opt in to moderated public progression leaderboards"
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      char.isPublic && char.bnetVerifiedOwner && char.leaderboardOptIn
                        ? "border-purple-600/70 bg-purple-950/40 text-purple-200"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    <span>Leaderboard</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => copyShareUrl(char)}
                    disabled={!char.isPublic}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isCopied(char.id) ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  <RemoveCharacterButton
                    character={char}
                    onRemoved={(id) =>
                      onCharactersChange((prev) => prev.filter((item) => item.id !== id))
                    }
                    onError={(msg) => onError(msg)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-900/50 bg-red-950/25 px-2.5 py-1.5 text-xs text-red-200 transition hover:bg-red-900/45"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
