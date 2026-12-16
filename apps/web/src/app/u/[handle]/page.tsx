import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, ShieldCheck, Skull, Sparkles, Users, UserSquare2 } from "lucide-react";
import { loadPublicUserRoster } from "@/lib/community/community-loader";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  getChronicleSharePath,
  getClassColor,
  getRulesetBadge,
} from "@/lib/format/wow";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  const roster = await loadPublicUserRoster(handle);
  if (!roster) {
    return { title: "Public Roster Not Found — Hearth and Trail" };
  }

  const title = `${roster.profile.displayName} (@${roster.profile.publicHandle}) — Public Roster — Hearth and Trail`;
  const description = `${roster.stats.totalCharacters} WoW: Forever character${roster.stats.totalCharacters === 1 ? "" : "s"} shared • Highest Lv ${roster.stats.highestLevel} • ${formatPlayed(roster.stats.totalPlayedSeconds)} total /played.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function PublicUserRosterPage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const roster = await loadPublicUserRoster(handle);
  if (!roster) {
    notFound();
  }

  return (
    <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="mb-8 rounded-2xl border border-[var(--border-brass)]/45 bg-gradient-to-br from-[#171d2c] via-[var(--bg-surface)] to-[#10141e] p-6 sm:p-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-brass)]/50 bg-[var(--bg-canvas)]/75 px-3 py-1 font-mono-tabular text-[11px] font-semibold tracking-widest text-[var(--accent-gold)] uppercase">
          <UserSquare2 className="h-3.5 w-3.5" />
          Public Adventurer Roster • /u/{roster.profile.publicHandle}
        </div>
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
          {roster.profile.displayName}
        </h1>
        {roster.profile.publicBio && (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {roster.profile.publicBio}
          </p>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-4 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Shared Alts</div>
            <div className="mt-0.5 font-mono-tabular text-xl font-bold text-[var(--text-primary)]">
              {roster.stats.totalCharacters}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-4 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Peak Level</div>
            <div className="mt-0.5 font-mono-tabular text-xl font-bold text-[var(--accent-gold)]">
              Lv {roster.stats.highestLevel || 0}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-4 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Combined /played</div>
            <div className="mt-0.5 font-mono-tabular text-xl font-bold text-sky-300">
              {formatPlayed(roster.stats.totalPlayedSeconds)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-4 py-3">
            <div className="text-[11px] text-[var(--text-secondary)]">Hardcore Tally</div>
            <div className="mt-0.5 font-mono-tabular text-xl font-bold text-red-300">
              {roster.stats.hardcoreAlive} alive · {roster.stats.hardcoreFallen} fallen
            </div>
          </div>
        </div>

        {roster.guilds.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)]/70 pt-4 text-xs">
            <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
              <Users className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
              Guild Chronicles:
            </span>
            {roster.guilds.map((g) => (
              <Link
                key={g.href}
                href={g.href}
                className="rounded-full border border-amber-700/45 bg-amber-950/30 px-3 py-1 font-medium text-amber-200 transition hover:border-[var(--border-brass)]"
              >
                &lt;{g.guildName}&gt; • {g.region.toUpperCase()}
              </Link>
            ))}
          </div>
        )}
      </header>

      {roster.characters.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-12 text-center text-sm text-[var(--text-secondary)]">
          This player has enabled their public roster handle, but has not listed any directory-visible characters yet.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {roster.characters.map((char) => {
            const classColor = getClassColor(char.classFile);
            const badge = getRulesetBadge(char.rulesetSlug);
            const sharePath = getChronicleSharePath(char);
            const isFallen = char.isHardcore && char.hcStatus === "fallen";

            return (
              <Link
                key={char.id}
                href={sharePath}
                className={`group flex flex-col justify-between rounded-xl border bg-[var(--bg-surface)] p-5 transition hover:-translate-y-0.5 ${
                  isFallen
                    ? "border-red-900/70 hover:border-red-500/70"
                    : "border-[var(--border-subtle)] hover:border-[var(--border-brass)]"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-gold)]">
                        {char.firstName} {char.surname}
                      </h2>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        Lv <strong className="text-[var(--text-primary)]">{char.currentLevel}</strong>{" "}
                        <span style={{ color: classColor }} className="font-medium">
                          {formatClassName(char.classFile)}
                        </span>{" "}
                        • {char.region.toUpperCase()} {char.faction}
                      </p>
                    </div>
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: badge.bg,
                        color: badge.text,
                        borderColor: badge.border,
                      }}
                    >
                      {char.isHardcore && <Skull className="h-3 w-3" />}
                      {isFallen ? "Fallen HC" : badge.label}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono-tabular text-xs text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                      {formatPlayed(char.totalPlayedSeconds)}
                    </span>
                    <span>{formatCopperText(char.currentMoneyCopper)}</span>
                    {char.lastZone && <span>{char.lastZone}</span>}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)]/70 pt-3 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                    {char.bnetVerifiedOwner ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
                        Battle.net Verified
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                        Local Chronicle
                      </>
                    )}
                  </span>
                  <span className="font-semibold text-[var(--accent-gold)]">
                    Open Chronicle →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
