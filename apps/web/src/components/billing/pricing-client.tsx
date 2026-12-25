"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Crown, ExternalLink, Loader2, ShieldCheck, Sparkles, Users } from "lucide-react";
import {
  FREE_GUILD_MAX_ALBUMS,
  FREE_TIER_MAX_SCREENSHOTS,
  GUILD_MUSEUM_PRICE_CENTS,
  KEEPSAKE_POSTER_PRICE_CENTS,
  SOLO_PRO_PRICE_CENTS,
  type PlanTier,
} from "@/lib/billing/constants";

interface CharacterOption {
  id: string;
  region: string;
  slug: string;
  label: string;
  level: number;
}

interface PricingClientProps {
  isAuthenticated: boolean;
  planTier: PlanTier;
  isSoloPro: boolean;
  cloudScreenshots: number;
  activeCharacters: number;
  stripeConfigured: boolean;
  characters: CharacterOption[];
  checkoutStatus: string | null;
}

export function PricingClient({
  isAuthenticated,
  isSoloPro,
  cloudScreenshots,
  activeCharacters,
  stripeConfigured,
  characters,
  checkoutStatus,
}: PricingClientProps) {
  const [selectedCharId, setSelectedCharId] = useState<string>(characters[0]?.id ?? "");
  const [busyProduct, setBusyProduct] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedChar = characters.find((c) => c.id === selectedCharId) ?? characters[0] ?? null;

  async function startCheckout(product: "solo_pro" | "keepsake_poster") {
    if (!isAuthenticated) {
      window.location.assign("/login?next=/pricing");
      return;
    }
    setBusyProduct(product);
    setError(null);
    try {
      const body =
        product === "solo_pro"
          ? { product: "solo_pro" }
          : {
              product: "keepsake_poster",
              characterId: selectedChar?.id,
              posterTheme: "parchment",
            };
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error ?? "Could not start checkout session.");
        return;
      }
      window.location.assign(json.url);
    } catch {
      setError("Network error while connecting to Stripe.");
    } finally {
      setBusyProduct(null);
    }
  }

  async function openBillingPortal() {
    setBusyProduct("portal");
    setError(null);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error ?? "Could not open billing portal.");
        return;
      }
      window.location.assign(json.url);
    } catch {
      setError("Network error while opening billing portal.");
    } finally {
      setBusyProduct(null);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-brass)]/45 bg-[var(--bg-surface)] px-3.5 py-1 text-[11px] font-semibold tracking-wider text-[var(--accent-gold)] uppercase">
          <Sparkles className="h-3.5 w-3.5" />
          Forever Chronicle Plans
        </div>
        <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          Preserve Every Mile from Level 1 to 60
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-[var(--text-secondary)]">
          Support cloud storage, custom Chronicle themes, and print-ready keepsake posters — while keeping the in-game WoW: Forever addon 100% free forever.
        </p>
      </div>

      {checkoutStatus === "success" && (
        <div className="mx-auto mt-6 max-w-2xl rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-center text-xs text-emerald-200">
          Thank you! Your checkout completed. If your plan badge has not updated yet, wait a moment for the Stripe webhook and refresh.
        </div>
      )}

      {!stripeConfigured && (
        <div className="mx-auto mt-6 max-w-2xl rounded-xl border border-amber-600/45 bg-amber-950/25 px-4 py-3 text-center text-xs text-amber-200">
          Stripe test/live keys are not yet set on this environment (<code className="font-mono">STRIPE_SECRET_KEY</code>). Preview the plans and Journey Poster studio freely; checkout activates as soon as keys are configured.
        </div>
      )}

      {error && (
        <div className="mx-auto mt-6 max-w-2xl rounded-xl border border-red-500/45 bg-red-950/30 px-4 py-3 text-center text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {/* Free Tier */}
        <section className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
            Explorer
          </div>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">Free Tier</h2>
          <div className="mt-4 flex items-baseline gap-1">
            <span className="text-4xl font-extrabold text-[var(--text-primary)]">$0</span>
            <span className="text-xs text-[var(--text-secondary)]">/ forever</span>
          </div>
          <ul className="mt-6 flex-1 space-y-2.5 text-xs text-[var(--text-secondary)]">
            {[
              "1 active cloud character",
              `Up to ${FREE_TIER_MAX_SCREENSHOTS} cloud screenshots`,
              "Manual /hat export & desktop sync watcher",
              "Standard obsidian & brass theme",
              "Public read-only Chronicle & OG cards",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          {isAuthenticated && !isSoloPro ? (
            <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-center text-xs text-[var(--text-secondary)]">
              Current Plan ({activeCharacters} char • {cloudScreenshots}/{FREE_TIER_MAX_SCREENSHOTS} shots)
            </div>
          ) : (
            <Link
              href="/import"
              className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-center text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-brass)]"
            >
              Try Free Import
            </Link>
          )}
        </section>

        {/* Solo Pro */}
        <section className="flex flex-col rounded-2xl border-2 border-[var(--border-brass)] bg-[var(--bg-elevated)] p-6 shadow-2xl">
          <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--accent-gold)]/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[var(--accent-gold)] uppercase">
            <Crown className="h-3 w-3" />
            Most Popular
          </div>
          <h2 className="mt-2 text-xl font-bold text-[var(--text-primary)]">Solo Pro</h2>
          <div className="mt-4 flex items-baseline gap-1">
            <span className="text-4xl font-extrabold text-[var(--accent-gold)]">
              ${(SOLO_PRO_PRICE_CENTS / 100).toFixed(0)}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">/ month</span>
          </div>
          <ul className="mt-6 flex-1 space-y-2.5 text-xs text-[var(--text-primary)]">
            {[
              "Unlimited characters across every ruleset",
              "Unlimited HD cloud screenshot storage",
              "Full-resolution map trail replays",
              "Custom themes (Parchment, Dark Fantasy, Class Hall)",
              "Priority desktop sync processing",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          {isSoloPro ? (
            <button
              type="button"
              disabled={busyProduct === "portal"}
              onClick={openBillingPortal}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--bg-surface)]"
            >
              {busyProduct === "portal" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ExternalLink className="h-3.5 w-3.5" />
              )}
              Manage Subscription
            </button>
          ) : (
            <button
              type="button"
              disabled={busyProduct === "solo_pro"}
              onClick={() => startCheckout("solo_pro")}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-gold)] px-4 py-2.5 text-xs font-bold text-[#0b0e14] transition hover:brightness-110 disabled:opacity-60"
            >
              {busyProduct === "solo_pro" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Upgrade to Solo Pro
            </button>
          )}
        </section>

        {/* Journey Poster Keepsake */}
        <section className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="text-xs font-semibold tracking-wider text-amber-300 uppercase">
            One-Time Keepsake
          </div>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">Journey Poster</h2>
          <div className="mt-4 flex items-baseline gap-1">
            <span className="text-4xl font-extrabold text-[var(--text-primary)]">
              ${(KEEPSAKE_POSTER_PRICE_CENTS / 100).toFixed(0)}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">one-time</span>
          </div>
          <ul className="mt-6 flex-1 space-y-2.5 text-xs text-[var(--text-secondary)]">
            {[
              "High-res 1200×1800 PNG download (unwatermarked)",
              "Print-ready PDF via Poster Studio",
              "Map route milestones & top allies",
              "Total deaths, boss kills & iconic loot",
              "4 themed museum poster styles",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {characters.length > 0 ? (
            <div className="mt-5 space-y-2">
              <select
                aria-label="Choose character for Journey Poster"
                value={selectedCharId}
                onChange={(e) => setSelectedCharId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} (Lv {c.level})
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                {selectedChar && (
                  <Link
                    href={`/c/${selectedChar.region}/${selectedChar.slug}/poster`}
                    className="flex-1 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-center text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-brass)]"
                  >
                    Preview
                  </Link>
                )}
                <button
                  type="button"
                  disabled={busyProduct === "keepsake_poster"}
                  onClick={() => startCheckout("keepsake_poster")}
                  className="flex-1 whitespace-nowrap rounded-xl border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs font-bold text-[var(--accent-gold)] hover:bg-[var(--border-brass)]/20 disabled:opacity-60"
                >
                  {busyProduct === "keepsake_poster"
                    ? "Loading..."
                    : `Buy ($${(KEEPSAKE_POSTER_PRICE_CENTS / 100).toFixed(0)})`}
                </button>
              </div>
            </div>
          ) : (
            <Link
              href={isAuthenticated ? "/sync" : "/login?next=/pricing"}
              className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2.5 text-center text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-brass)]"
            >
              {isAuthenticated ? "Sync a Character to Preview" : "Sign In to Create Poster"}
            </Link>
          )}
        </section>

        {/* Guild Museum Plan */}
        <section className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold tracking-wider text-sky-300 uppercase">
            <Users className="h-3.5 w-3.5" />
            For Guilds
          </div>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)]">Guild Museum</h2>
          <div className="mt-4 flex items-baseline gap-1">
            <span className="text-4xl font-extrabold text-[var(--text-primary)]">
              ${(GUILD_MUSEUM_PRICE_CENTS / 100).toFixed(0)}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">/ month</span>
          </div>
          <ul className="mt-6 flex-1 space-y-2.5 text-xs text-[var(--text-secondary)]">
            {[
              "Shared timeline & unlimited raid-night albums",
              "Roster-wide HD screenshot pooling",
              "Custom banner, motto, accent & Private Mode",
              "Discord raid-night recap webhook",
              `Free guilds include latest ${FREE_GUILD_MAX_ALBUMS} raid nights`,
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <Link
            href="/settings"
            className="mt-6 rounded-xl border border-sky-500/45 bg-sky-950/25 px-4 py-2.5 text-center text-xs font-semibold text-sky-200 transition hover:bg-sky-950/45"
          >
            Claim &amp; Upgrade Guild Hall
          </Link>
        </section>
      </div>

      {/* Blizzard ToS Compliance Pledge */}
      <div className="mt-10 flex items-center justify-center gap-3 rounded-xl border border-emerald-800/40 bg-emerald-950/15 px-5 py-3.5 text-xs text-emerald-200">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
        <span>
          <strong>Blizzard ToS Pledge:</strong> The Hearth and Trail in-game Lua addon is 100% free forever — zero paywalls, zero locked features, zero ads, and zero in-game payment links.
        </span>
      </div>
    </main>
  );
}
