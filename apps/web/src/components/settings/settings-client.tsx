"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import type { RosterCharacterSummary } from "@/lib/chronicle/types";
import { ADDON_DIRECT_DOWNLOAD_URL, CURSEFORGE_ADDON_URL } from "@/lib/downloads";
import { CharacterPrivacyList } from "./character-privacy-list";
import { PublicRosterSection } from "./public-roster-section";
import { SyncTokensSection, type SyncTokenItem } from "./sync-tokens-section";

export type { SyncTokenItem };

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
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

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

        <PublicRosterSection
          initialPublicHandle={initialPublicHandle}
          initialPublicRosterEnabled={initialPublicRosterEnabled}
          initialPublicBio={initialPublicBio}
          onError={setErrorBanner}
        />

        <CharacterPrivacyList
          characters={characters}
          onCharactersChange={setCharacters}
          onError={setErrorBanner}
        />

        <SyncTokensSection initialTokens={initialTokens} onError={setErrorBanner} />
      </div>
    </main>
  );
}
