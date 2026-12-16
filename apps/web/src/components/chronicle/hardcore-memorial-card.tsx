"use client";

import { useState } from "react";
import { Check, Clock, Crosshair, Download, Edit3, MapPin, Skull, Swords } from "lucide-react";
import type {
  ChronicleCharacterDto,
  ChronicleEventDto,
  ChronicleScreenshotDto,
} from "@/lib/chronicle/types";
import { formatPlayed } from "@/lib/format/wow";

interface HardcoreMemorialCardProps {
  character: ChronicleCharacterDto;
  isOwner: boolean;
  deathEvent: ChronicleEventDto | null;
  deathScreenshot: ChronicleScreenshotDto | null;
  onJumpToFinalMoments: () => void;
  onOpenScreenshot: (screenshotId: string) => void;
  onEpitaphSaved: (epitaph: string | null) => void;
}

export function HardcoreMemorialCard({
  character,
  isOwner,
  deathEvent,
  deathScreenshot,
  onJumpToFinalMoments,
  onOpenScreenshot,
  onEpitaphSaved,
}: HardcoreMemorialCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(character.fallenEpitaph ?? "");
  const [saving, setSaving] = useState(false);

  if (!character.isHardcore || character.hcStatus !== "fallen") {
    return null;
  }

  const fallenLevel = character.fallenLevel ?? deathEvent?.level ?? character.currentLevel;
  const fallenZone =
    character.fallenZone ?? deathEvent?.zoneName ?? deathEvent?.instanceName ?? "Unknown";
  const fallenKiller = character.fallenKiller ?? "Unknown";
  const coordsText =
    deathEvent?.coordX !== null &&
    deathEvent?.coordX !== undefined &&
    deathEvent?.coordY !== null &&
    deathEvent?.coordY !== undefined
      ? `${deathEvent.coordX.toFixed(1)}, ${deathEvent.coordY.toFixed(1)}`
      : null;

  async function saveEpitaph() {
    setSaving(true);
    try {
      const res = await fetch(
        `/api/characters/${encodeURIComponent(character.region)}/${encodeURIComponent(character.slug)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fallenEpitaph: draft.trim() || null }),
        },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          character?: { fallenEpitaph: string | null };
        };
        onEpitaphSaved(data.character?.fallenEpitaph ?? null);
        setEditing(false);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-label="Hardcore Final Moments Memorial"
      className="rounded-2xl border border-red-800/75 bg-gradient-to-r from-[#1f1016] via-[#151219] to-[#12141c] p-5 shadow-[0_12px_36px_rgba(127,29,29,0.18)] sm:p-6"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
        {deathScreenshot?.signedUrl ? (
          <button
            type="button"
            onClick={() => onOpenScreenshot(deathScreenshot.id)}
            className="group relative h-44 w-full shrink-0 overflow-hidden rounded-xl border border-red-800/70 bg-black lg:w-72"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={deathScreenshot.signedUrl}
              alt={`Final moments of ${character.firstName} ${character.surname}`}
              className="h-full w-full object-cover opacity-90 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
            />
            <span className="absolute right-2 bottom-2 rounded bg-black/80 px-2 py-0.5 text-[10px] font-medium text-red-200">
              Expand Death Screenshot
            </span>
          </button>
        ) : (
          <div className="flex h-36 w-full shrink-0 flex-col items-center justify-center rounded-xl border border-red-900/60 bg-black/40 lg:w-64">
            <Skull className="h-10 w-10 text-red-500/65" />
            <span className="mt-2 font-mono-tabular text-[11px] text-red-200/70">
              Final Moments Recorded
            </span>
          </div>
        )}

        <div className="flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-widest text-red-300 uppercase">
              <Skull className="h-3.5 w-3.5 text-red-400" />
              Final Moments Memorial Card
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {character.isPublic && (
                <a
                  href={`/api/og/milestone?shareId=${encodeURIComponent(character.shareId)}&kind=fallen&v=${fallenLevel}`}
                  download={`${character.slug}-memorial.png`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-800/60 bg-[var(--bg-canvas)]/70 px-3 py-1.5 text-xs font-medium text-red-200 transition hover:border-red-500/70"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Memorial Card
                </a>
              )}
              <button
                type="button"
                onClick={onJumpToFinalMoments}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-600/70 bg-red-950/70 px-3 py-1.5 text-xs font-semibold text-red-100 transition hover:bg-red-900/70"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Jump to Final Moments &amp; Map Beacon
              </button>
            </div>
          </div>

          <div className="mt-3 grid gap-2.5 text-xs sm:grid-cols-3">
            <div className="rounded-lg border border-red-900/50 bg-[var(--bg-canvas)]/70 px-3 py-2">
              <div className="flex items-center gap-1 text-[10px] text-red-200/70 uppercase">
                <Swords className="h-3 w-3 text-red-400" />
                Cause of Death
              </div>
              <div className="mt-0.5 font-semibold text-red-100">Slain by {fallenKiller}</div>
            </div>

            <div className="rounded-lg border border-red-900/50 bg-[var(--bg-canvas)]/70 px-3 py-2">
              <div className="flex items-center gap-1 text-[10px] text-red-200/70 uppercase">
                <MapPin className="h-3 w-3 text-[var(--accent-gold)]" />
                Location
              </div>
              <div className="mt-0.5 font-medium text-[var(--text-primary)]">
                {fallenZone}
                {coordsText && (
                  <span className="ml-1.5 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    ({coordsText})
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-red-900/50 bg-[var(--bg-canvas)]/70 px-3 py-2">
              <div className="flex items-center gap-1 text-[10px] text-red-200/70 uppercase">
                <Clock className="h-3 w-3 text-sky-400" />
                Level &amp; Survival
              </div>
              <div className="mt-0.5 font-mono-tabular text-[var(--text-primary)]">
                Level {fallenLevel} • {formatPlayed(character.totalPlayedSeconds)}
              </div>
            </div>
          </div>

          {/* Owner Epitaph */}
          <div className="mt-3.5 rounded-lg border border-red-900/40 bg-black/30 px-3.5 py-2.5">
            {editing ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  maxLength={280}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Engrave an epitaph for this fallen hero..."
                  className="flex-1 rounded-md border border-red-800/70 bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-red-400 focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={saveEpitaph}
                    className="inline-flex items-center gap-1 rounded-md border border-red-600 bg-red-900/60 px-3 py-1.5 text-xs font-medium text-red-100"
                  >
                    <Check className="h-3 w-3" />
                    {saving ? "Saving..." : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(character.fallenEpitaph ?? "");
                      setEditing(false);
                    }}
                    className="rounded-md border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs italic text-[var(--text-primary)]/90">
                  {character.fallenEpitaph
                    ? `“${character.fallenEpitaph}”`
                    : isOwner
                      ? "No epitaph engraved yet."
                      : "May they rest in Azerothian memory."}
                </p>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(character.fallenEpitaph ?? "");
                      setEditing(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-red-900/60 px-2.5 py-1 text-[11px] text-red-200 transition hover:bg-red-950/50"
                  >
                    <Edit3 className="h-3 w-3" />
                    {character.fallenEpitaph ? "Edit Epitaph" : "Add Epitaph"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
