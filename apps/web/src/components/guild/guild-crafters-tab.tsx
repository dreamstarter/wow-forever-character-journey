"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Hammer, Lock, Search, Sparkles } from "lucide-react";
import { getClassColor, getItemQualityMeta } from "@/lib/format/wow";
import type { GuildCraftersPayload } from "@/lib/guild/types";

interface GuildCraftersTabProps {
  crafters?: GuildCraftersPayload;
  isOfficer: boolean;
  onUpgrade?: () => void;
}

export function GuildCraftersTab({
  crafters,
  isOfficer,
  onUpgrade,
}: GuildCraftersTabProps) {
  const [query, setQuery] = useState("");
  const [profession, setProfession] = useState("all");

  const filtered = useMemo(() => {
    if (!crafters?.unlocked) return [];
    const q = query.trim().toLowerCase();
    return crafters.recipes.filter((r) => {
      if (profession !== "all" && r.professionName !== profession) return false;
      if (q) {
        return (
          r.recipeName.toLowerCase().includes(q) ||
          r.professionName.toLowerCase().includes(q) ||
          r.crafters.some((c) => c.name.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [crafters, query, profession]);

  if (!crafters || (!crafters.unlocked && crafters.totalRecipes === 0)) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-xs text-[var(--text-secondary)]">
        No profession recipes synced yet. Guildmates just need to open their profession window in-game and sync!
      </div>
    );
  }

  if (!crafters.unlocked) {
    return (
      <div className="rounded-2xl border border-[var(--border-brass)]/55 bg-gradient-to-br from-[#1b160d] via-[var(--bg-surface)] to-[#10141e] p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-brass)]/60 bg-[var(--bg-canvas)]">
          <Lock className="h-5 w-5 text-[var(--accent-gold)]" />
        </div>
        <h3 className="mt-4 font-display text-xl font-semibold text-[var(--text-primary)]">
          {crafters.totalRecipes} Shared Guild Recipes Indexed
        </h3>
        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[var(--text-secondary)]">
          Upgrade to the Guild Museum Plan to unlock the searchable Guild Crafter Directory across{" "}
          {crafters.professions.join(", ") || "all professions"} so members instantly know who can
          craft Crusader, Flasks, and raid BiS gear.
        </p>
        <div className="mt-5 flex justify-center">
          {isOfficer && onUpgrade ? (
            <button
              type="button"
              onClick={onUpgrade}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-gold)] px-5 py-2.5 text-xs font-bold text-[#0b0e14] transition hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Upgrade to Guild Museum
            </button>
          ) : (
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-5 py-2.5 text-xs font-semibold text-[var(--accent-gold)]"
            >
              View Guild Museum Plan
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Hammer className="h-4 w-4 text-[var(--accent-gold)]" />
          <h3 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
            Guild Crafter Directory ({filtered.length} of {crafters.totalRecipes})
          </h3>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Crusader, Flask, crafter..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--border-brass)] focus:outline-none"
          />
        </div>
      </div>

      {crafters.professions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {["all", ...crafters.professions].map((prof) => (
            <button
              key={prof}
              type="button"
              onClick={() => setProfession(prof)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                profession === prof
                  ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {prof === "all" ? "All Professions" : prof}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
          No matching recipes found.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.slice(0, 120).map((recipe) => {
            const qualityMeta = getItemQualityMeta(recipe.quality ?? 1);
            return (
              <div
                key={`${recipe.professionName}:${recipe.recipeId}`}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className="truncate font-semibold"
                      style={{ color: qualityMeta.color }}
                    >
                      {recipe.recipeName}
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)]">
                      {recipe.professionName}
                      {recipe.category ? ` • ${recipe.category}` : ""}
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {recipe.crafters.map((crafter) => (
                    <Link
                      key={crafter.characterId}
                      href={crafter.sharePath}
                      style={{ color: getClassColor(crafter.classFile) }}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium transition hover:border-[var(--border-brass)]"
                    >
                      {crafter.name}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
