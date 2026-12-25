"use client";

import Link from "next/link";
import { Check, Loader2, Send, Skull, Star, Swords } from "lucide-react";
import {
  FREE_GUILD_MAX_ALBUMS,
  GUILD_MUSEUM_PRICE_CENTS,
} from "@/lib/billing/constants";
import { getClassColor, getItemQualityMeta } from "@/lib/format/wow";
import type { GuildHallPayload, PooledScreenshot } from "@/lib/guild/types";

interface RaidNightAlbumsTabProps {
  data: GuildHallPayload;
  initialAlbumKey: string | null;
  isOfficer: boolean;
  sendingAlbumKey: string | null;
  onPostRecap: (albumKey?: string, isTest?: boolean) => void;
  onSelectPhoto: (photo: PooledScreenshot) => void;
}

export function RaidNightAlbumsTab({
  data,
  initialAlbumKey,
  isOfficer,
  sendingAlbumKey,
  onPostRecap,
  onSelectPhoto,
}: RaidNightAlbumsTabProps) {
  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-8">
        {data.raidNightAlbums.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
            <Swords className="mx-auto h-8 w-8 text-[var(--accent-gold)]/70" />
            <h2 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
              No Merged Raid Nights Yet
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-secondary)]">
              When guildmates sync <code className="font-mono">BOSS_KILL</code> logs from HearthAndTrail v0.5.0+, shared encounters within ±120s and overlapping <code className="font-mono">party[]</code> rosters automatically merge into Raid Night Albums here.
            </p>
          </div>
        ) : (
          data.raidNightAlbums.map((album) => {
            const isHighlighted = initialAlbumKey === album.albumKey;
            return (
              <article
                key={album.albumKey}
                className={`rounded-2xl border bg-[var(--bg-surface)] p-5 shadow-lg ${
                  isHighlighted
                    ? "border-[var(--border-brass)] ring-1 ring-[var(--border-brass)]"
                    : "border-[var(--border-subtle)]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                      {album.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {album.encounters.length} boss{album.encounters.length === 1 ? "" : "es"} downed •{" "}
                      {album.attendees.length} guildmates •{" "}
                      {album.notableDrops.length} notable drops •{" "}
                      {album.pooledPhotos.length} pooled photos
                    </p>
                  </div>

                  {isOfficer && data.museum && (
                    <button
                      type="button"
                      disabled={sendingAlbumKey === album.albumKey}
                      onClick={() => onPostRecap(album.albumKey)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)]/70 bg-[var(--bg-canvas)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-gold)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
                    >
                      {sendingAlbumKey === album.albumKey ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : album.recapSentAt ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      {album.recapSentAt ? "Recap Sent" : "Post Discord Recap"}
                    </button>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {album.encounters.map((enc) => (
                    <span
                      key={enc.encounterKey}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/35 bg-orange-950/30 px-2.5 py-1 text-xs font-medium text-orange-200"
                    >
                      <Swords className="h-3 w-3" />
                      {enc.isFirstKill && "★ "}
                      {enc.bossName}
                      <span className="text-[10px] text-orange-300/80">
                        ({enc.perspectives.length} log{enc.perspectives.length === 1 ? "" : "s"})
                      </span>
                    </span>
                  ))}
                </div>

                {album.pooledPhotos.length > 0 && (
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {album.pooledPhotos.map((photo) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => onSelectPhoto(photo)}
                        className="group relative overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.signedUrl}
                          alt={photo.caption ?? `Screenshot by ${photo.photographerName}`}
                          className="h-24 w-full object-cover transition group-hover:scale-105"
                        />
                        <span
                          className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{ color: getClassColor(photo.photographerClass) }}
                        >
                          {photo.photographerName}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {album.notableDrops.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)]/70 pt-3">
                    {album.notableDrops.map((drop) => {
                      const qMeta = getItemQualityMeta(drop.quality);
                      return (
                        <Link
                          key={drop.id}
                          href={drop.looterSharePath}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-semibold hover:border-[var(--border-brass)]"
                          style={{ color: qMeta.color }}
                        >
                          [{drop.itemName}]{" "}
                          <span className="font-normal text-[var(--text-secondary)]">
                            — {drop.looterName}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}

                {album.deaths.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-red-300">
                    {album.deaths.map((d) => (
                      <span
                        key={d.id}
                        className="inline-flex items-center gap-1 rounded bg-red-950/40 px-2 py-0.5"
                      >
                        <Skull className="h-3 w-3" />
                        {d.characterName}
                        {d.killerName ? ` (${d.killerName})` : ""}
                        {d.isHardcore ? " [HC]" : ""}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}

        {data.albumsTruncatedByTier && (
          <div className="rounded-xl border border-[var(--border-brass)]/50 bg-[var(--bg-elevated)] p-4 text-center text-xs text-[var(--text-primary)]">
            Showing the latest {FREE_GUILD_MAX_ALBUMS} of {data.totalAlbumsAvailable} Raid Night Albums (Free Guild Hall limit).{" "}
            <Link href="/pricing" className="font-semibold text-[var(--accent-gold)] underline">
              Upgrade to Guild Museum Plan (${(GUILD_MUSEUM_PRICE_CENTS / 100).toFixed(0)}/mo)
            </Link>{" "}
            for unlimited raid archives &amp; Discord recaps.
          </div>
        )}
      </div>

      <aside className="space-y-4 lg:col-span-4">
        <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
          Shared Guild Milestones
        </h2>
        <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {data.recentMilestones.length === 0 ? (
            <li className="p-5 text-center text-xs text-[var(--text-secondary)]">
              No milestones synced yet.
            </li>
          ) : (
            data.recentMilestones.map((ev) => (
              <li key={ev.id} className="p-3.5 text-xs">
                <div className="flex items-start gap-2">
                  {ev.eventType === "DEATH" ? (
                    <Skull className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  ) : ev.eventType === "BOSS_KILL" ? (
                    <Swords className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
                  ) : (
                    <Star className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
                  )}
                  <div>
                    <Link
                      href={ev.character.sharePath}
                      className="font-semibold hover:underline"
                      style={{ color: getClassColor(ev.character.classFile) }}
                    >
                      {ev.character.firstName} {ev.character.surname}
                    </Link>{" "}
                    {ev.eventType === "DEATH"
                      ? `fell at Lv ${ev.level}${ev.killerName ? ` (${ev.killerName})` : ""}`
                      : ev.eventType === "BOSS_KILL"
                        ? `slayed ${ev.killerName ?? "a boss"}`
                        : `reached Lv ${ev.level}`}
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {ev.zoneName ?? "Azeroth"}
                    </div>
                  </div>
                </div>
              </li>
            ))
          )}
        </ul>
      </aside>
    </div>
  );
}
