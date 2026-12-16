import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RegionSchema } from "@hearth-and-trail/shared";
import { Clock, ShieldCheck, Skull, Star, Swords, Users } from "lucide-react";
import { loadGuildChronicle } from "@/lib/community/community-loader";
import {
  formatClassName,
  formatPlayed,
  getChronicleSharePath,
  getClassColor,
  getRulesetBadge,
} from "@/lib/format/wow";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ region: string; faction: string; guild_slug: string }>;
}): Promise<Metadata> {
  const { region: rawRegion, faction, guild_slug } = await params;
  const parsedRegion = RegionSchema.safeParse(rawRegion.toLowerCase());
  if (!parsedRegion.success) {
    return { title: "Guild Chronicle Not Found — Hearth and Trail" };
  }

  const guild = await loadGuildChronicle({
    region: parsedRegion.data,
    faction,
    guildSlug: guild_slug,
  });
  if (!guild) {
    return { title: "Guild Chronicle Not Found — Hearth and Trail" };
  }

  const title = `<${guild.guildName}> (${guild.region.toUpperCase()} ${guild.faction}) — Guild Chronicle`;
  const description = `${guild.stats.memberCount} opted-in members • Avg Lv ${guild.stats.avgLevel} • ${guild.stats.fallenCount} Fallen Hardcore memorials on Hearth and Trail.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function GuildChroniclePage({
  params,
}: {
  params: Promise<{ region: string; faction: string; guild_slug: string }>;
}) {
  const { region: rawRegion, faction, guild_slug } = await params;
  const parsedRegion = RegionSchema.safeParse(rawRegion.toLowerCase());
  if (!parsedRegion.success) {
    notFound();
  }

  const guild = await loadGuildChronicle({
    region: parsedRegion.data,
    faction,
    guildSlug: guild_slug,
  });
  if (!guild) {
    notFound();
  }

  const isHorde = guild.faction === "horde";

  return (
    <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <header
        className={`rounded-2xl border p-6 sm:p-8 ${
          isHorde
            ? "border-red-900/60 bg-gradient-to-br from-[#1d1115] via-[var(--bg-surface)] to-[#10141e]"
            : "border-sky-900/60 bg-gradient-to-br from-[#101827] via-[var(--bg-surface)] to-[#10141e]"
        }`}
      >
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-brass)]/50 bg-[var(--bg-canvas)]/75 px-3 py-1 font-mono-tabular text-[11px] font-semibold tracking-widest text-[var(--accent-gold)] uppercase">
          <Users className="h-3.5 w-3.5" />
          Realmless Guild Chronicle • {guild.region.toUpperCase()} • {guild.faction}
        </div>
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
          &lt;{guild.guildName}&gt;
        </h1>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
          Showing only characters who explicitly opted into{" "}
          <strong className="text-[var(--text-primary)]">Guild Chronicle</strong> sharing in{" "}
          <Link href="/settings" className="text-[var(--accent-gold)] underline">
            Settings
          </Link>
          .
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-4 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Opted-In Roster</div>
            <div className="mt-0.5 font-mono-tabular text-xl font-bold text-[var(--text-primary)]">
              {guild.stats.memberCount} heroes
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-4 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Average / Peak Level</div>
            <div className="mt-0.5 font-mono-tabular text-xl font-bold text-[var(--accent-gold)]">
              Lv {guild.stats.avgLevel} / Lv {guild.stats.maxLevel}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-4 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Guild /played</div>
            <div className="mt-0.5 font-mono-tabular text-xl font-bold text-sky-300">
              {formatPlayed(guild.stats.totalPlayedSeconds)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-4 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Hardcore Standing</div>
            <div className="mt-0.5 font-mono-tabular text-xl font-bold text-red-300">
              {guild.stats.hardcoreAlive} alive · {guild.stats.fallenCount} fallen
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--border-subtle)]/70 pt-4 text-xs">
          {guild.classBreakdown.map((item) => (
            <span
              key={item.classFile}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 px-2.5 py-1 font-mono-tabular text-[11px]"
              style={{ color: getClassColor(item.classFile) }}
            >
              {formatClassName(item.classFile)} × {item.count}
            </span>
          ))}
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-8">
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            Active Guild Roster ({guild.livingMembers.length})
          </h2>

          {guild.livingMembers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
              No living guild members listed.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {guild.livingMembers.map((m) => {
                const badge = getRulesetBadge(m.rulesetSlug);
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
                        <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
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
          )}

          {guild.fallenMembers.length > 0 && (
            <div className="pt-4">
              <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-semibold text-red-200">
                <Skull className="h-5 w-5 text-red-400" />
                Guild Hall of the Fallen ({guild.fallenMembers.length})
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {guild.fallenMembers.map((f) => (
                  <Link
                    key={f.id}
                    href={getChronicleSharePath(f)}
                    className="rounded-xl border border-red-900/70 bg-gradient-to-b from-[#1a1116] to-[var(--bg-surface)] p-4 transition hover:border-red-500/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-[var(--text-primary)]">
                        {f.firstName} {f.surname}
                      </span>
                      <span className="rounded-full bg-red-950/80 px-2 py-0.5 text-[10px] font-semibold text-red-200">
                        Fallen Lv {f.fallenLevel ?? f.currentLevel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-red-200/90">
                      <Swords className="mr-1 inline h-3 w-3 text-red-400" />
                      Slain by {f.fallenKiller ?? "Unknown"} in {f.fallenZone ?? "Unknown"}
                    </p>
                    <p className="mt-1 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      Survived {formatPlayed(f.totalPlayedSeconds)}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        <aside className="space-y-4 lg:col-span-4">
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            Shared Guild Milestones
          </h2>
          {guild.recentMilestones.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
              No level-up or death milestones synced yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {guild.recentMilestones.map((ev) => (
                <li key={ev.id} className="p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      {ev.eventType === "DEATH" ? (
                        <Skull className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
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
                        {ev.eventType === "DEATH" ? (
                          <span className="text-red-300">
                            fell at Level {ev.level}
                            {ev.killerName ? ` to ${ev.killerName}` : ""}
                          </span>
                        ) : (
                          <span className="text-[var(--text-primary)]">
                            reached Level {ev.level}
                          </span>
                        )}
                        <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          {ev.zoneName ?? "Azeroth"}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                      {new Date(ev.occurredAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </main>
  );
}
