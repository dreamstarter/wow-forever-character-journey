"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Camera,
  Clock,
  Crown,
  Hammer,
  Loader2,
  Lock,
  Settings,
  Shield,
  ShieldCheck,
  Skull,
  Sparkles,
  Swords,
  Timer,
  Users,
} from "lucide-react";
import { ImageLightboxModal } from "@/components/ui/image-lightbox-modal";
import { RulesetBadge } from "@/components/ui/ruleset-badge";
import { GUILD_MUSEUM_PRICE_CENTS } from "@/lib/billing/constants";
import {
  formatClassName,
  formatDateTime,
  formatPlayed,
  getChronicleSharePath,
  getClassColor,
} from "@/lib/format/wow";
import type { GuildHallPayload, PooledScreenshot } from "@/lib/guild/types";
import { GuildAttunementsTab } from "./guild-attunements-tab";
import { GuildCraftersTab } from "./guild-crafters-tab";
import { GuildDuelistsTab } from "./guild-duelists-tab";
import { GuildMuseumSettingsForm } from "./guild-museum-settings-form";
import { GuildProgressionTab } from "./guild-progression-tab";
import { RaidNightAlbumsTab } from "./raid-night-albums-tab";

type GuildTab = "albums" | "progression" | "crafters" | "attunements" | "duelists" | "roster" | "fallen" | "settings";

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

      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        {[
          { key: "albums" as const, label: `Raid Night Albums (${data.raidNightAlbums.length})`, icon: Camera },
          { key: "progression" as const, label: `Progression (${data.progression?.totalAttempts ?? 0})`, icon: Timer },
          { key: "crafters" as const, label: `Crafters (${data.crafters?.totalRecipes ?? 0})`, icon: Hammer },
          { key: "attunements" as const, label: "Attunements", icon: Shield },
          { key: "duelists" as const, label: `Duelists (${data.duelists?.totalDuels ?? 0})`, icon: Swords },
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

      {activeTab === "albums" && (
        <RaidNightAlbumsTab
          data={data}
          initialAlbumKey={initialAlbumKey}
          isOfficer={isOfficer}
          sendingAlbumKey={sendingAlbumKey}
          onPostRecap={handlePostRecap}
          onSelectPhoto={setLightboxPhoto}
        />
      )}

      {activeTab === "progression" && (
        <GuildProgressionTab
          progression={data.progression}
          isOfficer={isOfficer}
          onUpgrade={data.museum ? () => void handleUpgradeGuildMuseum() : undefined}
        />
      )}

      {activeTab === "crafters" && (
        <GuildCraftersTab
          crafters={data.crafters}
          isOfficer={isOfficer}
          onUpgrade={data.museum ? () => void handleUpgradeGuildMuseum() : undefined}
        />
      )}

      {activeTab === "attunements" && (
        <GuildAttunementsTab
          attunements={data.attunements}
          isOfficer={isOfficer}
          onUpgrade={data.museum ? () => void handleUpgradeGuildMuseum() : undefined}
        />
      )}

      {activeTab === "duelists" && (
        <GuildDuelistsTab
          duelists={data.duelists}
          isOfficer={isOfficer}
          onUpgrade={data.museum ? () => void handleUpgradeGuildMuseum() : undefined}
        />
      )}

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
                    <RulesetBadge rulesetSlug={m.rulesetSlug} isHardcore={m.isHardcore} />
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

      {activeTab === "settings" && isOfficer && data.museum && (
        <GuildMuseumSettingsForm
          museum={data.museum}
          adminMeta={data.adminMeta}
          sendingTest={sendingAlbumKey === "__test__"}
          onSendTestRecap={() => void handlePostRecap(undefined, true)}
          onError={setError}
          onNotice={setNotice}
          onSaved={(museumPatch, adminPatch) => {
            setData((prev) => ({
              ...prev,
              museum: prev.museum ? { ...prev.museum, ...museumPatch } : null,
              adminMeta: prev.adminMeta
                ? {
                    ...prev.adminMeta,
                    discordChannelLabel: adminPatch.discordChannelLabel,
                    discordAutoRecap: adminPatch.discordAutoRecap,
                    webhookConfigured: adminPatch.webhookConfigured,
                    maskedWebhookUrl:
                      adminPatch.maskedWebhookUrl !== undefined
                        ? adminPatch.maskedWebhookUrl
                        : prev.adminMeta.maskedWebhookUrl,
                  }
                : null,
            }));
          }}
        />
      )}

      {lightboxPhoto && (
        <ImageLightboxModal
          src={lightboxPhoto.signedUrl}
          alt={lightboxPhoto.caption ?? "Raid Night Photo"}
          ariaLabel={`Raid night photo by ${lightboxPhoto.photographerName}`}
          onClose={() => setLightboxPhoto(null)}
          footer={
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>
                Captured by{" "}
                <strong style={{ color: getClassColor(lightboxPhoto.photographerClass) }}>
                  {lightboxPhoto.photographerName}
                </strong>
              </span>
              <span suppressHydrationWarning>{formatDateTime(lightboxPhoto.capturedAt)}</span>
            </div>
          }
        />
      )}
    </main>
  );
}
