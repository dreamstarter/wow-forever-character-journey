"use client";

import { useMemo, useState } from "react";
import {
  Award,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Flag,
  Hammer,
  Info,
  Shield,
  Sparkles,
} from "lucide-react";
import {
  extractCharacterSheetSummary,
  findLatestArmorySnapshot,
} from "@/lib/chronicle/character-sheet";
import type {
  ChronicleCharacterDto,
  ChronicleSnapshotDto,
  StaticItemDto,
} from "@/lib/chronicle/types";
import { getWowheadAchievementUrl } from "@/lib/format/wow";

interface CharacterSheetPanelProps {
  character: ChronicleCharacterDto;
  snapshots: ChronicleSnapshotDto[];
  activeTimestampMs: number | null;
  equipmentSnapshot: ChronicleSnapshotDto | null;
  staticItems: Record<number, StaticItemDto>;
}

function getStandingStyles(standingName: string): {
  badgeClass: string;
  barColor: string;
} {
  const lower = standingName.trim().toLowerCase();
  if (lower.includes("exalted")) {
    return {
      badgeClass: "border-cyan-600/60 bg-cyan-950/50 text-cyan-200",
      barColor: "#22d3ee",
    };
  }
  if (lower.includes("revered")) {
    return {
      badgeClass: "border-teal-600/60 bg-teal-950/50 text-teal-200",
      barColor: "#14b8a6",
    };
  }
  if (lower.includes("honored")) {
    return {
      badgeClass: "border-emerald-600/60 bg-emerald-950/50 text-emerald-200",
      barColor: "#10b981",
    };
  }
  if (lower.includes("friendly")) {
    return {
      badgeClass: "border-lime-600/60 bg-lime-950/50 text-lime-200",
      barColor: "#84cc16",
    };
  }
  if (lower.includes("neutral")) {
    return {
      badgeClass: "border-amber-600/60 bg-amber-950/40 text-amber-200",
      barColor: "#f59e0b",
    };
  }
  if (lower.includes("unfriendly") || lower.includes("hostile") || lower.includes("hated")) {
    return {
      badgeClass: "border-red-700/60 bg-red-950/50 text-red-200",
      barColor: "#ef4444",
    };
  }
  return {
    badgeClass: "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]",
    barColor: "var(--accent-gold)",
  };
}

