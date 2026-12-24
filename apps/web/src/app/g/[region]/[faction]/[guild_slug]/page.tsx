import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RegionSchema } from "@hearth-and-trail/shared";
import { GuildHallClient } from "@/components/guild/guild-hall-client";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { loadGuildHallData } from "@/lib/guild/guild-hall-loader";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ region: string; faction: string; guild_slug: string }>;
}): Promise<Metadata> {
  const { region: rawRegion, faction, guild_slug } = await params;
  const parsedRegion = RegionSchema.safeParse(rawRegion.toLowerCase());
  if (!parsedRegion.success) {
    return { title: "Guild Hall Not Found — Hearth and Trail" };
  }

  const res = await loadGuildHallData({
    region: parsedRegion.data,
    faction,
    guildSlug: guild_slug,
    viewerUserId: null,
  });

  if (res.status === "private_denied") {
    return { title: `<${res.guildName}> — Private Guild Museum` };
  }
  if (res.status !== "ok") {
    return { title: "Guild Hall Not Found — Hearth and Trail" };
  }

  const g = res.data;
  const title = `<${g.guildName}> (${g.region.toUpperCase()} ${g.faction}) — Guild Museum`;
  const description = `${g.stats.memberCount} members • ${g.stats.totalBossKills} merged boss kills • ${g.stats.totalPooledPhotos} pooled raid screenshots • ${g.stats.fallenCount} Fallen Hardcore memorials.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function GuildHallPage({
  params,
  searchParams,
}: {
  params: Promise<{ region: string; faction: string; guild_slug: string }>;
  searchParams: Promise<{ album?: string; checkout?: string }>;
}) {
  const { region: rawRegion, faction, guild_slug } = await params;
  const query = await searchParams;
  const parsedRegion = RegionSchema.safeParse(rawRegion.toLowerCase());
  if (!parsedRegion.success) {
    notFound();
  }

  const user = await getOptionalSessionUser().catch(() => null);
  const res = await loadGuildHallData({
    region: parsedRegion.data,
    faction,
    guildSlug: guild_slug,
    viewerUserId: user?.userId ?? null,
  });

  if (res.status === "not_found") {
    notFound();
  }

  if (res.status === "private_denied") {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10">
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            &lt;{res.guildName}&gt; — Private Guild Museum
          </h1>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            Sign in with an account that owns a character in this guild (or is added as an officer) to view Raid Night Albums and roster details.
          </p>
        </div>
      </main>
    );
  }

  return (
    <GuildHallClient
      initialData={res.data}
      initialAlbumKey={query.album ?? null}
      checkoutStatus={query.checkout ?? null}
    />
  );
}
