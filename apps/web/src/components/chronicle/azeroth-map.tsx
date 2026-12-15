"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  getLevelBracketColor,
  projectEventLocation,
  type ContinentId,
  type ProjectedPoint,
} from "@hearth-and-trail/shared/coords";
import { Compass, Layers } from "lucide-react";
import type {
  ChronicleEventDto,
  ChronicleScreenshotDto,
  ChronicleSnapshotDto,
  StaticItemDto,
} from "@/lib/chronicle/types";

interface AzerothMapProps {
  events: ChronicleEventDto[];
  screenshots: ChronicleScreenshotDto[];
  snapshots: ChronicleSnapshotDto[];
  staticItems: Record<number, StaticItemDto>;
  activeSnapshot: ChronicleSnapshotDto | null;
  activeTimestampMs: number | null;
  isHardcoreFallen: boolean;
  focusDeathCounter: number;
  selectedEventId: string | null;
  onSelectEvent: (eventId: string) => void;
  onOpenScreenshot: (screenshotId: string) => void;
  tall?: boolean;
}

interface ProjectedEventItem {
  event: ChronicleEventDto;
  point: ProjectedPoint;
  tsMs: number;
  screenshot?: ChronicleScreenshotDto;
}

type LayerKey = "path" | "LEVEL_UP" | "DEATH" | "LOOT" | "INSTANCE" | "SCREENSHOT";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const LAYER_LABELS: Array<{ key: LayerKey; label: string; dotColor: string }> = [
  { key: "path", label: "Travel Path", dotColor: "#E5B85C" },
  { key: "LEVEL_UP", label: "Level Ups", dotColor: "#F5C451" },
  { key: "DEATH", label: "Deaths", dotColor: "#EF4444" },
  { key: "LOOT", label: "Loot", dotColor: "#A335EE" },
  { key: "INSTANCE", label: "Dungeons", dotColor: "#38BDF8" },
  { key: "SCREENSHOT", label: "Screenshots", dotColor: "#10B981" },
];

