"use client";

import { useState } from "react";
import { ExternalLink, Info, Shield, Sparkles, Swords } from "lucide-react";
import { CornerBrackets } from "@/components/ui/ornaments";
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
  formatDateTime,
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
  const hasComparablePrevious = Boolean(
    previousSnapshot &&
      hasEquippedGear(previousSnapshot) &&
      previousSnapshot.id !== equipmentSnapshot?.id,
  );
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
    const currentIlvl = itemMeta?.itemLevel ?? equipped.itemLevel ?? null;
    const prevIlvl = prevMeta?.itemLevel ?? prev?.itemLevel ?? null;

    let diffLabel: string | null = null;
    let diffPositive: boolean | null = null;
    if (hasComparablePrevious && (!prev || prev.itemId !== equipped.itemId)) {
      if (!prev) {
        diffLabel = "Newly Equipped";
        diffPositive = true;
      } else if (currentIlvl !== null && prevIlvl !== null && currentIlvl !== prevIlvl) {
        const delta = currentIlvl - prevIlvl;
        diffLabel = `${delta > 0 ? "+" : ""}${delta} iLvl (was ${
          prevMeta?.name ?? prev.name ?? `Item #${prev.itemId}`
        })`;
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
      itemLevel: currentIlvl,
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
          className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border bg-[var(--bg-elevated)] transition-shadow"
          style={{
            borderColor: details ? details.qualityMeta.color : "var(--border-subtle)",
            boxShadow:
              details && isFocused
                ? `0 0 14px ${details.qualityMeta.color}66`
                : undefined,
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
            className="flex w-full items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/85 px-2.5 py-2 text-left transition hover:border-[var(--border-brass)] hover:bg-[var(--bg-elevated)]/70"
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

  const auraColor = character.isHardcore ? "#DC2626" : classColor;

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 hat-card-sheen sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
            19-Slot Classic Paper-Doll
          </h2>
          <p suppressHydrationWarning className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {snapshot
              ? `Snapshot at Level ${snapshot.level} (${snapshot.reason ?? snapshot.source}) • ${
                  snapshot.zoneName ?? "Azeroth"
                } • ${formatDateTime(snapshot.capturedAt)}`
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

        <div className="relative flex flex-col items-center justify-between overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-gradient-to-b from-[#0e131d] via-[#121825] to-[#131926] p-5 text-center hat-card-sheen lg:col-span-4">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 left-0 h-[2px] opacity-85"
            style={{ backgroundColor: auraColor }}
          />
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

          <div className="relative my-4 flex h-72 w-full items-center justify-center overflow-hidden rounded-md border border-[var(--border-brass)]/35 bg-[#090d14]">
            <CornerBrackets
              tone={character.isHardcore ? "crimson" : "gold"}
              size="sm"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 42%, ${auraColor}2c 0%, transparent 62%), radial-gradient(ellipse 72% 28% at 50% 94%, rgba(229, 184, 92, 0.16), transparent 72%)`,
              }}
            />
            {character.renderUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={character.renderUrl}
                alt={`${character.firstName} ${character.surname} Armory Render`}
                className="relative z-10 h-full w-full scale-110 object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.78)]"
              />
            ) : (
              <div className="relative z-10 flex flex-col items-center px-4">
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
