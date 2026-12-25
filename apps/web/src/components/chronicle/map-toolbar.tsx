"use client";

import type { ContinentId } from "@hearth-and-trail/shared/coords";
import { ChevronRight, Compass, Globe, ZoomOut } from "lucide-react";
import type { MapViewLevel } from "./map-marker-builders";

export interface VisitedZoneSummary {
  mapId: number;
  name: string;
  continent: ContinentId;
  count: number;
}

export interface MapToolbarProps {
  viewLevel: MapViewLevel;
  continent: ContinentId;
  continentCounts: { ek: number; kal: number };
  activeZoneMapId: number | null;
  activeZoneName: string | null;
  visitedZones: VisitedZoneSummary[];
  onSelectWorld: () => void;
  onSelectContinent: (continent: ContinentId) => void;
  onZoomOut: () => void;
  onSelectZone: (zone: VisitedZoneSummary) => void;
}

export function MapToolbar({
  viewLevel,
  continent,
  continentCounts,
  activeZoneMapId,
  activeZoneName,
  visitedZones,
  onSelectWorld,
  onSelectContinent,
  onZoomOut,
  onSelectZone,
}: MapToolbarProps) {
  const visibleQuickZones =
    visitedZones.length <= 3 ? visitedZones : visitedZones.slice(0, 2);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-xs">
          <button
            type="button"
            onClick={onSelectWorld}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition ${
              viewLevel === "world"
                ? "font-semibold text-[var(--accent-gold)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Azeroth</span>
          </button>

          {viewLevel !== "world" && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <button
                type="button"
                onClick={() => onSelectContinent(continent)}
                className={`rounded px-1.5 py-0.5 transition ${
                  viewLevel === "continent"
                    ? "font-semibold text-[var(--accent-gold)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {continent === "kalimdor" ? "Kalimdor" : "Eastern Kingdoms"}
              </button>
            </>
          )}

          {viewLevel === "zone" && activeZoneName && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <span className="px-1.5 py-0.5 font-semibold text-[var(--accent-gold)]">
                {activeZoneName}
              </span>
            </>
          )}
        </div>

        {viewLevel !== "world" && (
          <button
            type="button"
            onClick={onZoomOut}
            title="Zoom out one map level (or right-click map)"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--border-brass)] hover:text-[var(--text-primary)]"
          >
            <ZoomOut className="h-3 w-3" />
            <span className="hidden sm:inline">Zoom Out</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => onSelectContinent("eastern_kingdoms")}
            className={`rounded-md px-2 py-0.5 font-medium transition ${
              continent === "eastern_kingdoms" && viewLevel !== "world"
                ? "bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            EK ({continentCounts.ek})
          </button>
          <button
            type="button"
            onClick={() => onSelectContinent("kalimdor")}
            className={`rounded-md px-2 py-0.5 font-medium transition ${
              continent === "kalimdor" && viewLevel !== "world"
                ? "bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Kalimdor ({continentCounts.kal})
          </button>
        </div>

        {visitedZones.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            <Compass className="mr-0.5 h-3 w-3 shrink-0 text-[var(--accent-gold)]" />
            {visibleQuickZones.map((z) => {
              const isActiveZone = viewLevel === "zone" && activeZoneMapId === z.mapId;
              return (
                <button
                  key={z.mapId}
                  type="button"
                  onClick={() => onSelectZone(z)}
                  className={`rounded-md border px-2 py-0.5 transition ${
                    isActiveZone
                      ? "border-[var(--border-brass)] bg-[var(--bg-canvas)] font-semibold text-[var(--accent-gold)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:border-[var(--border-brass)]/60 hover:text-[var(--text-primary)]"
                  }`}
                >
                  {z.name} ({z.count})
                </button>
              );
            })}

            {visitedZones.length > 3 && (
              <select
                aria-label="Jump to visited zone"
                value={viewLevel === "zone" && activeZoneMapId ? String(activeZoneMapId) : ""}
                onChange={(e) => {
                  const selected = visitedZones.find(
                    (z) => String(z.mapId) === e.target.value,
                  );
                  if (selected) {
                    onSelectZone(selected);
                  }
                }}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] text-[var(--text-primary)] transition outline-none hover:border-[var(--border-brass)] focus:border-[var(--accent-gold)]"
              >
                <option value="" disabled>
                  All zones ({visitedZones.length})
                </option>
                {visitedZones.map((z) => (
                  <option key={z.mapId} value={String(z.mapId)}>
                    {z.name} ({z.count})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
