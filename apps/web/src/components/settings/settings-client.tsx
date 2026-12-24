"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  UserSquare2,
} from "lucide-react";
import { ADDON_DIRECT_DOWNLOAD_URL, CURSEFORGE_ADDON_URL } from "@/lib/downloads";
import { buildGuildChroniclePath } from "@/lib/community/slugs";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import {
  formatClassName,
  getChronicleSharePath,
  getClassColor,
  getRulesetBadge,
} from "@/lib/format/wow";

export interface SyncTokenItem {
  id: string;
  label: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

interface SettingsClientProps {
  isAuthenticated: boolean;
  email: string | null;
  bnetBattletag: string | null;
  initialPublicHandle?: string | null;
  initialPublicRosterEnabled?: boolean;
  initialPublicBio?: string | null;
  initialCharacters: RosterCharacterSummary[];
  initialTokens: SyncTokenItem[];
  billingSummary?: {
    planTier: "free" | "solo_pro";
    isSoloPro: boolean;
    activeCharacters: number;
    cloudScreenshots: number;
    maxScreenshots: number | null;
  };
}

export function SettingsClient({
  isAuthenticated,
  email,
  bnetBattletag,
  initialPublicHandle = null,
  initialPublicRosterEnabled = false,
  initialPublicBio = null,
  initialCharacters,
  initialTokens,
  billingSummary,
}: SettingsClientProps) {
  const [characters, setCharacters] = useState<RosterCharacterSummary[]>(initialCharacters);
  const [tokens, setTokens] = useState<SyncTokenItem[]>(initialTokens);
  const [newTokenLabel, setNewTokenLabel] = useState("Windows Gaming PC");
  const [rawTokenOnce, setRawTokenOnce] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);
  const [togglingCharId, setTogglingCharId] = useState<string | null>(null);
  const [confirmDeleteCharId, setConfirmDeleteCharId] = useState<string | null>(null);
  const [deletingCharId, setDeletingCharId] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [publicHandle, setPublicHandle] = useState(initialPublicHandle ?? "");
  const [publicRosterEnabled, setPublicRosterEnabled] = useState(initialPublicRosterEnabled);
  const [publicBio, setPublicBio] = useState(initialPublicBio ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [copiedRosterUrl, setCopiedRosterUrl] = useState(false);

  if (!isAuthenticated) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10">
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Account &amp; Privacy Settings
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            Sign in to link your Battle.net account, toggle public Chronicles, and manage
            Personal Sync Tokens.
          </p>
          <Link
            href="/login?next=/settings"
            className="mt-6 inline-flex rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-gold)]"
          >
            Sign In to Continue
          </Link>
        </div>
      </main>
    );
  }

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
    setErrorBanner(null);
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
        setErrorBanner(data.error ?? "Failed to update character privacy.");
        return;
      }
      setCharacters((prev) =>
        prev.map((item) =>
          item.id === char.id
            ? {
                ...item,
                ...(data.character ?? patch),
              }
            : item,
        ),
      );
    } finally {
      setTogglingCharId(null);
    }
  }

  async function savePublicRosterProfile(e: React.FormEvent) {
    e.preventDefault();
    setErrorBanner(null);
    setProfileNotice(null);
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicHandle: publicHandle.trim() || null,
          publicRosterEnabled,
          publicBio: publicBio.trim() || null,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        profile?: {
          publicHandle: string | null;
          publicRosterEnabled: boolean;
          publicBio: string | null;
        };
      };
      if (!res.ok || !data.profile) {
        setErrorBanner(data.error ?? "Failed to save public roster settings.");
        return;
      }
      setPublicHandle(data.profile.publicHandle ?? "");
      setPublicRosterEnabled(data.profile.publicRosterEnabled);
      setPublicBio(data.profile.publicBio ?? "");
      setProfileNotice(
        data.profile.publicRosterEnabled && data.profile.publicHandle
          ? `Public roster live at /u/${data.profile.publicHandle}`
          : "Public roster settings saved.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function copyPublicRosterLink() {
    const clean = publicHandle.trim().toLowerCase();
    if (!clean || typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/u/${clean}`);
      setCopiedRosterUrl(true);
      setTimeout(() => setCopiedRosterUrl(false), 2000);
    } catch {
      // ignore
    }
  }

  async function removeCharacter(char: RosterCharacterSummary) {
    setErrorBanner(null);
    setDeletingCharId(char.id);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(char.region)}/${encodeURIComponent(char.slug)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorBanner(data.error ?? "Failed to remove character.");
        return;
      }
      setCharacters((prev) => prev.filter((item) => item.id !== char.id));
      setConfirmDeleteCharId(null);
    } finally {
      setDeletingCharId(null);
    }
  }

  async function copyShareUrl(char: RosterCharacterSummary) {
    const path = getChronicleSharePath(char);
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedShareId(char.id);
      setTimeout(() => setCopiedShareId((p) => (p === char.id ? null : p)), 2000);
    } catch {
      // ignore
    }
  }

  async function createToken(e: React.FormEvent) {
    e.preventDefault();
    if (!newTokenLabel.trim()) return;
    setErrorBanner(null);
    setTokenBusy(true);
    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newTokenLabel.trim() }),
      });
      const data = (await res.json()) as {
        error?: string;
        token?: { id: string; label: string; createdAt: string };
        rawToken?: string;
      };
      if (!res.ok || !data.token || !data.rawToken) {
        setErrorBanner(data.error ?? "Failed to create sync token.");
        return;
      }
      setRawTokenOnce(data.rawToken);
      setTokens((prev) => [
        {
          id: data.token!.id,
          label: data.token!.label,
          createdAt: data.token!.createdAt,
          lastUsedAt: null,
          revokedAt: null,
        },
        ...prev,
      ]);
      setNewTokenLabel("");
    } finally {
      setTokenBusy(false);
    }
  }

  async function revokeToken(id: string) {
    setErrorBanner(null);
    const res = await fetch(`/api/tokens?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setErrorBanner("Failed to revoke sync token.");
      return;
    }
    const data = (await res.json()) as { revoked?: { id: string; revokedAt: string } };
    setTokens((prev) =>
      prev.map((tok) =>
        tok.id === id
          ? { ...tok, revokedAt: data.revoked?.revokedAt ?? new Date().toISOString() }
          : tok,
      ),
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="mb-8 border-b border-[var(--border-subtle)] pb-6">
        <span className="font-mono-tabular text-xs tracking-widest text-[var(--accent-gold)] uppercase">
          Account &amp; Privacy
        </span>
        <h1 className="mt-1.5 font-display text-3xl font-bold text-[var(--text-primary)]">
          Chronicle Settings
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Signed in as{" "}
          <span className="font-mono-tabular text-[var(--text-primary)]">
            {email ?? "Authenticated Explorer"}
          </span>
        </p>
      </header>

      {errorBanner && (
        <div className="mb-6 rounded-xl border border-red-700/70 bg-red-950/40 px-4 py-3 text-xs text-red-200">
          {errorBanner}
        </div>
      )}

      <div className="space-y-8">
        {billingSummary && (
          <section className="flex flex-col gap-4 rounded-xl border border-[var(--border-brass)]/45 bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-semibold tracking-wider text-[var(--accent-gold)] uppercase">
                Plan &amp; Cloud Storage
              </div>
              <div className="mt-1 text-lg font-bold text-[var(--text-primary)]">
                {billingSummary.isSoloPro ? "Solo Pro Active" : "Free Tier"}
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {billingSummary.activeCharacters} character(s) •{" "}
                {billingSummary.cloudScreenshots}
                {billingSummary.maxScreenshots !== null
                  ? ` / ${billingSummary.maxScreenshots}`
                  : ""}{" "}
                cloud screenshots stored
              </p>
            </div>
            <Link
              href="/pricing"
              className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
            >
              {billingSummary.isSoloPro ? "Manage Plan" : "Upgrade / Keepsake Posters"}
            </Link>
          </section>
        )}

        {/* 1. Battle.net Connection & Addon Download */}
        <section className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Battle.net Identity
              </h2>
              <ShieldCheck
                className={`h-5 w-5 ${
                  bnetBattletag ? "text-sky-400" : "text-[var(--text-secondary)]"
                }`}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Linking Battle.net verifies character ownership (unlocking canonical{" "}
              <code className="text-[var(--accent-gold)]">/c/[region]/[slug]</code> public URLs)
              and discovers your WoW: Forever roster.
            </p>
            <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
              <span className="text-[var(--text-secondary)]">Linked BattleTag: </span>
              <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                {bnetBattletag ?? "Not linked"}
              </span>
            </div>
            <div className="mt-4">
              <Link
                href="/api/auth/battlenet/connect"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {bnetBattletag ? "Refresh Battle.net Roster" : "Connect Battle.net Account"}
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                HearthAndTrail Addon
              </h2>
              <Download className="h-5 w-5 text-[var(--accent-gold)]" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Zero-UI collector for WoW: Forever 1.60.1 (Patch 12.0). Extract into{" "}
              <code className="text-[var(--text-primary)]">
                _forever_\Interface\AddOns\HearthAndTrail\
              </code>{" "}
              and verify in-game with{" "}
              <code className="text-[var(--accent-gold)]">/hat status</code>.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <a
                href={CURSEFORGE_ADDON_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-[#f16436]/55 bg-[#f16436]/15 px-4 py-2 text-xs font-semibold text-[#ffbfa8] transition hover:border-[#f16436]/80 hover:bg-[#f16436]/25"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Install via CurseForge
              </a>
              <a
                href={ADDON_DIRECT_DOWNLOAD_URL}
                download="HearthAndTrail.zip"
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
              >
                <Download className="h-3.5 w-3.5" />
                Download HearthAndTrail.zip
              </a>
              <Link
                href="/sync"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)] transition hover:border-[var(--border-brass)]"
              >
                Open Sync Center
              </Link>
            </div>
          </div>
        </section>

        {/* 1.5 Public Account Roster Link (/u/[handle]) */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <UserSquare2 className="h-5 w-5 text-[var(--accent-gold)]" />
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Public Account Roster Link
              </h2>
            </div>
            {publicRosterEnabled && publicHandle.trim() && (
              <div className="flex items-center gap-2">
                <Link
                  href={`/u/${publicHandle.trim().toLowerCase()}`}
                  className="rounded-lg border border-[var(--border-brass)]/60 bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--accent-gold)] hover:bg-[var(--bg-elevated)]"
                >
                  Open /u/{publicHandle.trim().toLowerCase()} →
                </Link>
                <button
                  type="button"
                  onClick={copyPublicRosterLink}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {copiedRosterUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy URL
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
            Share one permanent URL for your opted-in public &amp; directory-listed alts without
            exposing private characters or your Account Vault.
          </p>

          <form onSubmit={savePublicRosterProfile} className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex min-w-64 flex-1 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                <span className="font-mono-tabular text-[var(--text-secondary)]">/u/</span>
                <input
                  type="text"
                  value={publicHandle}
                  onChange={(e) => setPublicHandle(e.target.value)}
                  maxLength={30}
                  placeholder="dreamstarter"
                  className="ml-1 flex-1 bg-transparent font-mono-tabular text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={publicRosterEnabled}
                  onChange={(e) => setPublicRosterEnabled(e.target.checked)}
                  className="accent-[var(--accent-gold)]"
                />
                Enable Public Roster URL
              </label>

              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save Roster Profile"}
              </button>
            </div>

            <textarea
              value={publicBio}
              onChange={(e) => setPublicBio(e.target.value)}
              maxLength={240}
              rows={2}
              placeholder="Optional adventurer bio shown on your public roster card (max 240 chars)..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-brass)] focus:outline-none"
            />

            {profileNotice && (
              <p className="text-xs text-emerald-300">{profileNotice}</p>
            )}
          </form>
        </section>

        {/* 2. Per-Character Privacy & Public Chronicle Sharing */}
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
                const badge = getRulesetBadge(char.rulesetSlug);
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
                        <span
                          className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: badge.bg,
                            color: badge.text,
                            borderColor: badge.border,
                          }}
                        >
                          {badge.label}
                        </span>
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
                        onClick={() =>
                          patchCharacterPrivacy(char, { isPublic: !char.isPublic })
                        }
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
                        {copiedShareId === char.id ? (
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

                      {confirmDeleteCharId === char.id ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingCharId === char.id}
                            onClick={() => removeCharacter(char)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-600 bg-red-900/70 px-2.5 py-1.5 text-xs font-semibold text-red-100"
                          >
                            {deletingCharId === char.id ? "Removing..." : "Confirm Remove"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCharId(null)}
                            className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCharId(char.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-900/50 bg-red-950/25 px-2.5 py-1.5 text-xs text-red-200 transition hover:bg-red-900/45"
                          title="Remove character"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Personal Sync Tokens (for CLI / Phase 4 watcher) */}
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[var(--accent-gold)]" />
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Personal Sync Tokens
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Issue revocable <code className="text-[var(--accent-gold)]">hat_sync_...</code> Bearer
            tokens for automated CLI / background watcher syncing without browser cookies.
          </p>

          <form onSubmit={createToken} className="mt-4 flex flex-wrap gap-2.5">
            <input
              type="text"
              value={newTokenLabel}
              onChange={(e) => setNewTokenLabel(e.target.value)}
              maxLength={80}
              placeholder="Device label (e.g. Home Gaming Rig)"
              className="min-w-60 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-brass)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={tokenBusy || !newTokenLabel.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Generate Token
            </button>
          </form>

          {rawTokenOnce && (
            <div className="mt-4 rounded-xl border border-amber-600/60 bg-amber-950/30 p-4">
              <p className="text-xs font-semibold text-amber-200">
                Copy your Personal Sync Token now — it will never be displayed again:
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="flex-1 break-all rounded bg-black/60 px-3 py-2 font-mono-tabular text-xs text-[var(--accent-gold)]">
                  {rawTokenOnce}
                </code>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(rawTokenOnce);
                    setCopiedToken(true);
                    setTimeout(() => setCopiedToken(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
                >
                  {copiedToken ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Token
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50">
            {tokens.length === 0 ? (
              <p className="p-4 text-xs text-[var(--text-secondary)]">
                No Personal Sync Tokens issued yet.
              </p>
            ) : (
              tokens.map((tok) => (
                <div
                  key={tok.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div>
                    <span
                      className={`font-medium ${
                        tok.revokedAt
                          ? "text-[var(--text-secondary)] line-through"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {tok.label}
                    </span>
                    <span className="ml-3 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      Created {new Date(tok.createdAt).toLocaleDateString()}
                      {tok.lastUsedAt
                        ? ` • Last used ${new Date(tok.lastUsedAt).toLocaleDateString()}`
                        : " • Never used"}
                    </span>
                  </div>

                  {tok.revokedAt ? (
                    <span className="rounded bg-red-950/50 px-2 py-0.5 text-[10px] text-red-300">
                      Revoked
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => revokeToken(tok.id)}
                      className="inline-flex items-center gap-1 rounded border border-red-900/50 bg-red-950/25 px-2.5 py-1 text-[11px] text-red-200 transition hover:bg-red-900/45"
                    >
                      <Trash2 className="h-3 w-3" />
                      Revoke
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="mt-5 rounded-lg border border-[var(--border-brass)]/50 bg-[var(--bg-canvas)] p-4 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-[var(--text-primary)]">
                  Windows Background Sync Watcher (Standalone App — No Git/Node Required)
                </div>
                <p className="mt-1 max-w-2xl text-[var(--text-secondary)]">
                  Includes the standalone Windows <code className="text-[var(--text-primary)]">.exe</code>{" "}
                  and the bundled <code className="text-[var(--text-primary)]">HearthAndTrail</code>{" "}
                  WoW addon:
                </p>
                <ol className="mt-2 list-inside list-decimal space-y-1 text-[var(--text-secondary)]">
                  <li>Download and extract the zip anywhere on your PC.</li>
                  <li>
                    Double-click{" "}
                    <code className="text-[var(--accent-gold)]">HearthAndTrail-SyncWatcher.exe</code>.
                  </li>
                  <li>
                    Pick your WoW <code className="text-[var(--text-primary)]">_forever_</code> folder
                    on any drive, choose your backup folder, paste your{" "}
                    <code className="text-[var(--accent-gold)]">hat_sync_...</code> token, and
                    optionally enable Windows auto-start.
                  </li>
                </ol>
              </div>
              <a
                href="https://github.com/dreamstarter/wow-forever-character-journey/releases/latest/download/HearthAndTrail-SyncWatcher-win64.zip"
                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
              >
                <Download className="h-3.5 w-3.5" />
                Download Windows Sync Watcher (.zip)
              </a>
            </div>
            <details className="mt-3 border-t border-[var(--border-subtle)]/70 pt-2.5">
              <summary className="cursor-pointer text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                Developer / Repo CLI Command
              </summary>
              <pre className="mt-2 overflow-x-auto rounded bg-black/60 px-3 py-2 font-mono-tabular text-[11px] text-[var(--accent-gold)]">
                {`.\\scripts\\start-sync-watcher.ps1 -Token "<your hat_sync_... token>"`}
              </pre>
            </details>
          </div>
        </section>
      </div>
    </main>
  );
}
