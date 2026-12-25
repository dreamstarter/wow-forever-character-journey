"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Hammer, Lock, ShieldCheck, Timer } from "lucide-react";
import { formatPlayed, getItemQualityMeta } from "@/lib/format/wow";
import type { ChronicleEventDto } from "@/lib/chronicle/types";

interface PersonalSplitsCardProps {
  events: ChronicleEventDto[];
  unlocked: boolean;
}

export function PersonalSplitsCard({ events, unlocked }: PersonalSplitsCardProps) {
  const { splits, masterworks } = useMemo(() => {
    const splitItems = events.filter((ev) => ev.eventType === "INSTANCE_SPLIT");
    const craftItems = events.filter((ev) => ev.eventType === "CRAFT_MASTERWORK");
    return {
      splits: splitItems.slice(-12).reverse(),
      masterworks: craftItems.slice(-12).reverse(),
    };
  }, [events]);

  if (splits.length === 0 && masterworks.length === 0) {
    return null;
  }

  if (!unlocked) {
    return (
      <section className="rounded-xl border border-[var(--border-brass)]/50 bg-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-gold)]" />
            <div>
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                {splits.length} Dungeon Split{splits.length === 1 ? "" : "s"} &amp;{" "}
                {masterworks.length} Masterwork Craft{masterworks.length === 1 ? "" : "s"} Logged
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Upgrade to Solo Pro to unlock personal clear-time split tables, deathless badges,
                and your Masterwork Crafts shelf.
              </p>
            </div>
          </div>
          <Link
            href="/pricing"
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-amber-500/60 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            Unlock with Solo Pro
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Timer className="h-4 w-4 text-sky-400" />
          <h3 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
            Personal Dungeon &amp; Raid Splits ({splits.length})
          </h3>
        </div>
        {splits.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">No split runs recorded yet.</p>
        ) : (
          <div className="space-y-2.5 text-xs">
            {splits.map((ev) => {
              const dur =
                typeof ev.payload?.durationSeconds === "number"
                  ? ev.payload.durationSeconds
                  : 0;
              const bosses =
                typeof ev.payload?.bossCount === "number" ? ev.payload.bossCount : 0;
              const deathless = ev.payload?.deathless === true;
              return (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5"
                >
                  <div>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {String(ev.payload?.instanceName ?? ev.instanceName ?? "Dungeon")}
                    </span>
                    {deathless && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                        <ShieldCheck className="h-2.5 w-2.5" />
                        Deathless
                      </span>
                    )}
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {bosses} boss{bosses === 1 ? "" : "es"}
                    </div>
                  </div>
                  <span className="font-mono-tabular font-semibold text-sky-300">
                    {formatPlayed(dur)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Hammer className="h-4 w-4 text-purple-300" />
          <h3 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
            Masterwork Crafts Shelf ({masterworks.length})
          </h3>
        </div>
        {masterworks.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            Craft Rare or Epic items in-game to display them here.
          </p>
        ) : (
          <div className="space-y-2 text-xs">
            {masterworks.map((ev) => {
              const name = String(ev.payload?.itemName ?? ev.note ?? "Crafted Item");
              const qMeta = getItemQualityMeta(
                (ev.payload?.quality as number | string | undefined) ?? 3,
              );
              return (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5"
                >
                  <span className="font-semibold" style={{ color: qMeta.color }}>
                    [{name}]
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    Lv {ev.level}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
