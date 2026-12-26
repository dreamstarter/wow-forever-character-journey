"use client";

import { ArrowRight, Home, Sparkles, Swords } from "lucide-react";
import type {
  HearthChapterEntry,
  SkillMilestoneEntry,
} from "@hearth-and-trail/shared/canonical";
import { formatShortDate } from "@/lib/format/wow";

interface HearthChaptersRibbonProps {
  hearthChapters: HearthChapterEntry[];
  skillMilestones: SkillMilestoneEntry[];
}

export function HearthChaptersRibbon({
  hearthChapters,
  skillMilestones,
}: HearthChaptersRibbonProps) {
  if (hearthChapters.length === 0 && skillMilestones.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
      {hearthChapters.length > 0 && (
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wide text-[var(--accent-gold)] uppercase">
              <Home className="h-4 w-4" />
              Homes of Your Journey
            </h2>
            <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
              {hearthChapters.length} hearth bind{hearthChapters.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1.5">
            {hearthChapters.map((chapter, idx) => (
              <div
                key={`${chapter.bindLocation}-${chapter.occurredAt}-${idx}`}
                className="flex shrink-0 items-center gap-2"
              >
                <div className="rounded-xl border border-[var(--border-brass)]/45 bg-[var(--bg-canvas)] px-3 py-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <span className="font-mono-tabular text-[10px] text-[var(--accent-gold)]">
                      Lv {chapter.level}
                    </span>
                    <span>{chapter.bindLocation}</span>
                  </div>
                  <div
                    suppressHydrationWarning
                    className="mt-0.5 font-mono-tabular text-[10px] text-[var(--text-secondary)]"
                  >
                    {formatShortDate(chapter.occurredAt)}
                  </div>
                </div>
                {idx < hearthChapters.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--border-brass)]" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {skillMilestones.length > 0 && (
        <div
          className={
            hearthChapters.length > 0 ? "border-t border-[var(--border-subtle)] pt-3.5" : ""
          }
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--text-primary)] uppercase">
              <Sparkles className="h-3.5 w-3.5 text-sky-400" />
              Iconic Spells &amp; Weapon Milestones
            </h3>
            <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
              {skillMilestones.length} unlocked
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {skillMilestones.map((m, idx) => {
              const isRiding = m.kind === "riding";
              const isWeapon = m.kind === "weapon_skill";
              return (
                <span
                  key={`${m.kind}-${m.label}-${idx}`}
                  title={`${m.zoneName ?? "Azeroth"} • ${formatShortDate(m.occurredAt)}`}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    isRiding
                      ? "border-amber-500/45 bg-amber-950/35 text-amber-200"
                      : isWeapon
                        ? "border-orange-500/40 bg-orange-950/30 text-orange-200"
                        : "border-sky-500/40 bg-sky-950/30 text-sky-200"
                  }`}
                >
                  {isWeapon ? (
                    <Swords className="h-3 w-3 text-orange-300" />
                  ) : (
                    <Sparkles className="h-3 w-3 opacity-80" />
                  )}
                  <span className="font-mono-tabular text-[10px] opacity-80">Lv {m.level}</span>
                  <span>{m.label}</span>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
