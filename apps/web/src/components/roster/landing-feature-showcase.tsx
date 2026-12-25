"use client";

import {
  BarChart3,
  Download,
  ExternalLink,
  Map as MapIcon,
  Shield,
  Skull,
} from "lucide-react";
import { SectionDivider } from "@/components/ui/ornaments";
import { CURSEFORGE_ADDON_URL, WATCHER_RELEASE_DOWNLOAD_URL } from "@/lib/downloads";

export function LandingFeatureShowcase() {
  return (
    <>
      <SectionDivider className="my-10" />

      <section className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)] sm:text-2xl">
              From First Ding to Eternal Archive
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
              Three effortless steps to preserve every hero&apos;s journey on WoW: Forever.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={CURSEFORGE_ADDON_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#f16436]/55 bg-[#f16436]/15 px-3.5 py-2 text-xs font-semibold text-[#ffbfa8] transition hover:border-[#f16436]/80 hover:bg-[#f16436]/25"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Install via CurseForge</span>
            </a>
            <a
              href={WATCHER_RELEASE_DOWNLOAD_URL}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)]/70 bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Windows Sync Watcher + Addon (.zip)</span>
            </a>
          </div>
        </div>

        <div className="relative grid gap-5 md:grid-cols-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-7 right-24 left-24 hidden border-t border-dashed border-[var(--border-brass)]/40 md:block"
          />

          {[
            {
              numeral: "I",
              title: "Install HearthAndTrail",
              body: "Grab the lightweight zero-UI Lua addon via CurseForge (#1877080) or our standalone Windows Sync Watcher.",
            },
            {
              numeral: "II",
              title: "Play WoW: Forever",
              body: "Level-ups, zone borders, quests, loot drops, treasury shifts, 19-slot gear, and Hardcore deaths log automatically.",
            },
            {
              numeral: "III",
              title: "Share Your Chronicle",
              body: "Unlock interactive Azeroth trail maps, Time Machine gear scrubs, Armory sheets, and public guild links.",
            },
          ].map((step) => (
            <div
              key={step.numeral}
              className="hat-card-sheen relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 p-5"
            >
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-brass)] bg-[#0c1018] font-display text-sm font-bold text-[var(--accent-gold)] shadow-[0_0_16px_rgba(229,184,92,0.18)]">
                {step.numeral}
              </div>
              <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                {step.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {step.body}
              </p>
            </div>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="hat-card-sheen relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[var(--accent-gold)] via-[var(--accent-gold)]/40 to-transparent"
            />
            <MapIcon className="h-5 w-5 text-[var(--accent-gold)]" />
            <h3 className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
              Cartographic Azeroth Atlas
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Zoom across Eastern Kingdoms, Kalimdor, and calibrated zones with level-bracket
              trails, dungeon portals, and screenshot pins.
            </p>
          </div>

          <div className="hat-card-sheen relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-sky-400 via-sky-400/40 to-transparent"
            />
            <Shield className="h-5 w-5 text-sky-400" />
            <h3 className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
              19-Slot Time Machine &amp; Sheet
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Scrub every gear upgrade from Level 1 alongside Battle.net Forever Armory talents,
              professions, reputations, and Wowhead links.
            </p>
          </div>

          <div className="hat-card-sheen relative overflow-hidden rounded-xl border border-red-900/60 bg-gradient-to-b from-[#1a1116]/90 to-[var(--bg-surface)]/90 p-5">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-red-500 via-red-400/40 to-transparent"
            />
            <Skull className="h-5 w-5 text-red-400" />
            <h3 className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
              Hardcore Hall of the Fallen
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Honors fallen Hardcore heroes with automatic death screenshots, killer
              attribution, final gear, and customizable memorial epitaphs.
            </p>
          </div>

          <div className="hat-card-sheen relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-5">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400 via-emerald-400/40 to-transparent"
            />
            <BarChart3 className="h-5 w-5 text-emerald-400" />
            <h3 className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
              Zero-Click Sync &amp; Analytics
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Sync automatically in the background via the Windows watcher or browser folder
              picker—plus alt velocity charts and local combat log parsing.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
