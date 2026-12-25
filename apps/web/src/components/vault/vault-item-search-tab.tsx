"use client";

import { ExternalLink, Package, Search } from "lucide-react";
import { getClassColor } from "@/lib/format/wow";
import type { VaultCharacterSummaryDto, VaultItemLocation } from "@/lib/vault/types";
import type { UnifiedVaultItem } from "@/lib/vault/vault-analytics";

interface VaultItemSearchTabProps {
  characters: VaultCharacterSummaryDto[];
  filteredItems: UnifiedVaultItem[];
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  searchCharId: string;
  onSearchCharIdChange: (charId: string) => void;
  searchLocation: "all" | VaultItemLocation;
  onSearchLocationChange: (loc: "all" | VaultItemLocation) => void;
  minQualityRank: number;
  onMinQualityRankChange: (rank: number) => void;
}

export function VaultItemSearchTab({
  characters,
  filteredItems,
  searchQuery,
  onSearchQueryChange,
  searchCharId,
  onSearchCharIdChange,
  searchLocation,
  onSearchLocationChange,
  minQualityRank,
  onMinQualityRankChange,
}: VaultItemSearchTabProps) {
  return (
    <section className="mt-5 space-y-4">
      <div className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
          <Search className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search item name, #ID, or alt..."
            className="w-full bg-transparent text-[var(--text-primary)] outline-none placeholder:text-[var(--text-secondary)]/70"
          />
        </label>

        <select
          aria-label="Filter by character"
          value={searchCharId}
          onChange={(e) => onSearchCharIdChange(e.target.value)}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All Characters</option>
          {characters.map((c) => (
            <option key={c.characterId} value={c.characterId}>
              {c.firstName} {c.surname}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by storage location"
          value={searchLocation}
          onChange={(e) => onSearchLocationChange(e.target.value as "all" | VaultItemLocation)}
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
          onChange={(e) => onMinQualityRankChange(Number(e.target.value))}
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
          Showing{" "}
          <strong className="text-[var(--text-primary)]">
            {Math.min(150, filteredItems.length)}
          </strong>{" "}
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
  );
}
