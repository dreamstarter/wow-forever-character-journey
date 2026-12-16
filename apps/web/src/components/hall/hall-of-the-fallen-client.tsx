"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Clock, ExternalLink, MapPin, Shield, Skull, Swords, X } from "lucide-react";
import type { HardcoreSurvivalBenchmark } from "@/lib/chronicle/benchmarks";
import {
  formatClassName,
  formatPlayed,
  formatRaceName,
  getClassColor,
} from "@/lib/format/wow";

export interface FallenEntryDto {
  id: string;
  shareId: string;
  region: string;
  firstName: string;
  surname: string;
  slug: string;
  classFile: string;
  raceFile: string;
  faction: string;
  fallenAt: string | null;
  fallenLevel: number | null;
  fallenZone: string | null;
  fallenKiller: string | null;
  fallenEpitaph: string | null;
  currentLevel: number;
  totalPlayedSeconds: number;
  isPublic: boolean;
  bnetVerifiedOwner: boolean;
  avatarUrl: string | null;
  chroniclePath: string;
  deathScreenshotUrl: string | null;
  deathCaption: string | null;
}

interface HallOfTheFallenClientProps {
  isAuthenticated: boolean;
  initialEntries: FallenEntryDto[];
  cohortOverview?: HardcoreSurvivalBenchmark | null;
}

