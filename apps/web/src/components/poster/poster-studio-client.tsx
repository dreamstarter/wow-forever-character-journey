"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Loader2, Lock, Printer, Sparkles } from "lucide-react";
import {
  KEEPSAKE_POSTER_PRICE_CENTS,
  PROFILE_THEME_OPTIONS,
  type ProfileTheme,
} from "@/lib/billing/constants";

interface PosterStudioClientProps {
  characterId: string;
  characterName: string;
  region: string;
  slug: string;
  isOwner: boolean;
  unlocked: boolean;
  initialTheme: ProfileTheme;
  checkoutStatus: string | null;
}

export function PosterStudioClient({
  characterId,
  characterName,
  region,
  slug,
  isOwner,
  unlocked,
  initialTheme,
  checkoutStatus,
}: PosterStudioClientProps) {
  const [theme, setTheme] = useState<ProfileTheme>(initialTheme);
  const [showTrophies, setShowTrophies] = useState(true);
  const [showMilestones, setShowMilestones] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewUrl = `/api/characters/${encodeURIComponent(region)}/${encodeURIComponent(slug)}/poster?theme=${encodeURIComponent(theme)}&trophies=${showTrophies ? "1" : "0"}&milestones=${showMilestones ? "1" : "0"}`;
  const downloadUrl = `${previewUrl}&download=1`;

  async function handleUnlockKeepsake() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product: "keepsake_poster",
          characterId,
          posterTheme: theme,
        }),
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error ?? "Could not start checkout.");
        return;
      }
      window.location.assign(json.url);
    } catch {
      setError("Network error while connecting to Stripe checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <Link
            href={`/c/${region}/${slug}`}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to {characterName} Chronicle
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
            Journey Poster Keepsake Studio
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            High-resolution 1200×1800 portrait infographic featuring your map trail, top allies, deaths, boss kills, and iconic loot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {unlocked ? (
            <>
              <a
                href={downloadUrl}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-gold)] px-4 py-2 text-xs font-bold text-[#0b0e14] transition hover:brightness-110"
              >
                <Download className="h-4 w-4" />
                Download HD PNG
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-brass)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--bg-elevated)]"
              >
                <Printer className="h-4 w-4" />
                Save Print-Ready PDF
              </button>
            </>
          ) : isOwner ? (
            <button
              type="button"
              onClick={handleUnlockKeepsake}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-gold)] px-4 py-2.5 text-xs font-bold text-[#0b0e14] transition hover:brightness-110 disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Unlock HD Poster (${(KEEPSAKE_POSTER_PRICE_CENTS / 100).toFixed(0)} one-time)
            </button>
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(`/c/${region}/${slug}/poster`)}`}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Lock className="h-3.5 w-3.5" />
              Owner login required to unlock HD download
            </Link>
          )}
        </div>
      </div>

      {checkoutStatus === "success" && (
        <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200 print:hidden">
          {unlocked
            ? "Payment confirmed — your unwatermarked HD Journey Poster is ready to download or print!"
            : "Payment received! Stripe webhook confirmation is finishing — refresh in a few seconds if the watermark is still shown."}
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200 print:hidden">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="space-y-3 print:hidden">
          <div className="text-xs font-semibold tracking-wider text-[var(--accent-gold)] uppercase">
            Poster Theme
          </div>
          {PROFILE_THEME_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              className={`w-full rounded-xl border p-3 text-left transition ${
                theme === opt.id
                  ? "border-[var(--border-brass)] bg-[var(--bg-elevated)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-brass)]/60"
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-4 w-4 rounded-full border"
                  style={{ backgroundColor: opt.swatchBg, borderColor: opt.swatchAccent }}
                />
                <span className="text-xs font-semibold text-[var(--text-primary)]">{opt.label}</span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{opt.description}</p>
            </button>
          ))}

          <div className="mt-4 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div className="text-[11px] font-semibold tracking-wider text-[var(--accent-gold)] uppercase">
              Poster Sections
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={showTrophies}
                onChange={(e) => setShowTrophies(e.target.checked)}
                className="accent-[var(--accent-gold)]"
              />
              <span>Show Trophy Badges</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={showMilestones}
                onChange={(e) => setShowMilestones(e.target.checked)}
                className="accent-[var(--accent-gold)]"
              />
              <span>Show Milestone Callouts</span>
            </label>
          </div>
        </aside>

        <div className="flex justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xl print:border-0 print:bg-transparent print:p-0 print:shadow-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={previewUrl}
            src={previewUrl}
            alt={`${characterName} Level 1-60 Journey Poster`}
            className="max-h-[82vh] w-auto rounded-xl border border-[var(--border-brass)]/40 object-contain print:max-h-none print:w-full print:rounded-none print:border-0"
          />
        </div>
      </div>
    </div>
  );
}
