"use client";

import Link from "next/link";
import { RemoveCharacterButton } from "@/components/characters/remove-character-button";
import { CharacterAvatar } from "@/components/ui/character-avatar";
import { formatCopperText, formatPlayed } from "@/lib/format/wow";
import type { SyncCharacterOverview } from "./sync-center-client";

export interface SyncedCharacterListProps {
  isAuthenticated: boolean;
  bnetBattletag: string | null;
  bnetRegion: "us" | "eu" | "kr" | "tw";
  characters: SyncCharacterOverview[];
  hydratingId: string | null;
  hydrateFeedback: Record<string, string>;
  onBnetRegionChange: (region: "us" | "eu" | "kr" | "tw") => void;
  onHydrateCharacter: (char: SyncCharacterOverview) => void;
  onCharacterRemoved: (id: string) => void;
  onCharacterError: (id: string, message: string) => void;
}

export function SyncedCharacterList({
  isAuthenticated,
  bnetBattletag,
  bnetRegion,
  characters,
  hydratingId,
  hydrateFeedback,
  onBnetRegionChange,
  onHydrateCharacter,
  onCharacterRemoved,
  onCharacterError,
}: SyncedCharacterListProps) {
  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <span className="font-mono text-xs tracking-wider text-[var(--accent-gold)] uppercase">
            Battle.net Forever Armory
          </span>
          <h2 className="mt-1 text-xl font-semibold text-[var(--text-primary)]">
            Synced Characters &amp; Armory Enrichment
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {bnetBattletag
              ? `Connected BattleTag: ${bnetBattletag}`
              : "Link your Battle.net account to verify ownership and auto-discover Level 10+ characters."}
          </p>
        </div>

        {isAuthenticated && (
          <div className="flex items-center gap-2">
            <select
              aria-label="Battle.net Region"
              value={bnetRegion}
              onChange={(e) => onBnetRegionChange(e.target.value as "us" | "eu" | "kr" | "tw")}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)] uppercase"
            >
              <option value="us">US</option>
              <option value="eu">EU</option>
              <option value="kr">KR</option>
              <option value="tw">TW</option>
            </select>
            <a
              href={`/api/auth/battlenet/connect?region=${bnetRegion}`}
              className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
            >
              {bnetBattletag ? "Re-sync Battle.net Roster" : "Connect Battle.net Account"}
            </a>
          </div>
        )}
      </div>

      {!isAuthenticated ? (
        <p className="mt-5 text-sm text-[var(--text-secondary)]">
          <Link href="/login?next=/sync" className="text-[var(--accent-gold)] underline">
            Sign in
          </Link>{" "}
          to view your synced characters and connect Battle.net.
        </p>
      ) : characters.length === 0 ? (
        <p className="mt-5 text-sm text-[var(--text-secondary)]">
          No characters synced yet. Select your{" "}
          <code className="text-[var(--accent-gold)]">_forever_</code> folder above or connect your
          Battle.net account.
        </p>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {characters.map((char) => (
            <div
              key={char.id}
              className={`min-w-0 rounded-xl border p-4 ${
                char.isHardcore
                  ? "border-red-500/40 bg-red-950/10"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <CharacterAvatar
                    avatarUrl={char.avatarUrl}
                    firstName={char.firstName}
                    surname={char.surname}
                    classFile={char.classFile}
                    isHardcore={char.isHardcore}
                    isFallen={char.hcStatus === "fallen"}
                    sizeClass="h-11 w-11"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-[var(--text-primary)]">
                        {char.firstName} {char.surname}
                      </h3>
                      <span className="font-mono text-[10px] text-[var(--text-secondary)] uppercase">
                        {char.region}
                      </span>
                      {char.isHardcore && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                            char.hcStatus === "fallen"
                              ? "bg-red-900 text-red-100"
                              : "border border-red-500/40 bg-red-950/60 text-red-200"
                          }`}
                        >
                          Hardcore • {char.hcStatus === "fallen" ? "Fallen" : "Alive"}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      Lv {char.currentLevel} {char.raceFile} {char.classFile} • {char.rulesetSlug}
                    </p>
                  </div>
                </div>

                <div className="flex w-full flex-wrap items-center gap-2">
                  <Link
                    href={`/c/${char.region.toLowerCase()}/${char.slug}`}
                    className="rounded-md border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
                  >
                    Open Chronicle →
                  </Link>
                  <button
                    type="button"
                    onClick={() => onHydrateCharacter(char)}
                    disabled={hydratingId === char.id}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)] disabled:opacity-50"
                  >
                    {hydratingId === char.id ? "Hydrating..." : "Hydrate Armory"}
                  </button>
                  <RemoveCharacterButton
                    character={char}
                    onRemoved={onCharacterRemoved}
                    onError={(msg) => onCharacterError(char.id, msg)}
                    className="ml-auto rounded-md border border-red-900/50 bg-red-950/25 px-2.5 py-1.5 text-xs text-red-200 transition hover:bg-red-900/45"
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-3 font-mono text-xs text-[var(--text-secondary)]">
                <span>{formatPlayed(char.totalPlayedSeconds)} /played</span>
                <span>{formatCopperText(char.currentMoneyCopper)}</span>
                <span>{char.counts.events} events</span>
                <span>{char.counts.snapshots} snapshots</span>
                <span>{char.counts.screenshots} shots</span>
              </div>

              {char.hcStatus === "fallen" && (
                <div className="mt-3 rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
                  Fallen at Level {char.fallenLevel ?? char.currentLevel} in{" "}
                  {char.fallenZone ?? "Unknown"} — Slain by {char.fallenKiller ?? "Unknown"}
                </div>
              )}

              {char.bnetSyncStatus === "under_level_10" && (
                <div className="mt-3 rounded-lg border border-sky-500/30 bg-sky-950/25 px-3 py-2 text-xs text-sky-200">
                  Level {char.currentLevel} — Blizzard Forever Armory unlocks at Level 10. Local
                  addon snapshots remain active.
                </div>
              )}

              {char.bnetSyncStatus === "privacy_or_404" && (
                <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-950/25 px-3 py-2 text-xs text-amber-100">
                  <p className="font-medium text-amber-300">
                    Armory returned 404 — check Battle.net sync:
                  </p>
                  <ol className="mt-1 list-inside list-decimal space-y-0.5 text-[11px] text-amber-100/90">
                    <li>Confirm this character has logged out completely.</li>
                    <li>Enable &ldquo;Community Sites and Apps&rdquo; in Battle.net Privacy.</li>
                    <li>Allow 20–40 minutes for initial Armory indexing.</li>
                  </ol>
                </div>
              )}

              {hydrateFeedback[char.id] && (
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  {hydrateFeedback[char.id]}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