export function HallOfTheFallenClient({
  isAuthenticated,
  initialEntries,
  cohortOverview = null,
}: HallOfTheFallenClientProps) {
  const [scope, setScope] = useState<"all" | "public" | "mine">(
    isAuthenticated ? "all" : "public",
  );
  const [sort, setSort] = useState<"date" | "level" | "played">("date");
  const [entries, setEntries] = useState<FallenEntryDto[]>(initialEntries);
  const [loading, setLoading] = useState(false);
  const [activeLightbox, setActiveLightbox] = useState<FallenEntryDto | null>(null);

  async function refreshList(nextScope: "all" | "public" | "mine", nextSort: "date" | "level" | "played") {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/hall-of-the-fallen?scope=${encodeURIComponent(nextScope)}&sort=${encodeURIComponent(nextSort)}`,
      );
      if (res.ok) {
        const data = (await res.json()) as { entries: FallenEntryDto[] };
        setEntries(data.entries ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!activeLightbox) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setActiveLightbox(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeLightbox]);

  return (
    <main className="mx-auto min-h-[calc(100vh-3.5rem)] max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="mb-8 rounded-2xl border border-red-900/60 bg-gradient-to-br from-[#1b1015] via-[#13151d] to-[var(--bg-surface)] p-6 sm:p-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-red-700/60 bg-red-950/60 px-3 py-1 text-[11px] font-semibold tracking-widest text-red-200 uppercase">
          <Skull className="h-3.5 w-3.5 text-red-400" />
          Hardcore Memorial Gallery
        </div>
        <h1 className="font-display text-3xl font-bold tracking-wide text-[var(--text-primary)] sm:text-4xl">
          Hall of the Fallen
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Honoring Azeroth&apos;s fallen Hardcore heroes. Every memorial preserves the final
          zone, killer attribution, survival <code className="text-red-200">/played</code>, and
          captured death-moment screenshot.
        </p>

        {cohortOverview && (
          <div className="mt-5 rounded-xl border border-red-900/45 bg-[var(--bg-canvas)]/65 px-4 py-3 text-xs">
            {cohortOverview.sufficient ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-red-200">
                    <Shield className="h-3.5 w-3.5 text-red-400" />
                    Public Hardcore Survival (n={cohortOverview.sampleSize})
                  </span>
                  <span className="font-mono-tabular text-[var(--text-secondary)]">
                    {cohortOverview.aliveCount} alive · {cohortOverview.fallenCount} fallen
                    {cohortOverview.medianFallenLevel !== null
                      ? ` · Median fall Lv ${cohortOverview.medianFallenLevel}`
                      : ""}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {cohortOverview.milestones.map((m) => (
                    <span
                      key={m.level}
                      className="rounded border border-red-900/45 bg-[var(--bg-surface)] px-2 py-0.5 font-mono-tabular text-[11px] text-[var(--text-primary)]"
                    >
                      L{m.level}: <strong className="text-red-200">{m.reachedPct}%</strong>
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <span className="text-[var(--text-secondary)]">
                Public Hardcore cohort survival benchmarks unlock once at least{" "}
                {cohortOverview.minSampleSize} public Hardcore characters are opted in (currently{" "}
                {cohortOverview.sampleSize}).
              </span>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 border-t border-red-900/40 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {isAuthenticated && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setScope("all");
                    refreshList("all", sort);
                  }}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                    scope === "all"
                      ? "border-red-500 bg-red-900/50 text-red-100"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  All Visible
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope("mine");
                    refreshList("mine", sort);
                  }}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                    scope === "mine"
                      ? "border-red-500 bg-red-900/50 text-red-100"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  My Fallen
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setScope("public");
                refreshList("public", sort);
              }}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                scope === "public"
                  ? "border-red-500 bg-red-900/50 text-red-100"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Community Memorials
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="fallen-sort" className="text-[var(--text-secondary)]">
              Sort by:
            </label>
            <select
              id="fallen-sort"
              value={sort}
              onChange={(e) => {
                const nextSort = e.target.value as "date" | "level" | "played";
                setSort(nextSort);
                refreshList(scope, nextSort);
              }}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-red-500 focus:outline-none"
            >
              <option value="date">Most Recent Fall</option>
              <option value="level">Highest Fallen Level</option>
              <option value="played">Longest Survival (/played)</option>
            </select>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-72 animate-pulse rounded-xl border border-red-900/40 bg-[var(--bg-surface)]"
            />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-red-900/50 bg-[var(--bg-surface)]/50 p-12 text-center">
          <Skull className="mx-auto h-10 w-10 text-red-500/50" />
          <h2 className="mt-3 font-display text-lg font-semibold text-[var(--text-primary)]">
            No Fallen Hardcore Heroes Recorded
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
            {scope === "mine"
              ? "None of your synced Hardcore characters have fallen—may your torches burn steady."
              : "No public Hardcore memorials are visible under this filter yet."}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/sync"
              className="rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--accent-gold)]"
            >
              Sync SavedVariables
            </Link>
            <Link
              href="/"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 text-xs text-[var(--text-primary)]"
            >
              Back to Roster
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => {
            const classColor = getClassColor(entry.classFile);
            const fallenLvl = entry.fallenLevel ?? entry.currentLevel;
            const fallenDate = entry.fallenAt
              ? new Date(entry.fallenAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : "Unknown date";

            return (
              <article
                key={entry.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-red-900/60 bg-gradient-to-b from-[#1a1116] to-[var(--bg-surface)] transition hover:border-red-500/70"
              >
                <div>
                  {entry.deathScreenshotUrl ? (
                    <button
                      type="button"
                      onClick={() => setActiveLightbox(entry)}
                      className="group relative block h-44 w-full overflow-hidden border-b border-red-900/50 bg-black text-left"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={entry.deathScreenshotUrl}
                        alt={`Final moments of ${entry.firstName} ${entry.surname}`}
                        className="h-full w-full object-cover opacity-85 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
                      />
                      <span className="absolute right-2.5 bottom-2.5 rounded bg-black/75 px-2 py-0.5 text-[10px] font-medium text-red-200 backdrop-blur">
                        Click to expand
                      </span>
                    </button>
                  ) : (
                    <div className="flex h-28 items-center justify-center border-b border-red-900/40 bg-gradient-to-r from-red-950/30 via-[#150d12] to-red-950/30">
                      <Skull className="h-9 w-9 text-red-500/50" />
                    </div>
                  )}

                  <div className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                          {entry.firstName} {entry.surname}
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)]">
                          <span className="font-mono-tabular font-semibold text-red-200">
                            Level {fallenLvl}
                          </span>{" "}
                          {formatRaceName(entry.raceFile)}{" "}
                          <span style={{ color: classColor }} className="font-medium">
                            {formatClassName(entry.classFile)}
                          </span>
                        </p>
                      </div>
                      <span className="rounded-full border border-red-700/70 bg-red-950/80 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-red-200 uppercase">
                        Fallen
                      </span>
                    </div>

                    <dl className="mt-4 space-y-2 rounded-lg border border-red-900/40 bg-[var(--bg-canvas)]/70 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <Swords className="h-3.5 w-3.5 text-red-400" />
                          Cause
                        </dt>
                        <dd className="text-right font-medium text-red-200">
                          Slain by {entry.fallenKiller || "Unknown"}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <MapPin className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                          Location
                        </dt>
                        <dd className="text-right text-[var(--text-primary)]">
                          {entry.fallenZone || "Unknown"}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <Clock className="h-3.5 w-3.5 text-sky-400" />
                          Survived
                        </dt>
                        <dd className="font-mono-tabular text-[var(--text-primary)]">
                          {formatPlayed(entry.totalPlayedSeconds)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <Calendar className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                          Fallen On
                        </dt>
                        <dd className="font-mono-tabular text-[var(--text-secondary)]">
                          {fallenDate}
                        </dd>
                      </div>
                    </dl>

                    {entry.fallenEpitaph && (
                      <blockquote className="mt-3 border-l-2 border-red-600/70 pl-3 text-xs italic leading-relaxed text-[var(--text-primary)]/90">
                        &ldquo;{entry.fallenEpitaph}&rdquo;
                      </blockquote>
                    )}
                  </div>
                </div>

                <div className="border-t border-red-900/40 px-5 py-3">
                  <Link
                    href={entry.chroniclePath}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-800/70 bg-red-950/35 px-3 py-2 text-xs font-medium text-red-100 transition hover:bg-red-900/50"
                  >
                    <span>Inspect Final Moments Chronicle</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal for Death Screenshot */}
      {activeLightbox && activeLightbox.deathScreenshotUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Final moments of ${activeLightbox.firstName} ${activeLightbox.surname}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setActiveLightbox(null)}
        >
          <div
            className="relative max-h-[92vh] w-full max-w-5xl overflow-hidden rounded-xl border border-red-800/60 bg-[var(--bg-surface)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveLightbox(null)}
              className="absolute top-3 right-3 z-10 rounded-full border border-[var(--border-subtle)] bg-black/75 p-2 text-[var(--text-primary)] hover:border-red-400"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeLightbox.deathScreenshotUrl}
              alt={`${activeLightbox.firstName} ${activeLightbox.surname}`}
              className="max-h-[76vh] w-full bg-black object-contain"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-red-900/50 px-5 py-3.5 text-xs">
              <div>
                <span className="font-display font-semibold text-[var(--text-primary)]">
                  {activeLightbox.firstName} {activeLightbox.surname}
                </span>
                <span className="ml-2 text-red-300">
                  Fallen at Lv {activeLightbox.fallenLevel ?? activeLightbox.currentLevel} in{" "}
                  {activeLightbox.fallenZone ?? "Unknown"}
                </span>
              </div>
              <span className="font-mono-tabular text-[var(--text-secondary)]">
                Slain by {activeLightbox.fallenKiller ?? "Unknown"} • Survived{" "}
                {formatPlayed(activeLightbox.totalPlayedSeconds)}
              </span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
