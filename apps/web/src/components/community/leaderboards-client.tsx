"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  Flag,
  ShieldCheck,
  Skull,
  Trophy,
  Users,
} from "lucide-react";
import type { ActiveGuildListing } from "@/lib/community/community-loader";
import type {
  LeaderboardBoardSummary,
  LeaderboardCategoryKey,
  LeaderboardEntryDto,
} from "@/lib/community/leaderboards";
import {
  formatClassName,
  formatPlayed,
  getClassColor,
  getRulesetBadge,
} from "@/lib/format/wow";

const CATEGORIES: Array<{
  key: LeaderboardCategoryKey;
  label: string;
  description: string;
}> = [
  {
    key: "fastest_60",
    label: "Fastest 1–60",
    description: "Lowest total /played among Battle.net-verified Level 60 heroes",
  },
  {
    key: "fastest_pace",
    label: "Fastest Pace (20+)",
    description: "Lowest hours per level among verified Lv 20+ heroes",
  },
  {
    key: "hc_longest_survival",
    label: "Longest Hardcore Survival",
    description: "Highest /played time achieved by verified Hardcore heroes",
  },
  {
    key: "hc_active_streaks",
    label: "Active Hardcore Streaks",
    description: "Living Hardcore heroes ranked by level and survival /played",
  },
];

interface LeaderboardsClientProps {
  summary: LeaderboardBoardSummary;
  activeGuilds: ActiveGuildListing[];
  isAuthenticated: boolean;
}

