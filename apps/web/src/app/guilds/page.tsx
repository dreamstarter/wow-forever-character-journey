import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Crown, Lock, Shield, Sparkles, Users } from "lucide-react";
import { CornerBrackets } from "@/components/ui/ornaments";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import {
  loadGuildDirectory,
  type GuildDirectoryEntry,
} from "@/lib/guild/directory-loader";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Guild Museums & Halls — Hearth and Trail",
  description:
    "Explore World of Warcraft: Forever Guild Halls and Guild Museums with pooled raid-night photo albums, rosters, and Hardcore memorials.",
};

function GuildDirectoryCard({ entry }: { entry: GuildDirectoryEntry }) {
  const isHorde = entry.faction === "horde";
  const isAlliance = entry.faction === "alliance";
  const accentColor = entry.accentColor || "#e5b85c";

  return (
    <Link
      href={entry.href}
      className="hat-card-sheen group relative flex flex-col justify-between overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[var(--border-brass)] hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)]"
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px]"
        style={{
          background: `linear-gradient(90deg, ${accentColor} 0%, ${accentColor}55 65%, transparent 100%)`,
        }}
      />

      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold tracking-wide text-[var(--text-primary)] transition group-hover:text-[var(--accent-gold)]">
              &lt;{entry.guildName}&gt;
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span
                className={`rounded-md border px-2 py-0.5 font-mono-tabular uppercase ${
                  isHorde
                    ? "border-red-800/60 bg-red-950/40 text-red-200"
                    : isAlliance
                      ? "border-blue-800/60 bg-blue-950/40 text-blue-200"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                }`}
              >
                {entry.region.toUpperCase()} • {entry.faction.toUpperCase()}
              </span>

              {entry.isMuseumPro && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-brass)]/75 bg-[var(--accent-gold)]/12 px-2 py-0.5 font-semibold text-[var(--accent-gold)]">
                  <Crown className="h-3 w-3" />
                  Guild Museum
                </span>
              )}

              {entry.isPrivate && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[var(--text-secondary)]">
                  <Lock className="h-3 w-3" />
                  Private
                </span>
              )}

              {entry.viewerRole && (
                <span className="inline-flex items-center gap-1 rounded-md border border-sky-700/50 bg-sky-950/40 px-2 py-0.5 text-sky-200 uppercase">
                  <Shield className="h-3 w-3" />
                  {entry.viewerRole}
                </span>
              )}
            </div>
          </div>

          <Users className="h-5 w-5 shrink-0 text-[var(--accent-gold)]/70" />
        </div>

        {entry.motto && (
          <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)] italic">
            &ldquo;{entry.motto}&rdquo;
          </p>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs">
        <span className="font-mono-tabular text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">{entry.memberCount}</strong>{" "}
          {entry.memberCount === 1 ? "opted-in hero" : "opted-in heroes"}
          {!entry.isClaimed && " • Unclaimed"}
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-gold)] transition group-hover:translate-x-0.5">
          Open Hall
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}

export default async function GuildsDirectoryPage() {
  const user = await getOptionalSessionUser().catch(() => null);
  const { myGuilds, publicGuilds } = await loadGuildDirectory(user?.userId ?? null);

  return (
    <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <section className="hat-card-sheen relative mb-8 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-gradient-to-br from-[#161e2e]/95 via-[var(--bg-surface)]/95 to-[#0d121b]/95 p-6 shadow-[0_20px_50px_rgba(0,0,0,0.42)] sm:p-8">
        <CornerBrackets tone="gold" size="sm" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-[var(--accent-gold)]/10 blur-3xl"
        />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-brass)]/75 bg-[var(--bg-canvas)]/90 px-3 py-1 text-[11px] font-medium tracking-widest text-[var(--accent-gold)] uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              Phase 3 • Guild Museums &amp; Raid Archives
            </div>
            <h1 className="font-display text-3xl font-bold tracking-wide text-[var(--text-primary)] sm:text-4xl">
              Guild Museums &amp; Halls
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
              Realmless guild rosters, deduplicated raid-night boss kills, pooled screenshot
              albums, Discord recaps, and Guild Halls of the Fallen for World of Warcraft: Forever.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/sync"
              className="hat-btn-gold inline-flex shrink-0 items-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
            >
              <span>Sync Guild Roster</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/pricing"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-brass)]/70 bg-[var(--bg-canvas)]/80 px-4 py-2.5 text-xs font-semibold whitespace-nowrap text-[var(--accent-gold)] transition hover:border-[var(--accent-gold)] hover:bg-[var(--accent-gold)]/10"
            >
              <Crown className="h-3.5 w-3.5" />
              Guild Museum Plan
            </Link>
          </div>
        </div>
      </section>

      {user && (
        <section className="mb-10">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Your Guild Halls
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Guilds linked to your synced characters or claimed Guild Museums.
              </p>
            </div>
          </div>

          {myGuilds.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 p-8 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No guilds linked to your account yet.
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                Sync a character belonging to a guild via{" "}
                <Link href="/sync" className="text-[var(--accent-gold)] underline">
                  Sync Center
                </Link>{" "}
                to open and claim its Guild Museum.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {myGuilds.map((entry) => (
                <GuildDirectoryCard
                  key={`my:${entry.region}:${entry.faction}:${entry.guildSlug}`}
                  entry={entry}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <section>
        <div className="mb-4">
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            Public Guild Halls
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Community guilds with opted-in public members or claimed public Guild Museums.
          </p>
        </div>

        {publicGuilds.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-secondary)]">
            No public Guild Halls are listed yet. Opt a character into Guild Discovery in{" "}
            <Link href="/settings" className="text-[var(--accent-gold)] underline">
              Settings
            </Link>{" "}
            to appear here.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {publicGuilds.map((entry) => (
              <GuildDirectoryCard
                key={`pub:${entry.region}:${entry.faction}:${entry.guildSlug}`}
                entry={entry}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
