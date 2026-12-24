"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Camera,
  Check,
  Clock,
  Crown,
  Loader2,
  Lock,
  Send,
  Settings,
  ShieldCheck,
  Skull,
  Sparkles,
  Star,
  Swords,
  Users,
  X,
} from "lucide-react";
import {
  FREE_GUILD_MAX_ALBUMS,
  GUILD_MUSEUM_PRICE_CENTS,
} from "@/lib/billing/constants";
import {
  formatClassName,
  formatPlayed,
  getChronicleSharePath,
  getClassColor,
  getItemQualityMeta,
  getRulesetBadge,
} from "@/lib/format/wow";
import type { GuildHallPayload, PooledScreenshot } from "@/lib/guild/types";

type GuildTab = "albums" | "roster" | "fallen" | "settings";

interface GuildHallClientProps {
  initialData: GuildHallPayload;
  initialAlbumKey?: string | null;
  checkoutStatus?: string | null;
}

export function GuildHallClient({
  initialData,
  initialAlbumKey = null,
  checkoutStatus = null,
}: GuildHallClientProps) {
  const [data, setData] = useState<GuildHallPayload>(initialData);
  const [activeTab, setActiveTab] = useState<GuildTab>("albums");
  const [lightboxPhoto, setLightboxPhoto] = useState<PooledScreenshot | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [sendingAlbumKey, setSendingAlbumKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Museum settings state
  const [motto, setMotto] = useState(data.museum?.motto ?? "");
  const [bannerUrl, setBannerUrl] = useState(data.museum?.bannerUrl ?? "");
  const [accentColor, setAccentColor] = useState(data.museum?.accentColor ?? "#e5b85c");
  const [isPrivate, setIsPrivate] = useState(data.museum?.isPrivate ?? false);
  const [webhookInput, setWebhookInput] = useState("");
  const [channelLabel, setChannelLabel] = useState(data.adminMeta?.discordChannelLabel ?? "");
  const [autoRecap, setAutoRecap] = useState(data.adminMeta?.discordAutoRecap ?? false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [upgrading, setUpgrading] = useState(false);

  const isHorde = data.faction === "horde";
  const isOfficer = data.viewerRole === "gm" || data.viewerRole === "officer";
  const isMuseumPro = data.museum?.isMuseumPro === true;

  async function handleClaimMuseum() {
    setClaiming(true);
    setError(null);
    try {
      const res = await fetch("/api/guilds/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          region: data.region,
          faction: data.faction,
          guildSlug: data.guildSlug,
        }),
      });
      const json = (await res.json()) as { museumId?: string; error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to claim Guild Museum.");
        return;
      }
      window.location.reload();
    } finally {
      setClaiming(false);
    }
  }

  async function handlePostRecap(albumKey?: string, isTest = false) {
    if (!data.museum) return;
    setSendingAlbumKey(isTest ? "__test__" : (albumKey ?? "__latest__"));
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(data.museum.id)}/recap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isTest ? { test: true } : { albumKey }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        duplicate?: boolean;
        sentAt?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Failed to dispatch Discord recap.");
        return;
      }
      if (isTest) {
        setNotice("Test recap embed sent to Discord!");
      } else {
        setNotice(
          json.duplicate
            ? "This Raid Night Recap was already posted to Discord."
            : "Raid Night Recap posted to Discord!",
        );
        if (albumKey && json.sentAt) {
          setData((prev) => ({
            ...prev,
            raidNightAlbums: prev.raidNightAlbums.map((a) =>
              a.albumKey === albumKey ? { ...a, recapSentAt: json.sentAt ?? a.recapSentAt } : a,
            ),
          }));
        }
      }
    } finally {
      setSendingAlbumKey(null);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!data.museum) return;
    setSavingSettings(true);
    setError(null);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        motto: motto.trim() || null,
        bannerUrl: bannerUrl.trim() || null,
        accentColor: accentColor.trim() || null,
        isPrivate,
        discordChannelLabel: channelLabel.trim() || null,
        discordAutoRecap: autoRecap,
      };
      if (webhookInput.trim() !== "") {
        payload.discordWebhookUrl = webhookInput.trim();
      }
      const res = await fetch(`/api/guilds/${encodeURIComponent(data.museum.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        error?: string;
        museum?: {
          motto: string | null;
          bannerUrl: string | null;
          accentColor: string | null;
          isPrivate: boolean;
          discordChannelLabel: string | null;
          discordAutoRecap: boolean;
          webhookConfigured: boolean;
          maskedWebhookUrl?: string | null;
        };
      };
      if (!res.ok) {
        setError(json.error ?? "Failed to save settings.");
        return;
      }
      if (json.museum) {
        setData((prev) => ({
          ...prev,
          museum: prev.museum
            ? {
                ...prev.museum,
                motto: json.museum!.motto,
                bannerUrl: json.museum!.bannerUrl,
                accentColor: json.museum!.accentColor,
                isPrivate: json.museum!.isPrivate,
              }
            : null,
          adminMeta: prev.adminMeta
            ? {
                ...prev.adminMeta,
                discordChannelLabel: json.museum!.discordChannelLabel,
                discordAutoRecap: json.museum!.discordAutoRecap,
                webhookConfigured: json.museum!.webhookConfigured,
                maskedWebhookUrl:
                  json.museum!.maskedWebhookUrl !== undefined
                    ? json.museum!.maskedWebhookUrl
                    : prev.adminMeta.maskedWebhookUrl,
              }
            : null,
        }));
      }
      setWebhookInput("");
      setNotice("Guild Museum settings saved.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleUpgradeGuildMuseum() {
    if (!data.museum) return;
    setUpgrading(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product: "guild_museum",
          guildMuseumId: data.museum.id,
        }),
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error ?? "Failed to start Guild Museum checkout.");
        return;
      }
      window.location.assign(json.url);
    } finally {
      setUpgrading(false);
    }
  }

  return (
    <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      {/* Branded Hero Banner */}
      <header
        className={`relative overflow-hidden rounded-2xl border p-6 sm:p-8 ${
          isHorde
            ? "border-red-900/60 bg-gradient-to-br from-[#1d1115] via-[var(--bg-surface)] to-[#10141e]"
            : "border-sky-900/60 bg-gradient-to-br from-[#101827] via-[var(--bg-surface)] to-[#10141e]"
        }`}
        style={
          data.museum?.accentColor
            ? { borderColor: `${data.museum.accentColor}80` }
            : undefined
        }
      >
        {data.museum?.bannerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={data.museum.bannerUrl}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
          />
        )}
        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-brass)]/50 bg-[var(--bg-canvas)]/75 px-3 py-1 font-mono-tabular text-[11px] font-semibold tracking-widest text-[var(--accent-gold)] uppercase">
                <Users className="h-3.5 w-3.5" />
                Guild Hall • {data.region.toUpperCase()} • {data.faction}
              </span>
              {isMuseumPro && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-gold)]/20 px-2.5 py-1 text-[10px] font-bold tracking-wider text-[var(--accent-gold)] uppercase">
                  <Crown className="h-3 w-3" /> Guild Museum
                </span>
              )}
              {data.museum?.isPrivate && (
                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900/80 px-2.5 py-1 text-[10px] font-semibold text-zinc-200">
                  <Lock className="h-3 w-3" /> Private
                </span>
              )}
            </div>

            <h1 className="mt-3 font-display text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
              &lt;{data.guildName}&gt;
            </h1>
            {data.museum?.motto && (
              <p className="mt-1.5 max-w-2xl text-sm italic text-[var(--text-secondary)]">
                &ldquo;{data.museum.motto}&rdquo;
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {data.canClaim && (
              <button
                type="button"
                disabled={claiming}
                onClick={handleClaimMuseum}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-gold)] px-4 py-2 text-xs font-bold text-[#0b0e14] transition hover:brightness-110 disabled:opacity-60"
              >
                {claiming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crown className="h-3.5 w-3.5" />}
                Claim Guild Museum
              </button>
            )}
            {isOfficer && !isMuseumPro && data.museum && (
              <button
                type="button"
                disabled={upgrading}
                onClick={handleUpgradeGuildMuseum}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-brass)] bg-[var(--bg-canvas)]/90 px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] hover:bg-[var(--bg-elevated)]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Upgrade Guild Museum (${(GUILD_MUSEUM_PRICE_CENTS / 100).toFixed(0)}/mo)
              </button>
            )}
          </div>
        </div>

        {/* KPI Bar */}
        <div className="relative z-10 mt-6 grid gap-3 sm:grid-cols-5">
          {[
            { label: "Opted-In Roster", value: `${data.stats.memberCount}`, accent: "text-[var(--text-primary)]" },
            { label: "Avg / Peak Level", value: `Lv ${data.stats.avgLevel} / ${data.stats.maxLevel}`, accent: "text-[var(--accent-gold)]" },
            { label: "Shared Boss Kills", value: `${data.stats.totalBossKills}`, accent: "text-orange-300" },
            { label: "Pooled Photos", value: `${data.stats.totalPooledPhotos}`, accent: "text-emerald-300" },
            { label: "Hardcore Fallen", value: `${data.stats.fallenCount}`, accent: "text-red-300" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-4 py-3"
            >
              <div className="text-[11px] text-[var(--text-secondary)]">{stat.label}</div>
              <div className={`mt-0.5 font-mono-tabular text-xl font-bold ${stat.accent}`}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </header>

      {checkoutStatus === "success" && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200">
          Guild Museum Plan activated! Refresh shortly if your upgraded badge has not appeared yet.
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* 4 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {[
          { key: "albums" as const, label: `Raid Night Albums (${data.raidNightAlbums.length})`, icon: Camera },
          { key: "roster" as const, label: `Roster Progression (${data.livingMembers.length})`, icon: Users },
          { key: "fallen" as const, label: `Hall of Fallen Heroes (${data.fallenMembers.length})`, icon: Skull },
          ...(isOfficer ? [{ key: "settings" as const, label: "Museum Settings", icon: Settings }] : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition ${
                active
                  ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Raid Night Albums */}
      {activeTab === "albums" && (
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
                          onClick={() => handlePostRecap(album.albumKey)}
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

                    {/* Encounters */}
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

                    {/* Pooled Multi-Perspective Photos */}
                    {album.pooledPhotos.length > 0 && (
                      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {album.pooledPhotos.map((photo) => (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() => setLightboxPhoto(photo)}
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

                    {/* Notable Drops */}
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

                    {/* Deaths */}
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
      )}

      {/* Tab 2: Roster Progression */}
      {activeTab === "roster" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            {data.classBreakdown.map((item) => (
              <span
                key={item.classFile}
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-tabular text-[11px]"
                style={{ color: getClassColor(item.classFile) }}
              >
                {formatClassName(item.classFile)} × {item.count}
              </span>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.livingMembers.map((m) => {
              const badge = getRulesetBadge(m.rulesetSlug);
              const bossCount = data.bossKillCountsByCharId[m.id] ?? 0;
              return (
                <Link
                  key={m.id}
                  href={getChronicleSharePath(m)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--border-brass)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display text-base font-bold text-[var(--text-primary)]">
                        {m.firstName} {m.surname}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        Lv <strong className="text-[var(--text-primary)]">{m.currentLevel}</strong>{" "}
                        <span style={{ color: getClassColor(m.classFile) }}>
                          {formatClassName(m.classFile)}
                        </span>
                        {m.guildRank ? ` • ${m.guildRank}` : ""}
                      </div>
                    </div>
                    <span
                      className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: badge.bg,
                        color: badge.text,
                        borderColor: badge.border,
                      }}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1 font-mono-tabular">
                      <Clock className="h-3 w-3 text-[var(--accent-gold)]" />
                      {formatPlayed(m.totalPlayedSeconds)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Swords className="h-3 w-3 text-orange-400" />
                      {bossCount} boss kills
                    </span>
                    {m.bnetVerifiedOwner && (
                      <span className="inline-flex items-center gap-1 text-sky-300">
                        <ShieldCheck className="h-3 w-3" /> Verified
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 3: Hall of Fallen Heroes */}
      {activeTab === "fallen" && (
        <div>
          {data.fallenMembers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-secondary)]">
              No fallen Hardcore guildmates yet — long may they survive!
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.fallenMembers.map((f) => (
                <Link
                  key={f.id}
                  href={getChronicleSharePath(f)}
                  className="rounded-xl border border-red-900/70 bg-gradient-to-b from-[#1a1116] to-[var(--bg-surface)] p-5 transition hover:border-red-500/70"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-bold text-[var(--text-primary)]">
                      {f.firstName} {f.surname}
                    </span>
                    <span className="rounded-full bg-red-950/80 px-2 py-0.5 text-[10px] font-semibold text-red-200">
                      Fallen Lv {f.fallenLevel ?? f.currentLevel}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-red-200/90">
                    <Swords className="mr-1 inline h-3 w-3 text-red-400" />
                    Slain by {f.fallenKiller ?? "Unknown"} in {f.fallenZone ?? "Unknown"}
                  </p>
                  {f.fallenEpitaph && (
                    <p className="mt-2 text-xs italic text-[var(--text-secondary)]">
                      &ldquo;{f.fallenEpitaph}&rdquo;
                    </p>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: GM / Officer Museum Settings */}
      {activeTab === "settings" && isOfficer && data.museum && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
        >
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              Guild Museum Settings
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Customize branding, privacy, and your encrypted Discord raid-night recap webhook.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Guild Motto
              </label>
              <input
                type="text"
                value={motto}
                onChange={(e) => setMotto(e.target.value)}
                maxLength={200}
                placeholder="For the Hearth!"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Accent Color (Hex)
              </label>
              <input
                type="text"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                placeholder="#e5b85c"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Custom Banner URL (HTTPS • Guild Museum Plan)
            </label>
            <input
              type="url"
              value={bannerUrl}
              onChange={(e) => setBannerUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="accent-[#e5b85c]"
            />
            Private Guild Museum (members &amp; officers only • Guild Museum Plan)
          </label>

          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <div className="text-xs font-semibold tracking-wider text-[var(--accent-gold)] uppercase">
              Discord Raid-Night Recap Webhook
            </div>
            {data.adminMeta?.webhookConfigured && (
              <div className="rounded-lg border border-emerald-700/40 bg-emerald-950/20 px-3 py-2 font-mono text-[11px] text-emerald-200">
                Configured: {data.adminMeta.maskedWebhookUrl}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                New Webhook URL (encrypted with AES-256-GCM; leave blank to keep current)
              </label>
              <input
                type="password"
                value={webhookInput}
                onChange={(e) => setWebhookInput(e.target.value)}
                placeholder="https://discord.com/api/webhooks/..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Channel Label
                </label>
                <input
                  type="text"
                  value={channelLabel}
                  onChange={(e) => setChannelLabel(e.target.value)}
                  placeholder="#raid-recaps"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <label className="flex items-center gap-2 self-end pb-2 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={autoRecap}
                  onChange={(e) => setAutoRecap(e.target.checked)}
                  className="accent-[#e5b85c]"
                />
                Enable auto-recap flag (Pro)
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-xl bg-[var(--accent-gold)] px-4 py-2 text-xs font-bold text-[#0b0e14] hover:brightness-110 disabled:opacity-60"
            >
              {savingSettings ? "Saving..." : "Save Settings"}
            </button>
            {data.adminMeta?.webhookConfigured && (
              <button
                type="button"
                disabled={sendingAlbumKey === "__test__"}
                onClick={() => handlePostRecap(undefined, true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] hover:bg-[var(--bg-elevated)]"
              >
                <Send className="h-3.5 w-3.5" />
                Send Test Recap
              </button>
            )}
          </div>
        </form>
      )}

      {/* Multi-Perspective Screenshot Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="relative max-w-4xl rounded-xl border border-[var(--border-brass)]/50 bg-[var(--bg-surface)] p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Close photo"
              className="absolute right-3 top-3 rounded-full bg-black/70 p-1.5 text-white hover:bg-black"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxPhoto.signedUrl}
              alt={lightboxPhoto.caption ?? "Raid Night Photo"}
              className="max-h-[80vh] w-auto rounded-lg"
            />
            <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>
                Captured by{" "}
                <strong style={{ color: getClassColor(lightboxPhoto.photographerClass) }}>
                  {lightboxPhoto.photographerName}
                </strong>
              </span>
              <span>{new Date(lightboxPhoto.capturedAt).toLocaleString()}</span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