export function AzerothMap({
  events,
  screenshots,
  staticItems,
  activeSnapshot,
  activeTimestampMs,
  isHardcoreFallen,
  focusDeathCounter,
  selectedEventId,
  onSelectEvent,
  onOpenScreenshot,
  tall = false,
}: AzerothMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const imageOverlayRef = useRef<L.ImageOverlay | null>(null);
  const vectorLayerRef = useRef<L.LayerGroup | null>(null);
  const beaconLayerRef = useRef<L.LayerGroup | null>(null);

  const screenshotByEventId = useMemo(() => {
    const map = new Map<string, ChronicleScreenshotDto>();
    for (const s of screenshots) {
      if (s.eventId && !map.has(s.eventId)) {
        map.set(s.eventId, s);
      }
    }
    return map;
  }, [screenshots]);

  const projectedEvents = useMemo<ProjectedEventItem[]>(() => {
    const list: ProjectedEventItem[] = [];
    for (const ev of events) {
      const point = projectEventLocation({
        mapId: ev.mapId,
        coordX: ev.coordX,
        coordY: ev.coordY,
        zoneName: ev.zoneName,
        instanceId: ev.instanceId,
        instanceName: ev.instanceName,
      });
      if (!point) continue;
      list.push({
        event: ev,
        point,
        tsMs: Date.parse(ev.occurredAt) || 0,
        screenshot: screenshotByEventId.get(ev.id),
      });
    }
    return list;
  }, [events, screenshotByEventId]);

  const continentCounts = useMemo(() => {
    let ek = 0;
    let kal = 0;
    for (const item of projectedEvents) {
      if (item.point.continent === "eastern_kingdoms") ek += 1;
      else kal += 1;
    }
    return { ek, kal };
  }, [projectedEvents]);

  const [continent, setContinent] = useState<ContinentId>(() =>
    continentCounts.kal > continentCounts.ek ? "kalimdor" : "eastern_kingdoms",
  );

  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    path: true,
    LEVEL_UP: true,
    DEATH: true,
    LOOT: true,
    INSTANCE: true,
    SCREENSHOT: true,
  });

  // Switch continent automatically when active snapshot is on another continent or Jump to Death triggered
  const activeSnapshotPoint = useMemo(() => {
    if (!activeSnapshot) return null;
    return projectEventLocation({
      mapId: activeSnapshot.mapId,
      coordX: activeSnapshot.coordX,
      coordY: activeSnapshot.coordY,
      zoneName: activeSnapshot.zoneName,
      instanceId: activeSnapshot.instanceId,
      instanceName: activeSnapshot.instanceName,
    });
  }, [activeSnapshot]);

  useEffect(() => {
    if (activeSnapshotPoint && activeSnapshotPoint.continent !== continent) {
      setContinent(activeSnapshotPoint.continent);
    }
    // Only auto-follow when snapshot changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSnapshot?.id]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const bounds: L.LatLngBoundsExpression = [
      [0, 0],
      [1000, 1000],
    ];
    const map = L.map(containerRef.current, {
      crs: L.CRS.Simple,
      minZoom: -1,
      maxZoom: 3,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      maxBounds: [
        [-120, -120],
        [1120, 1120],
      ],
      attributionControl: false,
    });

    const overlay = L.imageOverlay("/maps/eastern-kingdoms.svg", bounds).addTo(map);
    const vectorLayer = L.layerGroup().addTo(map);
    const beaconLayer = L.layerGroup().addTo(map);

    map.fitBounds(bounds);

    mapRef.current = map;
    imageOverlayRef.current = overlay;
    vectorLayerRef.current = vectorLayer;
    beaconLayerRef.current = beaconLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      imageOverlayRef.current = null;
      vectorLayerRef.current = null;
      beaconLayerRef.current = null;
    };
  }, []);

  // Swap continent map SVG
  useEffect(() => {
    if (!imageOverlayRef.current) return;
    const url =
      continent === "eastern_kingdoms"
        ? "/maps/eastern-kingdoms.svg"
        : "/maps/kalimdor.svg";
    imageOverlayRef.current.setUrl(url);
  }, [continent]);

  // Focus on Hardcore death marker when "Jump to Final Moments" clicked
  useEffect(() => {
    if (focusDeathCounter === 0 || !mapRef.current) return;
    const deathItem = projectedEvents.find((p) => p.event.eventType === "DEATH");
    if (!deathItem) return;
    if (deathItem.point.continent !== continent) {
      setContinent(deathItem.point.continent);
    }
    mapRef.current.setView([deathItem.point.lat, deathItem.point.lng], 1, {
      animate: true,
    });
  }, [focusDeathCounter, projectedEvents, continent]);

  // Render polylines & pins
  useEffect(() => {
    const vectorLayer = vectorLayerRef.current;
    if (!vectorLayer) return;
    vectorLayer.clearLayers();

    const visibleItems = projectedEvents.filter((item) => item.point.continent === continent);

    // 1. Travel path segmented by level bracket
    if (layers.path && visibleItems.length > 1) {
      for (let i = 1; i < visibleItems.length; i += 1) {
        const prev = visibleItems[i - 1]!;
        const curr = visibleItems[i]!;
        const isFuture =
          activeTimestampMs !== null && curr.tsMs > activeTimestampMs + 1000;
        const color = getLevelBracketColor(curr.event.level);

        L.polyline(
          [
            [prev.point.lat, prev.point.lng],
            [curr.point.lat, curr.point.lng],
          ],
          {
            color,
            weight: isFuture ? 1.5 : 3,
            opacity: isFuture ? 0.22 : 0.85,
            dashArray: isFuture ? "4 6" : undefined,
          },
        ).addTo(vectorLayer);
      }
    }

    // 2. Group dungeon/raid portal events by entrance
    if (layers.INSTANCE) {
      const groupedPortals = new Map<
        string,
        { point: ProjectedPoint; items: ProjectedEventItem[] }
      >();

      for (const item of visibleItems) {
        if (!item.point.isInstanceEntrance) continue;
        const key = `${item.point.instanceName ?? "Dungeon"}:${item.point.lat}:${item.point.lng}`;
        let group = groupedPortals.get(key);
        if (!group) {
          group = { point: item.point, items: [] };
          groupedPortals.set(key, group);
        }
        group.items.push(item);
      }

      for (const group of groupedPortals.values()) {
        const label = group.point.instanceName ?? "Dungeon";
        const count = group.items.length;
        const isFutureAll =
          activeTimestampMs !== null &&
          group.items.every((it) => it.tsMs > activeTimestampMs + 1000);

        const icon = L.divIcon({
          className: "hat-map-pin",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:#0c2238;border:2px solid #38BDF8;color:#bae6fd;font-size:10px;font-weight:700;opacity:${isFutureAll ? 0.35 : 0.95};box-shadow:0 0 12px rgba(56,189,248,0.45);">◈${count > 1 ? `<span style="position:absolute;top:-5px;right:-6px;background:#0b0e14;border:1px solid #38BDF8;border-radius:999px;padding:0 4px;font-size:9px;color:#e0f2fe;">${count}</span>` : ""}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });

        const listHtml = group.items
          .slice(0, 6)
          .map(
            (it) =>
              `<div style="font-size:11px;color:#9ca7b8;">• Lv ${it.event.level} ${escapeHtml(it.event.eventType)}</div>`,
          )
          .join("");

        L.marker([group.point.lat, group.point.lng], { icon })
          .bindPopup(
            `<div style="min-width:170px;">
              <div style="font-weight:700;color:#38BDF8;margin-bottom:4px;">${escapeHtml(label)}</div>
              <div style="font-size:11px;color:#f1ede4;margin-bottom:4px;">Entrance in ${escapeHtml(group.point.zoneName)}</div>
              ${listHtml}
            </div>`,
          )
          .addTo(vectorLayer);
      }
    }

    // 3. Individual milestone markers
    for (const item of visibleItems) {
      const { event, point, screenshot } = item;
      const isFuture = activeTimestampMs !== null && item.tsMs > activeTimestampMs + 1000;
      const opacity = isFuture ? 0.28 : 0.96;
      const isSelected = selectedEventId === event.id;

      const isDeath = event.eventType === "DEATH";
      const isLevel = event.eventType === "LEVEL_UP";
      const isLoot = event.eventType === "LOOT";
      const hasShot = Boolean(screenshot?.signedUrl);

      if (point.isInstanceEntrance && !isDeath && !isLevel && !hasShot) {
        continue;
      }

      const showForType =
        (isDeath && layers.DEATH) ||
        (isLevel && layers.LEVEL_UP) ||
        (isLoot && layers.LOOT) ||
        (hasShot && layers.SCREENSHOT);

      if (!showForType && !isSelected) continue;

      let markerHtml = `<div style="width:12px;height:12px;border-radius:9999px;background:#E5B85C;border:2px solid #0b0e14;opacity:${opacity};"></div>`;
      let size: [number, number] = [14, 14];

      if (isDeath) {
        const glow = isHardcoreFallen
          ? "box-shadow:0 0 18px rgba(239,68,68,0.85);"
          : "box-shadow:0 0 8px rgba(239,68,68,0.5);";
        markerHtml = `<div class="${isHardcoreFallen ? "hat-beacon-ring" : ""}" style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:#450a0a;border:2px solid #ef4444;color:#fecaca;font-size:13px;opacity:${opacity};${glow}">☠</div>`;
        size = [24, 24];
      } else if (isLevel) {
        markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:9999px;background:#2a1f0b;border:2px solid #E5B85C;color:#F5C451;font-size:11px;font-weight:700;opacity:${opacity};">★</div>`;
        size = [20, 20];
      } else if (hasShot) {
        markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:6px;background:#064e3b;border:1.5px solid #10B981;color:#d1fae5;font-size:10px;opacity:${opacity};">📷</div>`;
        size = [18, 18];
      } else if (isLoot) {
        markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:9999px;background:#3b0764;border:1.5px solid #A335EE;color:#f3e8ff;font-size:9px;opacity:${opacity};">✦</div>`;
        size = [14, 14];
      }

      const icon = L.divIcon({
        className: "hat-map-pin",
        html: markerHtml,
        iconSize: size,
        iconAnchor: [size[0] / 2, size[1] / 2],
      });

      const lootItemId =
        typeof event.payload?.itemId === "number" ? event.payload.itemId : null;
      const itemMeta = lootItemId ? staticItems[lootItemId] : undefined;
      const itemName =
        itemMeta?.name ??
        (typeof event.payload?.itemName === "string" ? event.payload.itemName : null);
      const killer =
        typeof event.payload?.killerName === "string" && event.payload.killerName
          ? event.payload.killerName
          : null;

      const title = isDeath
        ? `Fallen at Level ${event.level}`
        : isLevel
          ? `Reached Level ${event.level}`
          : itemName
            ? `Looted ${itemName}`
            : event.eventType;

      const popupEl = document.createElement("div");
      popupEl.style.minWidth = "170px";
      popupEl.innerHTML = `
        <div style="font-weight:700;color:${isDeath ? "#fca5a5" : "#e5b85c"};margin-bottom:3px;">${escapeHtml(title)}</div>
        <div style="font-size:11px;color:#f1ede4;">${escapeHtml(event.zoneName ?? point.zoneName)}${
          event.coordX !== null && event.coordY !== null
            ? ` (${event.coordX.toFixed(1)}, ${event.coordY.toFixed(1)})`
            : ""
        }</div>
        ${killer ? `<div style="font-size:11px;color:#fca5a5;margin-top:2px;">Slain by ${escapeHtml(killer)}</div>` : ""}
        <div style="font-size:10px;color:#9ca7b8;margin-top:4px;">${new Date(event.occurredAt).toLocaleString()}</div>
      `;

      if (screenshot?.signedUrl) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "Open Screenshot";
        btn.style.cssText =
          "margin-top:6px;padding:3px 8px;border-radius:4px;background:#1a2130;border:1px solid #a68246;color:#e5b85c;font-size:11px;cursor:pointer;";
        btn.onclick = () => onOpenScreenshot(screenshot.id);
        popupEl.appendChild(btn);
      }

      const marker = L.marker([point.lat, point.lng], { icon })
        .bindPopup(popupEl)
        .addTo(vectorLayer);

      marker.on("click", () => {
        onSelectEvent(event.id);
      });
    }
  }, [
    projectedEvents,
    continent,
    layers,
    activeTimestampMs,
    selectedEventId,
    isHardcoreFallen,
    staticItems,
    onSelectEvent,
    onOpenScreenshot,
  ]);

  // Live Time Machine Position Beacon
  useEffect(() => {
    const beaconLayer = beaconLayerRef.current;
    if (!beaconLayer) return;
    beaconLayer.clearLayers();

    if (!activeSnapshotPoint || activeSnapshotPoint.continent !== continent) {
      return;
    }

    const isDeathSnapshot = activeSnapshot?.reason === "DEATH" && isHardcoreFallen;
    const beaconIcon = L.divIcon({
      className: "hat-position-beacon",
      html: `<div class="hat-beacon-ring" style="width:26px;height:26px;border-radius:9999px;border:2px solid ${
        isDeathSnapshot ? "#ef4444" : "#E5B85C"
      };background:${
        isDeathSnapshot ? "rgba(239,68,68,0.28)" : "rgba(229,184,92,0.24)"
      };display:flex;align-items:center;justify-content:center;box-shadow:0 0 18px ${
        isDeathSnapshot ? "rgba(239,68,68,0.85)" : "rgba(229,184,92,0.8)"
      };"><div style="width:9px;height:9px;border-radius:9999px;background:${
        isDeathSnapshot ? "#fecaca" : "#fef08a"
      };"></div></div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    L.marker([activeSnapshotPoint.lat, activeSnapshotPoint.lng], {
      icon: beaconIcon,
      zIndexOffset: 1000,
    })
      .bindTooltip(
        `Time Machine • Lv ${activeSnapshot?.level ?? "?"} (${activeSnapshotPoint.zoneName})`,
        { direction: "top" },
      )
      .addTo(beaconLayer);
  }, [activeSnapshotPoint, continent, activeSnapshot, isHardcoreFallen]);

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      {/* Map Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-[var(--accent-gold)]" />
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setContinent("eastern_kingdoms")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                continent === "eastern_kingdoms"
                  ? "bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Eastern Kingdoms ({continentCounts.ek})
            </button>
            <button
              type="button"
              onClick={() => setContinent("kalimdor")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                continent === "kalimdor"
                  ? "bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Kalimdor ({continentCounts.kal})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Layers className="mr-1 h-3.5 w-3.5 text-[var(--text-secondary)]" />
          {LAYER_LABELS.map((layer) => {
            const active = layers[layer.key];
            return (
              <button
                key={layer.key}
                type="button"
                onClick={() =>
                  setLayers((prev) => ({ ...prev, [layer.key]: !prev[layer.key] }))
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                  active
                    ? "border-[var(--border-brass)]/70 bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] opacity-55"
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
      </div>

      {/* Leaflet Canvas */}
      <div className="relative">
        <div
          ref={containerRef}
          className={`w-full ${tall ? "h-[640px]" : "h-[460px] lg:h-[540px]"}`}
        />

        {projectedEvents.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 p-6 text-center">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-5 py-4 text-xs text-[var(--text-secondary)]">
              No overworld or dungeon coordinates logged on this continent yet.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
