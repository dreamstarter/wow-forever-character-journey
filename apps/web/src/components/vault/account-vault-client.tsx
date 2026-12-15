"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  Backpack,
  Clock,
  Coins,
  CopyCheck,
  ExternalLink,
  Layers,
  Lock,
  Package,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { CornerBrackets } from "@/components/ui/ornaments";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  getClassColor,
  getRulesetBadge,
  getWowheadItemUrl,
} from "@/lib/format/wow";
import type {
  AccountVaultPayload,
  VaultItemLocation,
} from "@/lib/vault/types";
import {
  analyzeCapacityGaps,
  buildUnifiedItemEntries,
  findDuplicateItems,
  searchVaultItems,
} from "@/lib/vault/vault-analytics";
import { VaultTimelinesTab } from "./vault-timelines-tab";

interface AccountVaultClientProps {
  initialVault: AccountVaultPayload;
}

type VaultTab = "summary" | "search" | "duplicates" | "gaps" | "timelines";

function formatRelativeReset(iso: string): string {
  const diffMs = Date.parse(iso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return "Resetting";
  const totalHours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h`;
  const mins = Math.floor((diffMs % 3_600_000) / 60_000);
  return `${hours}h ${mins}m`;
}

export function AccountVaultClient({ initialVault }: AccountVaultClientProps) {
  const [activeTab, setActiveTab] = useState<VaultTab>("summary");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCharId, setSearchCharId] = useState<string>("all");
  const [searchLocation, setSearchLocation] = useState<"all" | VaultItemLocation>("all");
  const [minQualityRank, setMinQualityRank] = useState<number>(0);
  const [duplicateMode, setDuplicateMode] = useState<"all" | "multi_alt" | "gear">("all");
  const [summarySort, setSummarySort] = useState<"level" | "gold" | "bags" | "played">("level");

  const unifiedItems = useMemo(
    () => buildUnifiedItemEntries(initialVault.characters, initialVault.staticItems),
    [initialVault.characters, initialVault.staticItems],
  );

  const filteredItems = useMemo(
    () =>
      searchVaultItems(unifiedItems, {
        query: searchQuery,
        characterId: searchCharId,
        location: searchLocation,
        minQualityRank,
      }),
    [unifiedItems, searchQuery, searchCharId, searchLocation, minQualityRank],
  );

  const duplicateGroups = useMemo(
    () => findDuplicateItems(unifiedItems, duplicateMode),
    [unifiedItems, duplicateMode],
  );

  const capacityReports = useMemo(
    () => analyzeCapacityGaps(initialVault.characters),
    [initialVault.characters],
  );

  const sortedCharacters = useMemo(() => {
    const copy = [...initialVault.characters];
    copy.sort((a, b) => {
      if (summarySort === "gold") return b.currentMoneyCopper - a.currentMoneyCopper;
      if (summarySort === "bags") return b.bagsFreeSlots - a.bagsFreeSlots;
      if (summarySort === "played") return b.totalPlayedSeconds - a.totalPlayedSeconds;
      return b.currentLevel - a.currentLevel || b.totalPlayedSeconds - a.totalPlayedSeconds;
    });
    return copy;
  }, [initialVault.characters, summarySort]);

  const missingVaultCount =
    initialVault.totals.characterCount - initialVault.totals.vaultSyncedCount;

  const tabs: Array<{ id: VaultTab; label: string; badge?: number }> = [
    { id: "summary", label: "Alt Summary", badge: initialVault.totals.characterCount },
    { id: "search", label: "Item Search", badge: unifiedItems.length },
    { id: "duplicates", label: "Duplicates & Gear", badge: duplicateGroups.length },
    { id: "gaps", label: "Bag & Bank Gaps" },
    { id: "timelines", label: "Profs, Reps & Currencies" },
  ];

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-brass)]/55 bg-[linear-gradient(180deg,rgba(24,31,45,0.92),rgba(13,17,26,0.96))] p-6 shadow-2xl">
        <CornerBrackets tone="gold" size="md" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-950/45 px-2.5 py-0.5 font-mono text-[11px] text-emerald-200">
                <Lock className="h-3 w-3" />
                Private • Owner-Only Vault
              </span>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                Zero Public / Anonymous Exposure
              </span>
            </div>
            <h1 className="font-display text-2xl font-semibold tracking-wide text-[var(--accent-gold)] sm:text-3xl">
              Account Vault
            </h1>
            <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
              Unified cross-alt inventory search, bank &amp; bag capacity audit, duplicate gear
              finder, raid lockouts, professions, reputations, and currency history across your WoW:
              Forever roster.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/sync"
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync Latest Vault
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
            >
              Back to Roster
            </Link>
          </div>
        </div>

        {/* 4-KPI Ribbon */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4">
            <div className="flex items-center justify-between text-[11px] font-medium tracking-wider text-[var(--text-secondary)] uppercase">
              <span>Account Treasury</span>
              <Coins className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            </div>
            <div className="mt-1.5 font-mono-tabular text-lg font-semibold text-[var(--accent-gold)]">
              {formatCopperText(initialVault.totals.totalGoldCopper)}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Across {initialVault.totals.characterCount} character(s)
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4">
            <div className="flex items-center justify-between text-[11px] font-medium tracking-wider text-[var(--text-secondary)] uppercase">
              <span>Tracked Items</span>
              <Package className="h-3.5 w-3.5 text-sky-400" />
            </div>
            <div className="mt-1.5 font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
              {initialVault.totals.totalTrackedItems.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {unifiedItems.length} distinct stacks / equipped slots
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4">
            <div className="flex items-center justify-between text-[11px] font-medium tracking-wider text-[var(--text-secondary)] uppercase">
              <span>Bag &amp; Bank Space</span>
              <Backpack className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div className="mt-1.5 font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
              {initialVault.totals.bagsFreeSlots} free bags • {initialVault.totals.bankFreeSlots} free bank
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {initialVault.totals.bagsTotalSlots} bag / {initialVault.totals.bankTotalSlots} bank total slots
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-4">
            <div className="flex items-center justify-between text-[11px] font-medium tracking-wider text-[var(--text-secondary)] uppercase">
              <span>Lockouts &amp; Collections</span>
              <Sparkles className="h-3.5 w-3.5 text-purple-300" />
            </div>
            <div className="mt-1.5 font-mono-tabular text-lg font-semibold text-[var(--text-primary)]">
              {initialVault.totals.activeLockoutsCount} active lockout(s)
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {initialVault.totals.maxMountsCount !== null || initialVault.totals.maxPetsCount !== null
                ? `${initialVault.totals.maxMountsCount ?? "—"} mounts • ${initialVault.totals.maxPetsCount ?? "—"} pets`
                : "Mounts/pets captured when Forever exposes journals"}
            </div>
          </div>
        </div>
      </section>

      {/* Friendly v0.4.0 Upgrade Banner when alts have no vault snapshot yet */}
      {missingVaultCount > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/25 px-4 py-3 text-xs text-amber-100">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              <strong>{missingVaultCount}</strong> character(s) have not uploaded{" "}
              <code className="rounded bg-amber-950/70 px-1.5 py-0.5 text-amber-200">
                HearthAndTrail v0.4.0
              </code>{" "}
              bag/bank vault telemetry yet. Install v0.4.0, run{" "}
              <code className="text-amber-200">/hat vault</code> in game (visit a bank once to
              cache bank tabs), and sync via Watcher or Browser Sync.
            </span>
          </div>
          <Link
            href="/sync"
            className="shrink-0 font-semibold text-[var(--accent-gold)] underline underline-offset-4 hover:text-amber-200"
          >
            Go to Sync Center →
          </Link>
        </div>
      )}

      {/* Empty State */}
      {initialVault.characters.length === 0 ? (
        <section className="mt-6 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
          <Archive className="mx-auto h-10 w-10 text-[var(--accent-gold)]/70" />
          <h2 className="mt-3 font-display text-lg text-[var(--text-primary)]">
            No Synced Characters Yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs text-[var(--text-secondary)]">
            Sync your <code className="text-[var(--accent-gold)]">HearthAndTrail.lua</code> file
            from the Sync Center to populate your private Account Vault.
          </p>
          <Link
            href="/sync"
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)]"
          >
            Open Sync Center
          </Link>
        </section>
      ) : (
        <>
          {/* Tab Strip */}
          <div className="mt-6 flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)] shadow-sm"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-brass)]/50 hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span className="rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab 1: Alt Summary */}
          {activeTab === "summary" && (
            <section className="mt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
                  Multi-Alt Overview
                </h2>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--text-secondary)]">Sort by:</span>
                  <select
                    aria-label="Sort characters"
                    value={summarySort}
                    onChange={(e) =>
                      setSummarySort(e.target.value as "level" | "gold" | "bags" | "played")
                    }
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  >
                    <option value="level">Level (High → Low)</option>
                    <option value="gold">Gold (High → Low)</option>
                    <option value="bags">Free Bag Slots</option>
                    <option value="played">/played Time</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 font-mono text-[10px] tracking-wider text-[var(--text-secondary)] uppercase">
                      <th className="px-4 py-3">Character</th>
                      <th className="px-4 py-3">Gold</th>
                      <th className="px-4 py-3">Bags (Free / Total)</th>
                      <th className="px-4 py-3">Bank (Free / Total)</th>
                      <th className="px-4 py-3">Professions</th>
                      <th className="px-4 py-3">Active Lockouts</th>
                      <th className="px-4 py-3">Last Vault Sync</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]/60">
                    {sortedCharacters.map((char) => {
                      const badge = getRulesetBadge(char.rulesetSlug);
                      return (
                        <tr
                          key={char.characterId}
                          className="transition hover:bg-[var(--bg-elevated)]/40"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div>
                                <div className="flex items-center gap-2">
                                  <Link
                                    href={char.chroniclePath}
                                    className="font-semibold hover:underline"
                                    style={{ color: getClassColor(char.classFile) }}
                                  >
                                    {char.firstName} {char.surname}
                                  </Link>
                                  <span
                                    className="rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase"
                                    style={{
                                      backgroundColor: badge.bg,
                                      color: badge.text,
                                      borderColor: badge.border,
                                    }}
                                  >
                                    {badge.label}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                                  Lv {char.currentLevel} {formatClassName(char.classFile)} •{" "}
                                  {formatPlayed(char.totalPlayedSeconds)}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-[var(--accent-gold)]">
                            {formatCopperText(char.currentMoneyCopper)}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular">
                            {char.hasVaultData ? (
                              <span>
                                <strong className="text-emerald-300">{char.bagsFreeSlots}</strong>{" "}
                                <span className="text-[var(--text-secondary)]">
                                  / {char.bagsTotalSlots} ({char.bagsUsedSlots} used)
                                </span>
                              </span>
                            ) : (
                              <span className="text-[var(--text-secondary)]">Awaiting v0.4.0</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular">
                            {char.bankTotalSlots > 0 ? (
                              <span>
                                <strong className="text-sky-300">{char.bankFreeSlots}</strong>{" "}
                                <span className="text-[var(--text-secondary)]">
                                  / {char.bankTotalSlots}
                                </span>
                              </span>
                            ) : (
                              <span className="text-[var(--text-secondary)]">Visit bank</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {char.professions.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {char.professions.slice(0, 4).map((p) => (
                                  <span
                                    key={p.professionName}
                                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] text-[var(--text-primary)]"
                                  >
                                    {p.professionName}{" "}
                                    <span className="font-mono text-[var(--accent-gold)]">
                                      {p.skillPoints}/{p.maxSkillPoints}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[var(--text-secondary)]">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {char.lockouts.length > 0 ? (
                              <div className="space-y-1">
                                {char.lockouts.map((lock) => (
                                  <div
                                    key={lock.id}
                                    className="flex items-center gap-1.5 text-[11px]"
                                  >
                                    <Clock className="h-3 w-3 text-amber-300" />
                                    <span className="text-[var(--text-primary)]">
                                      {lock.instanceName}
                                    </span>
                                    <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                                      {lock.encounterProgress ?? 0}/{lock.totalEncounters ?? "?"} •{" "}
                                      {formatRelativeReset(lock.resetAt)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[var(--text-secondary)]">None active</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-secondary)]">
                            {char.lastVaultSyncAt ? (
                              <span suppressHydrationWarning>
                                {new Date(char.lastVaultSyncAt).toLocaleString()}
                              </span>
                            ) : (
                              "Never"
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Tab 2: Cross-Alt Item Search */}
          {activeTab === "search" && (
            <section className="mt-5 space-y-4">
              <div className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-4">
                <label className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                  <Search className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search item name, #ID, or alt..."
                    className="w-full bg-transparent text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]/70"
                  />
                </label>

                <select
                  aria-label="Filter by character"
                  value={searchCharId}
                  onChange={(e) => setSearchCharId(e.target.value)}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="all">All Characters</option>
                  {initialVault.characters.map((c) => (
                    <option key={c.characterId} value={c.characterId}>
                      {c.firstName} {c.surname}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by storage location"
                  value={searchLocation}
                  onChange={(e) =>
                    setSearchLocation(e.target.value as "all" | VaultItemLocation)
                  }
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="all">Equipped + Bags + Bank</option>
                  <option value="bags">Bags Only</option>
                  <option value="bank">Bank Only</option>
                  <option value="equipped">Equipped Gear Only</option>
                </select>

                <select
                  aria-label="Filter by minimum quality"
                  value={minQualityRank}
                  onChange={(e) => setMinQualityRank(Number(e.target.value))}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value={0}>Any Quality</option>
                  <option value={1}>Common+</option>
                  <option value={2}>Uncommon+</option>
                  <option value={3}>Rare+</option>
                  <option value={4}>Epic+</option>
                </select>
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>
                  Showing <strong className="text-[var(--text-primary)]">{Math.min(150, filteredItems.length)}</strong>{" "}
                  of {filteredItems.length} matching item stack(s)
                </span>
              </div>

              {filteredItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-secondary)]">
                  No matching items across synced bags, bank, or equipped gear.
                </div>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredItems.slice(0, 150).map((item) => (
                    <a
                      key={item.id}
                      href={item.wowheadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs transition hover:border-[var(--border-brass)] hover:bg-[var(--bg-elevated)]/65"
                    >
                      <div
                        className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-[var(--bg-canvas)]"
                        style={{ borderColor: item.qualityColor }}
                      >
                        {item.iconUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.iconUrl} alt={item.name} className="h-full w-full object-cover" />
                        ) : (
                          <Package className="h-4 w-4 text-[var(--text-secondary)]/60" />
                        )}
                        {item.count > 1 && (
                          <span className="absolute right-0.5 bottom-0.5 rounded bg-black/80 px-1 font-mono text-[10px] font-semibold text-white">
                            x{item.count}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="truncate font-semibold"
                            style={{ color: item.qualityColor }}
                          >
                            {item.name}
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-[var(--text-secondary)]/60" />
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px]">
                          <span style={{ color: getClassColor(item.classFile) }}>
                            {item.characterName}
                          </span>
                          {item.itemLevel && (
                            <span className="font-mono text-[var(--text-secondary)]">
                              iLvl {item.itemLevel}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--text-secondary)]">
                          {item.locationLabel}
                        </div>
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Tab 3: Duplicate Items & Gear Finder */}
          {activeTab === "duplicates" && (
            <section className="mt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CopyCheck className="h-4 w-4 text-[var(--accent-gold)]" />
                  <h2 className="font-display text-sm tracking-wide text-[var(--text-primary)] uppercase">
                    Duplicate Items &amp; Shared BoE Finder
                  </h2>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {(
                    [
                      { id: "all", label: "All Duplicates" },
                      { id: "multi_alt", label: "Held on 2+ Alts" },
                      { id: "gear", label: "Gear & Uncommon+ Only" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDuplicateMode(opt.id)}
                      className={`rounded-md border px-3 py-1 transition ${
                        duplicateMode === opt.id
                          ? "border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {duplicateGroups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-secondary)]">
                  No duplicate items matched this filter across your synced bags, banks, and gear.
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {duplicateGroups.slice(0, 80).map((group) => (
                    <div
                      key={group.itemId}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <a
                          href={group.wowheadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-w-0 items-center gap-2.5 hover:underline"
                        >
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border bg-[var(--bg-canvas)]"
                            style={{ borderColor: group.qualityColor }}
                          >
                            {group.iconUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={group.iconUrl} alt={group.name} className="h-full w-full object-cover" />
                            ) : (
                              <Layers className="h-4 w-4 text-[var(--text-secondary)]/60" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div
                              className="truncate font-semibold"
                              style={{ color: group.qualityColor }}
                            >
                              {group.name}
                            </div>
                            <div className="font-mono text-[10px] text-[var(--text-secondary)]">
                              Total x{group.totalCount} • {group.distinctCharacters} alt(s) •{" "}
                              {group.occurrences.length} slot(s)
                            </div>
                          </div>
                        </a>
                        <a
                          href={getWowheadItemUrl(group.itemId)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
                        >
                          #{group.itemId}
                        </a>
                      </div>

                      <div className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)]/60 pt-2.5">
                        {group.occurrences.map((occ) => (
                          <div
                            key={occ.id}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span style={{ color: getClassColor(occ.classFile) }}>
                              {occ.characterName}
                            </span>
                            <span className="font-mono text-[var(--text-secondary)]">
                              {occ.locationLabel} (x{occ.count})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Tab 4: Bag & Bank Capacity Gaps */}
          {activeTab === "gaps" && (
            <section className="mt-5 grid gap-4 md:grid-cols-2">
              {capacityReports.map((report) => (
                <div
                  key={report.characterId}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <Link
                        href={report.chroniclePath}
                        className="text-sm font-semibold hover:underline"
                        style={{ color: getClassColor(report.classFile) }}
                      >
                        {report.characterName}
                      </Link>
                      <span className="ml-2 font-mono text-[11px] text-[var(--text-secondary)]">
                        Lv {report.currentLevel}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                      {report.equippedBagsCount}/4 bag slots filled
                    </span>
                  </div>

                  {/* Personal Bags Bar */}
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Personal Bags</span>
                      <span className="font-mono-tabular text-[var(--text-primary)]">
                        {report.bagsUsedSlots}/{report.bagsTotalSlots} used ({report.bagsFreeSlots}{" "}
                        free)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                      <div
                        className={`h-full rounded-full ${
                          report.bagsFillPercent >= 85 ? "bg-amber-400" : "bg-emerald-400"
                        }`}
                        style={{ width: `${report.bagsFillPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Bank Storage Bar */}
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Bank Storage</span>
                      <span className="font-mono-tabular text-[var(--text-primary)]">
                        {report.bankTotalSlots > 0
                          ? `${report.bankUsedSlots}/${report.bankTotalSlots} used (${report.bankFreeSlots} free)`
                          : "Not cached"}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                      <div
                        className={`h-full rounded-full ${
                          report.bankFillPercent >= 85 ? "bg-amber-400" : "bg-sky-400"
                        }`}
                        style={{ width: `${report.bankFillPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Equipped Containers Breakdown */}
                  {report.containers.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {report.containers.map((c) => (
                        <span
                          key={`${c.scope}:${c.bagId}`}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[10px]"
                        >
                          <span className="text-[var(--text-secondary)] uppercase">
                            {c.scope === "bank" ? "Bank" : "Bag"}:
                          </span>{" "}
                          <span className="text-[var(--text-primary)]">{c.name}</span>{" "}
                          <span className="font-mono text-[var(--accent-gold)]">
                            {c.usedSlots}/{c.totalSlots}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Alerts */}
                  {report.alerts.length > 0 ? (
                    <ul className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)]/60 pt-3">
                      {report.alerts.map((alert, idx) => (
                        <li
                          key={idx}
                          className={`flex items-start gap-2 rounded-md px-2.5 py-1.5 text-[11px] ${
                            alert.severity === "warning"
                              ? "bg-amber-950/35 text-amber-200"
                              : "bg-sky-950/30 text-sky-200"
                          }`}
                        >
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{alert.message}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 border-t border-[var(--border-subtle)]/60 pt-3 text-[11px] text-emerald-300">
                      Bag &amp; bank capacity looks healthy.
                    </p>
                  )}
                </div>
              ))}
            </section>
          )}

          {/* Tab 5: Professions, Reputations & Currencies */}
          {activeTab === "timelines" && (
            <div className="mt-5">
              <VaultTimelinesTab characters={initialVault.characters} />
            </div>
          )}
        </>
      )}
    </main>
  );
}
