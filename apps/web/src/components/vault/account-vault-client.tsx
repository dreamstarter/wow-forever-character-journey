"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  Backpack,
  Coins,
  Lock,
  Package,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { CornerBrackets } from "@/components/ui/ornaments";
import { formatCopperText } from "@/lib/format/wow";
import type { AccountEconomyPayload } from "@/lib/vault/economy-analytics";
import type { AccountVaultPayload, VaultItemLocation } from "@/lib/vault/types";
import {
  analyzeCapacityGaps,
  buildUnifiedItemEntries,
  findDuplicateItems,
  searchVaultItems,
} from "@/lib/vault/vault-analytics";
import { VaultCapacityGapsTab } from "./vault-capacity-gaps-tab";
import { VaultDuplicatesTab } from "./vault-duplicates-tab";
import { VaultItemSearchTab } from "./vault-item-search-tab";
import { VaultLedgerTab } from "./vault-ledger-tab";
import { VaultSummaryTab, type VaultSummarySort } from "./vault-summary-tab";
import { VaultTimelinesTab } from "./vault-timelines-tab";

interface AccountVaultClientProps {
  initialVault: AccountVaultPayload;
  initialEconomy?: AccountEconomyPayload;
  isSoloPro?: boolean;
}

type VaultTab = "summary" | "search" | "duplicates" | "gaps" | "timelines" | "ledger";

export function AccountVaultClient({
  initialVault,
  initialEconomy,
  isSoloPro = false,
}: AccountVaultClientProps) {
  const [activeTab, setActiveTab] = useState<VaultTab>("summary");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCharId, setSearchCharId] = useState<string>("all");
  const [searchLocation, setSearchLocation] = useState<"all" | VaultItemLocation>("all");
  const [minQualityRank, setMinQualityRank] = useState<number>(0);
  const [duplicateMode, setDuplicateMode] = useState<"all" | "multi_alt" | "gear">("all");
  const [summarySort, setSummarySort] = useState<VaultSummarySort>("level");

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
    ...(initialEconomy ? [{ id: "ledger" as const, label: "Ledger" }] : []),
  ];

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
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

          {activeTab === "summary" && (
            <VaultSummaryTab
              characters={sortedCharacters}
              sort={summarySort}
              onSortChange={setSummarySort}
            />
          )}

          {activeTab === "search" && (
            <VaultItemSearchTab
              characters={initialVault.characters}
              filteredItems={filteredItems}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              searchCharId={searchCharId}
              onSearchCharIdChange={setSearchCharId}
              searchLocation={searchLocation}
              onSearchLocationChange={setSearchLocation}
              minQualityRank={minQualityRank}
              onMinQualityRankChange={setMinQualityRank}
            />
          )}

          {activeTab === "duplicates" && (
            <VaultDuplicatesTab
              duplicateGroups={duplicateGroups}
              duplicateMode={duplicateMode}
              onDuplicateModeChange={setDuplicateMode}
            />
          )}

          {activeTab === "gaps" && <VaultCapacityGapsTab reports={capacityReports} />}

          {activeTab === "timelines" && (
            <div className="mt-5">
              <VaultTimelinesTab
                characters={initialVault.characters}
                isSoloPro={isSoloPro}
              />
            </div>
          )}

          {activeTab === "ledger" && initialEconomy && (
            <VaultLedgerTab economy={initialEconomy} />
          )}
        </>
      )}
    </main>
  );
}