export function CharacterSheetPanel({
  character,
  snapshots,
  activeTimestampMs,
  equipmentSnapshot,
  staticItems,
}: CharacterSheetPanelProps) {
  const [showAllReps, setShowAllReps] = useState(false);

  const armorySnapshot = useMemo(
    () => findLatestArmorySnapshot(snapshots, activeTimestampMs),
    [snapshots, activeTimestampMs],
  );

  const summary = useMemo(
    () =>
      extractCharacterSheetSummary({
        armorySnapshot,
        equipmentSnapshot,
        staticItems,
      }),
    [armorySnapshot, equipmentSnapshot, staticItems],
  );

  const displayedItemLevel =
    summary.itemLevel.equipped ??
    summary.itemLevel.average ??
    summary.itemLevel.estimatedEquipped;

  const isEstimatedIlvl =
    summary.itemLevel.equipped === null &&
    summary.itemLevel.average === null &&
    summary.itemLevel.estimatedEquipped !== null;

  const visibleReputations = showAllReps
    ? summary.reputations
    : summary.reputations.slice(0, 8);

  const maxTreePoints = Math.max(
    1,
    ...summary.talents.trees.map((t) => t.spentPoints),
  );

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            Character Sheet &amp; Armory Profile
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {summary.armoryCapturedAt
              ? `Synced from Battle.net Forever Armory • ${new Date(
                  summary.armoryCapturedAt,
                ).toLocaleString()}`
              : character.currentLevel < 10
                ? "Battle.net Forever Armory data unlocks at Level 10 after a full logout."
                : "Refresh Battle.net Armory above to populate specializations, professions, reputations, and achievements."}
          </p>
        </div>

        {/* Compact KPI Summary Pills */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(summary.talents.primarySpecName || summary.talents.splitLabel) && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-brass)]/50 bg-[var(--bg-canvas)] px-3 py-1.5 font-mono-tabular text-[var(--accent-gold)]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>
                {summary.talents.primarySpecName ?? "Talents"}
                {summary.talents.splitLabel ? ` (${summary.talents.splitLabel})` : ""}
              </span>
            </span>
          )}

          {displayedItemLevel !== null && (
            <span
              title={
                isEstimatedIlvl
                  ? `Estimated average across ${summary.itemLevel.resolvedSlots} of ${summary.itemLevel.totalGearSlots} equipped gear slots`
                  : "Official Battle.net Armory item level"
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono-tabular text-[var(--text-primary)]"
            >
              <Shield className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span>
                {isEstimatedIlvl ? "Est. Avg iLvl" : "Avg iLvl"}{" "}
                <strong>{displayedItemLevel}</strong>
              </span>
            </span>
          )}

          {(summary.achievements.totalQuantity !== null ||
            (summary.achievements.totalPoints ?? 0) > 0) && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono-tabular text-[var(--text-primary)]">
              <Award className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                {summary.achievements.totalQuantity !== null
                  ? `${summary.achievements.totalQuantity} Achievements`
                  : "Achievements"}
                {summary.achievements.totalPoints && summary.achievements.totalPoints > 0
                  ? ` • ${summary.achievements.totalPoints} pts`
                  : ""}
              </span>
            </span>
          )}
        </div>
      </div>

      {!summary.hasArmoryData ? (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-5 text-xs text-[var(--text-secondary)]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
          <div>
            <p className="font-medium text-[var(--text-primary)]">
              {character.currentLevel < 10
                ? `Level ${character.currentLevel} — Local Gear & Talents Active`
                : "No Battle.net Armory Snapshot Cached Yet"}
            </p>
            <p className="mt-1 leading-relaxed">
              {character.currentLevel < 10
                ? "Blizzard's Forever Armory unlocks once your character reaches Level 10 and logs out cleanly. Until then, equipped items, gold, coordinates, and local talent scans still appear above."
                : "Click Refresh Armory on your Chronicle header after logging out completely (and ensuring Community Sites and Apps is enabled on Battle.net) to view Professions, Talent Trees, Reputations, and Achievements."}
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {/* Card 1: Talent Specializations */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]/80 pb-2.5">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
                <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" />
                <span>Specialization &amp; Talents</span>
              </h3>
              {summary.talents.totalPoints > 0 && (
                <span className="font-mono-tabular text-[11px] text-[var(--accent-gold)]">
                  {summary.talents.totalPoints} pts allocated
                </span>
              )}
            </div>

            {summary.talents.trees.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                {summary.talents.primarySpecName
                  ? `Active specialization: ${summary.talents.primarySpecName}`
                  : "No specialization points recorded on Battle.net Armory yet."}
              </p>
            ) : (
              <div className="mt-3.5 space-y-3">
                {summary.talents.trees.map((tree) => {
                  const pct =
                    tree.spentPoints > 0
                      ? Math.max(8, Math.round((tree.spentPoints / maxTreePoints) * 100))
                      : 0;
                  const isPrimary =
                    summary.talents.primarySpecName === tree.name && tree.spentPoints > 0;

                  return (
                    <div key={tree.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span
                          className={
                            isPrimary
                              ? "font-semibold text-[var(--accent-gold)]"
                              : "font-medium text-[var(--text-primary)]"
                          }
                        >
                          {tree.name}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                          {tree.spentPoints} pts
                        </span>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: isPrimary
                              ? "var(--accent-gold)"
                              : "rgba(148, 163, 184, 0.55)",
                          }}
                        />
                      </div>

                      {tree.talents.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {tree.talents.map((talent) => (
                            <span
                              key={`${tree.name}-${talent.name}`}
                              title={talent.description ?? talent.name}
                              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)] hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
                            >
                              {talent.name}{" "}
                              <span className="font-mono-tabular text-[var(--accent-gold)]">
                                ({talent.rank})
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Card 2: Professions */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]/80 pb-2.5">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
                <Hammer className="h-4 w-4 text-amber-400" />
                <span>Professions</span>
              </h3>
              <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                {summary.professions.primaries.length} Primary •{" "}
                {summary.professions.secondaries.length} Secondary
              </span>
            </div>

            {summary.professions.primaries.length === 0 &&
            summary.professions.secondaries.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                No trained professions recorded on Battle.net Armory yet.
              </p>
            ) : (
              <div className="mt-3.5 space-y-4">
                {summary.professions.primaries.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-[10px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                      Primary Tradeskills
                    </div>
                    {summary.professions.primaries.map((prof) => {
                      const pct =
                        prof.maxSkillPoints > 0
                          ? Math.min(
                              100,
                              Math.round((prof.skillPoints / prof.maxSkillPoints) * 100),
                            )
                          : 0;
                      return (
                        <div key={`primary-${prof.name}`} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-[var(--text-primary)]">
                              {prof.name}
                              {prof.tierName ? (
                                <span className="ml-1.5 text-[11px] font-normal text-[var(--text-secondary)]">
                                  ({prof.tierName})
                                </span>
                              ) : null}
                            </span>
                            <span className="font-mono-tabular text-[11px] text-[var(--accent-gold)]">
                              {prof.skillPoints} / {prof.maxSkillPoints}
                              {prof.recipeCount > 0 ? (
                                <span className="ml-2 text-[var(--text-secondary)]">
                                  • {prof.recipeCount} recipes
                                </span>
                              ) : null}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                            <div
                              className="h-full rounded-full bg-amber-400/85"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {summary.professions.secondaries.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[10px] font-semibold tracking-wider text-[var(--text-secondary)] uppercase">
                      Secondary Skills
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {summary.professions.secondaries.map((prof) => {
                        const pct =
                          prof.maxSkillPoints > 0
                            ? Math.min(
                                100,
                                Math.round((prof.skillPoints / prof.maxSkillPoints) * 100),
                              )
                            : 0;
                        return (
                          <div
                            key={`secondary-${prof.name}`}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-2.5 py-2 text-xs"
                          >
                            <div className="truncate font-medium text-[var(--text-primary)]">
                              {prof.name}
                            </div>
                            <div className="mt-0.5 font-mono-tabular text-[11px] text-amber-200">
                              {prof.skillPoints} / {prof.maxSkillPoints}
                            </div>
                            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                              <div
                                className="h-full rounded-full bg-sky-400/80"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Card 3: Reputations */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]/80 pb-2.5">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
                <Flag className="h-4 w-4 text-emerald-400" />
                <span>Faction Reputations</span>
              </h3>
              <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                {summary.reputations.length} factions
              </span>
            </div>

            {summary.reputations.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                No faction standings synced from Battle.net Armory yet.
              </p>
            ) : (
              <div className="mt-3.5 space-y-2.5">
                {visibleReputations.map((rep) => {
                  const style = getStandingStyles(rep.standingName);
                  return (
                    <div key={`${rep.id ?? rep.name}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {rep.name}
                        </span>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                            {rep.max > 0 ? `${rep.value.toLocaleString()} / ${rep.max.toLocaleString()}` : "Maxed"}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${style.badgeClass}`}
                          >
                            {rep.standingName}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${rep.percent}%`,
                            backgroundColor: style.barColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}

                {summary.reputations.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllReps((prev) => !prev)}
                    className="mt-1 inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-gold)] transition hover:border-[var(--border-brass)]"
                  >
                    {showAllReps ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" />
                        Show top 8
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" />
                        Show all {summary.reputations.length} factions
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Card 4: Recent Achievements */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)]/80 pb-2.5">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
                <Award className="h-4 w-4 text-amber-400" />
                <span>Recent Forever Achievements</span>
              </h3>
              {summary.achievements.totalQuantity !== null && (
                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                  {summary.achievements.totalQuantity} earned
                </span>
              )}
            </div>

            {summary.achievements.recentEvents.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                No recent achievement milestones returned by Battle.net Armory yet.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--border-subtle)]/60">
                {summary.achievements.recentEvents.map((ach) => {
                  const dateText = new Date(ach.timestampMs).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  });
                  return (
                    <li
                      key={`${ach.id ?? ach.name}-${ach.timestampMs}`}
                      className="flex items-center justify-between gap-3 py-2 text-xs first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        {ach.id ? (
                          <a
                            href={getWowheadAchievementUrl(ach.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-full items-center gap-1.5 font-medium text-[var(--text-primary)] transition hover:text-[var(--accent-gold)]"
                          >
                            <span className="truncate">{ach.name}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                          </a>
                        ) : (
                          <span className="block truncate font-medium text-[var(--text-primary)]">
                            {ach.name}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                        {dateText}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
