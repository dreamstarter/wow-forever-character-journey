"use client";

import { useState } from "react";
import { ExternalLink, Info, Shield, Sparkles, Swords } from "lucide-react";
import {
  hasEquippedGear,
  resolveSnapshotMoneyCopper,
} from "@/lib/chronicle/snapshot-fallback";
import type {
  ChronicleCharacterDto,
  ChronicleSnapshotDto,
  StaticItemDto,
} from "@/lib/chronicle/types";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  formatRaceName,
  getClassColor,
  getItemQualityMeta,
  getWowheadItemUrl,
  PAPER_DOLL_BOTTOM_SLOTS,
  PAPER_DOLL_LEFT_SLOTS,
  PAPER_DOLL_RIGHT_SLOTS,
  PAPER_DOLL_SLOT_LABELS,
} from "@/lib/format/wow";

interface PaperDollProps {
  character: ChronicleCharacterDto;
  snapshot: ChronicleSnapshotDto | null;
  previousSnapshot: ChronicleSnapshotDto | null;
  fallbackEquipmentSnapshot?: ChronicleSnapshotDto | null;
  staticItems: Record<number, StaticItemDto>;
}

export function PaperDoll({
  character,
  snapshot,
  previousSnapshot,
  fallbackEquipmentSnapshot = null,
  staticItems,
}: PaperDollProps) {
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const classColor = getClassColor(character.classFile);

  const isUsingEquipmentFallback =
    Boolean(snapshot && !hasEquippedGear(snapshot) && fallbackEquipmentSnapshot && hasEquippedGear(fallbackEquipmentSnapshot));
  const equipmentSnapshot = isUsingEquipmentFallback ? fallbackEquipmentSnapshot : snapshot;

  const equipment = equipmentSnapshot?.equipment ?? {};
  const prevEquipment = previousSnapshot?.equipment ?? {};
  const treasuryCopper = resolveSnapshotMoneyCopper(
    snapshot,
    fallbackEquipmentSnapshot,
    character.currentMoneyCopper,
  );

  function resolveSlotDetails(slotId: number) {
    const equipped = equipment[String(slotId)];
    if (!equipped) return null;

    const itemMeta = staticItems[equipped.itemId];
    const name = itemMeta?.name ?? equipped.name ?? `Item #${equipped.itemId}`;
    const qualityMeta = getItemQualityMeta(itemMeta?.quality ?? equipped.quality);
    const prev = prevEquipment[String(slotId)];
    const prevMeta = prev ? staticItems[prev.itemId] : undefined;

    let diffLabel: string | null = null;
    let diffPositive: boolean | null = null;
    if (previousSnapshot && (!prev || prev.itemId !== equipped.itemId)) {
      if (!prev) {
        diffLabel = "Newly Equipped";
        diffPositive = true;
      } else if (
        itemMeta?.itemLevel &&
        prevMeta?.itemLevel &&
        itemMeta.itemLevel !== prevMeta.itemLevel
      ) {
        const delta = itemMeta.itemLevel - prevMeta.itemLevel;
        diffLabel = `${delta > 0 ? "+" : ""}${delta} iLvl (was ${prevMeta.name})`;
        diffPositive = delta > 0;
      } else {
        diffLabel = `Replaced ${prevMeta?.name ?? prev.name ?? `Item #${prev.itemId}`}`;
        diffPositive = true;
      }
    }

    return {
      slotId,
      slotLabel: PAPER_DOLL_SLOT_LABELS[slotId] ?? `Slot ${slotId}`,
      itemId: equipped.itemId,
      enchantId: equipped.enchantId,
      name,
      qualityMeta,
      itemLevel: itemMeta?.itemLevel ?? equipped.itemLevel ?? null,
      inventoryType: itemMeta?.inventoryType ?? null,
      iconUrl: itemMeta?.iconUrl ?? null,
      diffLabel,
      diffPositive,
    };
  }

  function renderSlotTile(slotId: number) {
    const details = resolveSlotDetails(slotId);
    const slotLabel = PAPER_DOLL_SLOT_LABELS[slotId] ?? `Slot ${slotId}`;
    const isFocused = hoveredSlot === slotId;

    const slotContent = (
      <>
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border bg-[var(--bg-elevated)]"
          style={{
            borderColor: details ? details.qualityMeta.color : "var(--border-subtle)",
          }}
        >
          {details?.iconUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={details.iconUrl} alt={details.name} className="h-full w-full object-cover" />
          ) : (
            <Shield className="h-4 w-4 text-[var(--text-secondary)]/50" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1 text-[10px] font-medium tracking-wider text-[var(--text-secondary)] uppercase">
            <span>{slotLabel}</span>
            {details && <ExternalLink className="h-2.5 w-2.5 opacity-55" />}
          </div>
          <div
            className="truncate text-xs font-semibold"
            style={{ color: details ? details.qualityMeta.color : "var(--text-secondary)" }}
          >
            {details ? details.name : "Empty"}
          </div>
          {details?.diffLabel && (
            <div
              className={`truncate font-mono-tabular text-[10px] ${
                details.diffPositive ? "text-emerald-400" : "text-red-300"
              }`}
            >
              {details.diffLabel}
            </div>
          )}
        </div>
      </>
    );

    return (
      <div key={slotId} className="relative">
        {details ? (
          <a
            href={getWowheadItemUrl(details.itemId)}
            target="_blank"
            rel="noopener noreferrer"
            onMouseEnter={() => setHoveredSlot(slotId)}
            onMouseLeave={() => setHoveredSlot((cur) => (cur === slotId ? null : cur))}
            onFocus={() => setHoveredSlot(slotId)}
            onBlur={() => setHoveredSlot((cur) => (cur === slotId ? null : cur))}
            className="flex w-full items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 px-2.5 py-2 text-left transition hover:border-[var(--border-brass)]"
          >
            {slotContent}
          </a>
        ) : (
          <div className="flex w-full items-center gap-2.5 rounded-lg border border-dashed border-[var(--border-subtle)]/60 bg-[var(--bg-canvas)]/35 px-2.5 py-2 text-left opacity-60">
            {slotContent}
          </div>
        )}

        {/* Authentic Dark-Slate WoW Item Tooltip */}
        {isFocused && details && (
          <div
            role="tooltip"
            className="pointer-events-none absolute bottom-full left-0 z-30 mb-2 w-64 rounded-xl border border-[var(--border-brass)] bg-[#111622] p-3 text-xs shadow-2xl"
          >
            <div className="font-semibold" style={{ color: details.qualityMeta.color }}>
              {details.name}
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span>{details.qualityMeta.label}</span>
              <span>{details.inventoryType ?? details.slotLabel}</span>
            </div>
            {details.itemLevel && (
              <div className="mt-1 font-mono-tabular text-[11px] text-[var(--accent-gold)]">
                Item Level {details.itemLevel}
              </div>
            )}
            {details.enchantId ? (
              <div className="mt-1 font-mono-tabular text-[11px] text-emerald-400">
                Enchant #{details.enchantId}
              </div>
            ) : null}
            {details.diffLabel && (
              <div className="mt-1.5 border-t border-[var(--border-subtle)] pt-1.5 font-mono-tabular text-[11px] text-emerald-300">
                {details.diffLabel}
              </div>
            )}
            <div className="mt-1.5 flex items-center justify-between font-mono-tabular text-[10px] text-[var(--text-secondary)]">
              <span>Item ID #{details.itemId}</span>
              <span className="inline-flex items-center gap-1 text-[var(--accent-gold)]">
                Wowhead <ExternalLink className="h-2.5 w-2.5" />
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            19-Slot Classic Paper-Doll
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {snapshot
              ? `Snapshot at Level ${snapshot.level} (${snapshot.reason ?? snapshot.source}) • ${
                  snapshot.zoneName ?? "Azeroth"
                } • ${new Date(snapshot.capturedAt).toLocaleString()}`
              : "No equipment snapshots recorded yet."}
          </p>
        </div>

        {snapshot && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {isUsingEquipmentFallback && equipmentSnapshot && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-700/60 bg-amber-950/35 px-2.5 py-1 text-[11px] text-amber-200">
                <Info className="h-3 w-3 shrink-0 text-amber-400" />
                Gear from nearest populated snapshot (Lv {equipmentSnapshot.level})
              </span>
            )}
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono-tabular text-[var(--text-secondary)]">
              Source: <strong className="text-[var(--text-primary)]">{snapshot.source}</strong>
            </span>
            {(snapshot.talents?.summary || snapshot.talents?.specName) && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-brass)]/60 bg-[var(--bg-elevated)] px-2.5 py-1 font-mono-tabular text-[var(--accent-gold)]">
                <Sparkles className="h-3.5 w-3.5" />
                Talents: {snapshot.talents.summary ?? snapshot.talents.specName}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Classic 19-Slot Layout: 8 Left + Center Showcase + 8 Right, then 3 Weapons Bottom */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-4">
          {PAPER_DOLL_LEFT_SLOTS.map((slotId) => renderSlotTile(slotId))}
        </div>

        <div className="flex flex-col items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-gradient-to-b from-[#0e131d] to-[#131926] p-5 text-center lg:col-span-4">
          <div className="w-full">
            <div className="font-display text-base font-bold text-[var(--text-primary)]">
              {character.firstName} {character.surname}
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              Level {snapshot?.level ?? character.currentLevel} {formatRaceName(character.raceFile)}{" "}
              <span style={{ color: classColor }} className="font-semibold">
                {formatClassName(character.classFile)}
              </span>
            </div>
          </div>

          <div className="my-5 flex h-64 w-full items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70">
            {character.renderUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={character.renderUrl}
                alt={`${character.firstName} ${character.surname} Armory Render`}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center px-4">
                <div
                  className="flex h-24 w-24 items-center justify-center rounded-full border-2 bg-[var(--bg-elevated)]"
                  style={{ borderColor: classColor }}
                >
                  <Swords className="h-10 w-10" style={{ color: classColor }} />
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-sky-800/60 bg-sky-950/40 px-3 py-1 text-[11px] text-sky-200">
                  <Info className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span>
                    {character.currentLevel < 10
                      ? "Armory portrait unlocks at Level 10"
                      : "Refresh Armory for official 3D render"}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="grid w-full grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-2">
              <div className="text-[10px] text-[var(--text-secondary)] uppercase">/played</div>
              <div className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                {formatPlayed(snapshot?.playedSeconds ?? character.totalPlayedSeconds)}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-2">
              <div className="text-[10px] text-[var(--text-secondary)] uppercase">Treasury</div>
              <div className="truncate font-mono-tabular font-semibold text-amber-200">
                {formatCopperText(treasuryCopper)}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-2 lg:col-span-4">
          {PAPER_DOLL_RIGHT_SLOTS.map((slotId) => renderSlotTile(slotId))}
        </div>
      </div>

      {/* Bottom Weapons Row (16, 17, 18) */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {PAPER_DOLL_BOTTOM_SLOTS.map((slotId) => renderSlotTile(slotId))}
      </div>
    </section>
  );
}
