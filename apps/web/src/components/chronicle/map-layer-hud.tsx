"use client";

import { Layers } from "lucide-react";
import { LAYER_LABELS, type LayerKey } from "./map-marker-builders";

export interface MapLayerHudProps {
  layers: Record<LayerKey, boolean>;
  mobileLayersOpen: boolean;
  tall: boolean;
  onToggleMobileOpen: () => void;
  onToggleLayer: (key: LayerKey) => void;
}

export function MapLayerHud({
  layers,
  mobileLayersOpen,
  tall,
  onToggleMobileOpen,
  onToggleLayer,
}: MapLayerHudProps) {
  const activeLayerCount = LAYER_LABELS.filter((l) => layers[l.key]).length;

  return (
    <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 z-[450] flex flex-col items-start gap-1.5 sm:flex-row sm:items-end sm:justify-between sm:gap-2">
      <button
        type="button"
        aria-expanded={mobileLayersOpen}
        onClick={onToggleMobileOpen}
        className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-brass)]/55 bg-[#0b0e14]/86 px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] shadow-[0_8px_20px_rgba(0,0,0,0.6)] backdrop-blur-md sm:hidden"
      >
        <Layers className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
        <span>
          Layers ({activeLayerCount}/{LAYER_LABELS.length})
        </span>
      </button>

      <div
        className={`pointer-events-auto max-w-full flex-wrap items-center gap-1 rounded-xl border border-[var(--border-brass)]/45 bg-[#0b0e14]/82 px-2 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.6)] backdrop-blur-md ${
          mobileLayersOpen ? "inline-flex" : "hidden"
        } sm:inline-flex`}
      >
        <Layers className="mx-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]/85" />
        {LAYER_LABELS.map((layer) => {
          const active = layers[layer.key];
          return (
            <button
              key={layer.key}
              type="button"
              onClick={() => onToggleLayer(layer.key)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                active
                  ? "border-[var(--border-brass)]/70 bg-[var(--bg-elevated)]/90 text-[var(--text-primary)]"
                  : "border-white/10 bg-transparent text-[var(--text-secondary)] opacity-60 hover:opacity-85"
              }`}
            >
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: layer.dotColor }}
              />
              {layer.label}
            </button>
          );
        })}
      </div>

      {tall && (
        <span className="pointer-events-none hidden whitespace-nowrap rounded-lg border border-[var(--border-subtle)]/70 bg-[#0b0e14]/75 px-2.5 py-1 font-mono-tabular text-[10px] text-[var(--text-secondary)] backdrop-blur-md xl:inline-flex">
          Click zone • Right-click back
        </span>
      )}
    </div>
  );
}
