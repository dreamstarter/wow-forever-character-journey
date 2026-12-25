"use client";

import { CopyCheck, Layers } from "lucide-react";
import { getClassColor, getWowheadItemUrl } from "@/lib/format/wow";
import type { DuplicateVaultItemGroup } from "@/lib/vault/vault-analytics";

interface VaultDuplicatesTabProps {
  duplicateGroups: DuplicateVaultItemGroup[];
  duplicateMode: "all" | "multi_alt" | "gear";
  onDuplicateModeChange: (mode: "all" | "multi_alt" | "gear") => void;
}

export function VaultDuplicatesTab({
  duplicateGroups,
  duplicateMode,
  onDuplicateModeChange,
}: VaultDuplicatesTabProps) {
  return (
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
              onClick={() => onDuplicateModeChange(opt.id)}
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
  );
}
