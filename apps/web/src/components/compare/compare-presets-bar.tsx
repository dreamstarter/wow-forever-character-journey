"use client";

import { BookmarkPlus, Trash2 } from "lucide-react";
import type { ComparePresetDto } from "@/lib/chronicle/compare-presets-schema";

interface ComparePresetsBarProps {
  presets: ComparePresetDto[];
  presetName: string;
  onPresetNameChange: (name: string) => void;
  savingPreset: boolean;
  canSave: boolean;
  presetMsg: string | null;
  onApplyPreset: (preset: ComparePresetDto) => void;
  onDeletePreset: (preset: ComparePresetDto) => void;
  onSavePreset: () => void;
}

export function ComparePresetsBar({
  presets,
  presetName,
  onPresetNameChange,
  savingPreset,
  canSave,
  presetMsg,
  onApplyPreset,
  onDeletePreset,
  onSavePreset,
}: ComparePresetsBarProps) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Presets:
          </span>
          {presets.length === 0 ? (
            <span className="text-[11px] text-[var(--text-secondary)]/80">
              None saved yet
            </span>
          ) : (
            presets.map((preset) => (
              <span
                key={preset.id}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="font-medium text-[var(--text-primary)] hover:text-[var(--accent-gold)]"
                >
                  {preset.name} ({preset.characterIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePreset(preset)}
                  aria-label={`Delete preset ${preset.name}`}
                  className="text-[var(--text-secondary)] hover:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </span>
            ))
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={presetName}
            onChange={(e) => onPresetNameChange(e.target.value)}
            maxLength={80}
            placeholder="Preset name..."
            className="w-40 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--border-brass)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onSavePreset}
            disabled={savingPreset || !presetName.trim() || !canSave}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-brass)]/70 bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:opacity-45"
          >
            <BookmarkPlus className="h-3 w-3" />
            {savingPreset ? "Saving..." : "Save Preset"}
          </button>
        </div>
      </div>

      {presetMsg && <p className="text-[11px] text-[var(--accent-gold)]">{presetMsg}</p>}
    </>
  );
}
