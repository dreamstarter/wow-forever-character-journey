import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Users } from "lucide-react";
import { resolveTwoSegmentGuild } from "@/lib/guild/guild-hall-loader";

export const dynamic = "force-dynamic";

/**
 * Collision-free 2-segment Guild Hall shorthand resolver (`/g/[region-or-realm]/[guild_slug]`).
 * Redirects to the canonical `/g/[region]/[faction]/[guild_slug]` URL when unique,
 * or presents a faction picker when both Alliance and Horde share the same guild name.
 */
export default async function GuildShorthandPage({
  params,
}: {
  params: Promise<{ region: string; faction: string }>;
}) {
  const { region: regionOrRealm, faction: guildSlug } = await params;
  const matches = await resolveTwoSegmentGuild(regionOrRealm, guildSlug);

  if (matches.length === 0) {
    notFound();
  }

  if (matches.length === 1) {
    const m = matches[0]!;
    redirect(`/g/${m.region}/${m.faction}/${m.guildSlug}`);
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-16 text-center">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8">
        <Users className="mx-auto h-8 w-8 text-[var(--accent-gold)]" />
        <h1 className="mt-3 font-display text-2xl font-bold text-[var(--text-primary)]">
          Multiple Guilds Found
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Choose which faction&apos;s Guild Hall you want to visit:
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {matches.map((m) => (
            <Link
              key={`${m.region}:${m.faction}:${m.guildSlug}`}
              href={`/g/${m.region}/${m.faction}/${m.guildSlug}`}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 transition hover:border-[var(--border-brass)]"
            >
              <div className="font-display text-base font-bold text-[var(--text-primary)]">
                &lt;{m.guildName}&gt;
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)] uppercase">
                {m.region} • {m.faction} •{" "}
                {m.isPrivate ? "Private Guild Museum" : `${m.memberCount} members`}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