export function LeaderboardsClient({
  summary,
  activeGuilds,
  isAuthenticated,
}: LeaderboardsClientProps) {
  const [category, setCategory] = useState<LeaderboardCategoryKey>("fastest_60");
  const [rulesetFilter, setRulesetFilter] = useState<string>("all");
  const [classFilter, setClassFilter] = useState<string>("all");

  const [reportingEntry, setReportingEntry] = useState<LeaderboardEntryDto | null>(null);
  const [reportReason, setReportReason] = useState<
    "impossible_pace" | "tampered_played" | "armory_mismatch" | "other"
  >("impossible_pace");
  const [reportDetails, setReportDetails] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const filteredEntries = useMemo(() => {
    const raw = summary.boards[category] ?? [];
    return raw.filter((entry) => {
      if (rulesetFilter !== "all" && entry.rulesetSlug !== rulesetFilter) {
        return false;
      }
      if (classFilter !== "all" && entry.classFile !== classFilter) {
        return false;
      }
      return true;
    });
  }, [summary.boards, category, rulesetFilter, classFilter]);

  const activeCategoryMeta = CATEGORIES.find((c) => c.key === category) ?? CATEGORIES[0]!;

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!reportingEntry) return;
    setSubmittingReport(true);
    setReportNotice(null);
    try {
      const res = await fetch("/api/leaderboards/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterId: reportingEntry.id,
          reason: reportReason,
          details: reportDetails.trim() || undefined,
        }),
      });
      const body = (await res.json()) as {
        error?: string;
        reported?: boolean;
        autoFlagged?: boolean;
      };
      if (!res.ok) {
        setReportNotice(body.error ?? "Could not submit report.");
        return;
      }
      setReportNotice(
        body.autoFlagged
          ? `Reported ${reportingEntry.firstName}; entry auto-flagged for moderation review.`
          : `Report submitted for ${reportingEntry.firstName}.`,
      );
      setReportingEntry(null);
      setReportDetails("");
    } finally {
      setSubmittingReport(false);
    }
  }

  return (
    <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="rounded-2xl border border-[var(--border-brass)]/45 bg-gradient-to-br from-[#171d2c] via-[var(--bg-surface)] to-[#10141e] p-6 sm:p-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-700/50 bg-sky-950/40 px-3 py-1 text-[11px] font-semibold tracking-widest text-sky-200 uppercase">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-400" />
          Battle.net Verified &amp; Anti-Tamper Screened
        </div>
        <h1 className="font-display text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
          Community Leaderboards
        </h1>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
          Competitive progression boards exclusively admit characters with verified Battle.net
          ownership, synced Armory checkpoints, explicit Leaderboard opt-in, and monotonic{" "}
          <code className="text-[var(--accent-gold)]">/played</code> sanity validation.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3 text-xs">
          <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-1.5 font-mono-tabular text-[var(--text-primary)]">
            {summary.totalEligibleCount} Verified Heroes Listed
          </span>
          {summary.excludedAnomalyCount > 0 && (
            <span className="rounded-lg border border-amber-800/50 bg-amber-950/30 px-3 py-1.5 font-mono-tabular text-amber-200">
              {summary.excludedAnomalyCount} unverified/anomalous candidate
              {summary.excludedAnomalyCount === 1 ? "" : "s"} filtered
            </span>
          )}
          <Link
            href="/settings"
            className="rounded-lg border border-[var(--border-brass)]/60 bg-[var(--bg-elevated)] px-3 py-1.5 font-semibold text-[var(--accent-gold)] hover:bg-[var(--border-brass)]/20"
          >
            Opt In via Settings →
          </Link>
        </div>
      </header>

      {/* Controls */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Leaderboard categories">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                role="tab"
                aria-selected={category === cat.key}
                onClick={() => setCategory(cat.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                  category === cat.key
                    ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Filter by ruleset"
              value={rulesetFilter}
              onChange={(e) => setRulesetFilter(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--border-brass)] focus:outline-none"
            >
              <option value="all">All Rulesets</option>
              <option value="normal">Normal</option>
              <option value="pvp">PvP</option>
              <option value="rp">RP</option>
              <option value="rp-pvp">RP-PvP</option>
              <option value="hardcore">Hardcore</option>
            </select>

            <select
              aria-label="Filter by class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--border-brass)] focus:outline-none"
            >
              <option value="all">All Classes</option>
              {["WARRIOR", "PALADIN", "HUNTER", "ROGUE", "PRIEST", "SHAMAN", "MAGE", "WARLOCK", "DRUID"].map(
                (cls) => (
                  <option key={cls} value={cls}>
                    {formatClassName(cls)}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        <p className="text-xs text-[var(--text-secondary)]">{activeCategoryMeta.description}</p>

        {reportNotice && (
          <div className="rounded-lg border border-amber-700/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            {reportNotice}
          </div>
        )}

        {filteredEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-10 text-center text-xs text-[var(--text-secondary)]">
            No Battle.net-verified heroes match this category and filter yet. Enable{" "}
            <strong className="text-[var(--text-primary)]">Leaderboard</strong> opt-in in{" "}
            <Link href="/settings" className="text-[var(--accent-gold)] underline">
              Settings
            </Link>{" "}
            after syncing Armory!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[11px] tracking-wider text-[var(--text-secondary)] uppercase">
                <tr>
                  <th className="py-2.5 pr-4">Rank</th>
                  <th className="py-2.5 pr-4">Hero</th>
                  <th className="py-2.5 pr-4">Ruleset</th>
                  <th className="py-2.5 pr-4">Guild</th>
                  <th className="py-2.5 pr-4">Level</th>
                  <th className="py-2.5 pr-4">/played</th>
                  <th className="py-2.5 pr-4">Pace</th>
                  {isAuthenticated && <th className="py-2.5 text-right">Audit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/70">
                {filteredEntries.map((entry, idx) => {
                  const badge = getRulesetBadge(entry.rulesetSlug);
                  const classColor = getClassColor(entry.classFile);
                  const isFallen = entry.isHardcore && entry.hcStatus === "fallen";
                  return (
                    <tr key={entry.id} className="hover:bg-[var(--bg-elevated)]/40">
                      <td className="py-3 pr-4 font-mono-tabular font-bold text-[var(--accent-gold)]">
                        #{idx + 1}
                      </td>
                      <td className="py-3 pr-4">
                        <Link href={entry.sharePath} className="font-semibold hover:underline">
                          <span className="text-[var(--text-primary)]">
                            {entry.firstName} {entry.surname}
                          </span>
                        </Link>
                        <div className="text-[11px]" style={{ color: classColor }}>
                          {formatClassName(entry.classFile)} • {entry.region.toUpperCase()} {entry.faction}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium"
                          style={{ backgroundColor: badge.bg, color: badge.text }}
                        >
                          {isFallen && <Skull className="h-3 w-3" />}
                          {isFallen ? "Fallen HC" : badge.label}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-[var(--text-secondary)]">
                        {entry.guildName && entry.guildHref ? (
                          <Link
                            href={entry.guildHref}
                            className="text-amber-200 hover:underline"
                          >
                            &lt;{entry.guildName}&gt;
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono-tabular font-semibold text-[var(--text-primary)]">
                        Lv {entry.currentLevel}
                      </td>
                      <td className="py-3 pr-4 font-mono-tabular text-sky-300">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatPlayed(entry.totalPlayedSeconds)}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono-tabular text-[var(--text-secondary)]">
                        {entry.hoursPerLevel.toFixed(2)}h / lvl
                      </td>
                      {isAuthenticated && (
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setReportingEntry(entry);
                              setReportNotice(null);
                            }}
                            title="Report pace or Armory anomaly"
                            className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-2 py-1 text-[10px] text-[var(--text-secondary)] hover:border-red-700/60 hover:text-red-300"
                          >
                            <Flag className="h-3 w-3" />
                            Report
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {reportingEntry && (
        <section className="rounded-xl border border-red-800/60 bg-[var(--bg-surface)] p-5 text-xs">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Report Leaderboard Anomaly: {reportingEntry.firstName} {reportingEntry.surname}
          </h2>
          <form onSubmit={submitReport} className="mt-3 flex flex-wrap items-center gap-3">
            <select
              value={reportReason}
              onChange={(e) =>
                setReportReason(
                  e.target.value as
                    | "impossible_pace"
                    | "tampered_played"
                    | "armory_mismatch"
                    | "other",
                )
              }
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            >
              <option value="impossible_pace">Impossible leveling pace</option>
              <option value="tampered_played">Edited SavedVariables /played</option>
              <option value="armory_mismatch">Mismatch vs Battle.net Armory</option>
              <option value="other">Other data anomaly</option>
            </select>
            <input
              type="text"
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              maxLength={500}
              placeholder="Optional evidence or context..."
              className="min-w-64 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={submittingReport}
              className="rounded-lg border border-red-700/70 bg-red-950/60 px-3.5 py-1.5 font-semibold text-red-200 hover:bg-red-900/60 disabled:opacity-50"
            >
              {submittingReport ? "Submitting..." : "Submit Report"}
            </button>
            <button
              type="button"
              onClick={() => setReportingEntry(null)}
              className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-[var(--text-secondary)]"
            >
              Cancel
            </button>
          </form>
        </section>
      )}

      {/* Active Public Guilds Discovery */}
      {activeGuilds.length > 0 && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4 flex items-center gap-2">
            <Users className="h-4 w-4 text-[var(--accent-gold)]" />
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Active Opted-In Guild Chronicles
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeGuilds.map((g) => (
              <Link
                key={g.href}
                href={g.href}
                className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 p-3.5 text-xs transition hover:border-[var(--border-brass)]"
              >
                <div>
                  <div className="font-display text-sm font-semibold text-[var(--accent-gold)]">
                    &lt;{g.guildName}&gt;
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)] uppercase">
                    {g.region} • {g.faction}
                  </div>
                </div>
                <div className="text-right font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                  <div className="text-[var(--text-primary)]">{g.memberCount} members</div>
                  <div>Max Lv {g.maxLevel}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
