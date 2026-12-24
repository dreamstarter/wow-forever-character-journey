"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  CLASSIC_CONTINENT_AREA_IDS,
  CLASSIC_INSTANCES,
  CLASSIC_ZONES,
  findClassicZone,
  getClassicMapImageUrl,
  getLevelBracketColor,
  MAP_CANVAS_HEIGHT,
  MAP_CANVAS_WIDTH,
  projectEventLocation,
  projectZoneLocalCoord,
  type ContinentId,
  type ProjectedPoint,
} from "@hearth-and-trail/shared/coords";
import { ChevronRight, Compass, Globe, Layers, ZoomOut } from "lucide-react";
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

type MapViewLevel = "world" | "continent" | "zone";
type LayerKey =
  | "path"
  | "LEVEL_UP"
  | "BOSS_KILL"
  | "DEATH"
  | "LOOT"
  | "PVP_KILL"
  | "ZONE_FIRST"
  | "INSTANCE"
  | "SCREENSHOT";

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
  { key: "BOSS_KILL", label: "Boss Kills", dotColor: "#FB923C" },
  { key: "DEATH", label: "Deaths", dotColor: "#EF4444" },
  { key: "LOOT", label: "Loot", dotColor: "#A335EE" },
  { key: "PVP_KILL", label: "PvP", dotColor: "#F43F5E" },
  { key: "ZONE_FIRST", label: "Discovery", dotColor: "#2DD4BF" },
  { key: "INSTANCE", label: "Dungeons", dotColor: "#38BDF8" },
  { key: "SCREENSHOT", label: "Screenshots", dotColor: "#10B981" },
];

const CANVAS_BOUNDS: L.LatLngBoundsExpression = [
  [0, 0],
  [MAP_CANVAS_HEIGHT, MAP_CANVAS_WIDTH],
];

function fitMapToCanvas(map: L.Map) {
  map.fitBounds(CANVAS_BOUNDS, { padding: [0, 0], animate: false });
  const fitZoom = map.getBoundsZoom(CANVAS_BOUNDS, false);
  if (Number.isFinite(fitZoom)) {
    map.setMinZoom(fitZoom);
  }
}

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
  const zoneHitboxLayerRef = useRef<L.LayerGroup | null>(null);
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

  const visitedZones = useMemo(() => {
    const counts = new Map<number, { mapId: number; name: string; continent: ContinentId; count: number }>();
    for (const item of projectedEvents) {
      const existing = counts.get(item.point.mapId);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(item.point.mapId, {
          mapId: item.point.mapId,
          name: item.point.zoneName,
          continent: item.point.continent,
          count: 1,
        });
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [projectedEvents]);

  const [continent, setContinent] = useState<ContinentId>(() =>
    continentCounts.kal > continentCounts.ek ? "kalimdor" : "eastern_kingdoms",
  );
  const [viewLevel, setViewLevel] = useState<MapViewLevel>("continent");
  const [activeZoneMapId, setActiveZoneMapId] = useState<number | null>(null);

  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    path: true,
    LEVEL_UP: true,
    BOSS_KILL: true,
    DEATH: true,
    LOOT: true,
    PVP_KILL: true,
    ZONE_FIRST: true,
    INSTANCE: true,
    SCREENSHOT: true,
  });
  const [mobileLayersOpen, setMobileLayersOpen] = useState(false);

  const activeLayerCount = LAYER_LABELS.filter((l) => layers[l.key]).length;

  const activeZoneDef = useMemo(() => {
    if (!activeZoneMapId) return null;
    return findClassicZone(activeZoneMapId, null);
  }, [activeZoneMapId]);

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

  // Auto-follow continent/zone changes only when active snapshot changes
  useEffect(() => {
    if (!activeSnapshotPoint) return;
    if (viewLevel === "continent" && activeSnapshotPoint.continent !== continent) {
      setContinent(activeSnapshotPoint.continent);
    } else if (viewLevel === "zone" && activeSnapshotPoint.mapId !== activeZoneMapId) {
      setContinent(activeSnapshotPoint.continent);
      setActiveZoneMapId(activeSnapshotPoint.mapId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSnapshot?.id]);

  // Ref for right-click zoom-out handler without recreating map
  const viewStateRef = useRef({ viewLevel, continent });
  viewStateRef.current = { viewLevel, continent };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      crs: L.CRS.Simple,
      minZoom: -2,
      maxZoom: 3,
      zoomSnap: 0,
      zoomDelta: 0.5,
      maxBounds: CANVAS_BOUNDS,
      maxBoundsViscosity: 1.0,
      bounceAtZoomLimits: false,
      attributionControl: false,
    });

    const overlay = L.imageOverlay(
      getClassicMapImageUrl(CLASSIC_CONTINENT_AREA_IDS.kalimdor),
      CANVAS_BOUNDS,
      { errorOverlayUrl: "/maps/kalimdor.svg" },
    ).addTo(map);

    const zoneHitboxLayer = L.layerGroup().addTo(map);
    const vectorLayer = L.layerGroup().addTo(map);
    const beaconLayer = L.layerGroup().addTo(map);

    fitMapToCanvas(map);

    map.on("contextmenu", () => {
      const current = viewStateRef.current;
      if (current.viewLevel === "zone") {
        setViewLevel("continent");
        setActiveZoneMapId(null);
      } else if (current.viewLevel === "continent") {
        setViewLevel("world");
      }
    });

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      const fitZoom = map.getBoundsZoom(CANVAS_BOUNDS, false);
      if (Number.isFinite(fitZoom)) {
        map.setMinZoom(fitZoom);
        if (map.getZoom() < fitZoom) {
          map.fitBounds(CANVAS_BOUNDS, { padding: [0, 0], animate: false });
        }
      }
    });
    ro.observe(containerRef.current);

    mapRef.current = map;
    imageOverlayRef.current = overlay;
    zoneHitboxLayerRef.current = zoneHitboxLayer;
    vectorLayerRef.current = vectorLayer;
    beaconLayerRef.current = beaconLayer;

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      imageOverlayRef.current = null;
      zoneHitboxLayerRef.current = null;
      vectorLayerRef.current = null;
      beaconLayerRef.current = null;
    };
  }, []);

  // Swap background parchment map when viewLevel / continent / zone changes
  useEffect(() => {
    const map = mapRef.current;
    const overlay = imageOverlayRef.current;
    if (!map || !overlay) return;

    let areaId: number = CLASSIC_CONTINENT_AREA_IDS.eastern_kingdoms;
    let fallbackUrl = "/maps/eastern-kingdoms.svg";

    if (viewLevel === "world") {
      areaId = CLASSIC_CONTINENT_AREA_IDS.azeroth;
      fallbackUrl = "/maps/eastern-kingdoms.svg";
    } else if (viewLevel === "zone" && activeZoneDef) {
      areaId = activeZoneDef.wowheadAreaId;
      fallbackUrl =
        activeZoneDef.continent === "kalimdor"
          ? "/maps/kalimdor.svg"
          : "/maps/eastern-kingdoms.svg";
    } else if (continent === "kalimdor") {
      areaId = CLASSIC_CONTINENT_AREA_IDS.kalimdor;
      fallbackUrl = "/maps/kalimdor.svg";
    }

    (overlay.options as L.ImageOverlayOptions).errorOverlayUrl = fallbackUrl;
    overlay.setUrl(getClassicMapImageUrl(areaId));
    fitMapToCanvas(map);
  }, [viewLevel, continent, activeZoneDef]);

  // Focus on Hardcore death marker when "Jump to Final Moments" clicked
  useEffect(() => {
    if (focusDeathCounter === 0 || !mapRef.current) return;
    const deathItem = projectedEvents.find((p) => p.event.eventType === "DEATH");
    if (!deathItem) return;
    setContinent(deathItem.point.continent);
    setViewLevel("zone");
    setActiveZoneMapId(deathItem.point.mapId);
  }, [focusDeathCounter, projectedEvents]);

  // Interactive zone & continent hitboxes
  useEffect(() => {
    const hitboxLayer = zoneHitboxLayerRef.current;
    if (!hitboxLayer) return;
    hitboxLayer.clearLayers();

    if (viewLevel === "world") {
      const worldTargets: Array<{
        id: ContinentId;
        label: string;
        count: number;
        lat: number;
        lng: number;
      }> = [
        {
          id: "kalimdor",
          label: "Kalimdor",
          count: continentCounts.kal,
          lat: 334,
          lng: 235,
        },
        {
          id: "eastern_kingdoms",
          label: "Eastern Kingdoms",
          count: continentCounts.ek,
          lat: 334,
          lng: 765,
        },
      ];

      for (const target of worldTargets) {
        const icon = L.divIcon({
          className: "hat-continent-badge",
          html: `<div style="padding:8px 14px;border-radius:10px;background:rgba(11,14,20,0.9);border:1.5px solid #a68246;color:#f1ede4;text-align:center;box-shadow:0 8px 20px rgba(0,0,0,0.6);white-space:nowrap;cursor:pointer;">
            <div style="font-weight:700;font-size:13px;color:#e5b85c;letter-spacing:0.6px;">${escapeHtml(target.label)}</div>
            <div style="font-size:11px;color:#9ca7b8;margin-top:2px;">${target.count} event${target.count === 1 ? "" : "s"} • Click to open</div>
          </div>`,
          iconSize: [160, 48],
          iconAnchor: [80, 24],
        });

        const marker = L.marker([target.lat, target.lng], { icon }).addTo(hitboxLayer);
        marker.on("click", () => {
          setContinent(target.id);
          setViewLevel("continent");
          setActiveZoneMapId(null);
        });
      }
      return;
    }

    if (viewLevel === "continent") {
      const countByMapId = new Map<number, number>();
      for (const item of projectedEvents) {
        countByMapId.set(item.point.mapId, (countByMapId.get(item.point.mapId) ?? 0) + 1);
      }

      const continentZones = CLASSIC_ZONES.filter((z) => z.continent === continent);
      for (const zone of continentZones) {
        const evCount = countByMapId.get(zone.mapId) ?? 0;
        const rectBounds: L.LatLngBoundsExpression = [
          [MAP_CANVAS_HEIGHT - zone.bounds.maxY, zone.bounds.minX],
          [MAP_CANVAS_HEIGHT - zone.bounds.minY, zone.bounds.maxX],
        ];

        const rect = L.rectangle(rectBounds, {
          color: evCount > 0 ? "#E5B85C" : "#9ca7b8",
          weight: evCount > 0 ? 1.2 : 0.6,
          opacity: evCount > 0 ? 0.32 : 0,
          fillColor: "#E5B85C",
          fillOpacity: 0,
        }).addTo(hitboxLayer);

        rect.bindTooltip(
          `${zone.name}${evCount > 0 ? ` (${evCount} events — Click to zoom)` : " (Click to open zone map)"}`,
          { sticky: true, direction: "top" },
        );

        rect.on("mouseover", () => {
          rect.setStyle({ opacity: 0.75, fillOpacity: 0.1 });
        });
        rect.on("mouseout", () => {
          rect.setStyle({ opacity: evCount > 0 ? 0.32 : 0, fillOpacity: 0 });
        });
        rect.on("click", () => {
          setViewLevel("zone");
          setActiveZoneMapId(zone.mapId);
        });
      }
    }
  }, [viewLevel, continent, continentCounts, projectedEvents]);

  // Render polylines & pins for continent and zone modes
  useEffect(() => {
    const vectorLayer = vectorLayerRef.current;
    if (!vectorLayer) return;
    vectorLayer.clearLayers();

    if (viewLevel === "world") {
      return;
    }

    const visibleItems =
      viewLevel === "zone" && activeZoneDef
        ? projectedEvents.filter((item) => item.point.mapId === activeZoneDef.mapId)
        : projectedEvents.filter((item) => item.point.continent === continent);

    function getLatLngForItem(item: ProjectedEventItem): [number, number] {
      if (viewLevel === "zone" && activeZoneDef) {
        if (item.event.instanceId !== null) {
          const inst = CLASSIC_INSTANCES.find(
            (i) => i.instanceId === item.event.instanceId,
          );
          if (inst && inst.entranceMapId === activeZoneDef.mapId) {
            const p = projectZoneLocalCoord(inst.entranceX, inst.entranceY);
            return [p.lat, p.lng];
          }
        }
        const p = projectZoneLocalCoord(item.event.coordX, item.event.coordY);
        return [p.lat, p.lng];
      }
      return [item.point.lat, item.point.lng];
    }

    // 1. Travel path segmented by level bracket
    if (layers.path && visibleItems.length > 1) {
      for (let i = 1; i < visibleItems.length; i += 1) {
        const prev = visibleItems[i - 1]!;
        const curr = visibleItems[i]!;
        const isFuture =
          activeTimestampMs !== null && curr.tsMs > activeTimestampMs + 1000;
        const color = getLevelBracketColor(curr.event.level);

        L.polyline([getLatLngForItem(prev), getLatLngForItem(curr)], {
          color,
          weight: isFuture ? 1.5 : viewLevel === "zone" ? 3.5 : 3,
          opacity: isFuture ? 0.25 : 0.9,
          dashArray: isFuture ? "4 6" : undefined,
        }).addTo(vectorLayer);
      }
    }

    // 2. Group dungeon/raid portal events by entrance
    if (layers.INSTANCE) {
      const groupedPortals = new Map<
        string,
        { latLng: [number, number]; label: string; zoneName: string; items: ProjectedEventItem[] }
      >();

      for (const item of visibleItems) {
        if (!item.point.isInstanceEntrance) continue;
        const latLng = getLatLngForItem(item);
        const key = `${item.point.instanceName ?? "Dungeon"}:${latLng[0]}:${latLng[1]}`;
        let group = groupedPortals.get(key);
        if (!group) {
          group = {
            latLng,
            label: item.point.instanceName ?? "Dungeon",
            zoneName: item.point.zoneName,
            items: [],
          };
          groupedPortals.set(key, group);
        }
        group.items.push(item);
      }

      for (const group of groupedPortals.values()) {
        const count = group.items.length;
        const isFutureAll =
          activeTimestampMs !== null &&
          group.items.every((it) => it.tsMs > activeTimestampMs + 1000);

        const icon = L.divIcon({
          className: "hat-map-pin",
          html: `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:#0c2238;border:2px solid #38BDF8;color:#bae6fd;font-size:10px;font-weight:700;opacity:${isFutureAll ? 0.35 : 0.96};box-shadow:0 0 12px rgba(56,189,248,0.5);">◈${count > 1 ? `<span style="position:absolute;top:-5px;right:-6px;background:#0b0e14;border:1px solid #38BDF8;border-radius:999px;padding:0 4px;font-size:9px;color:#e0f2fe;">${count}</span>` : ""}</div>`,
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

        L.marker(group.latLng, { icon })
          .bindPopup(
            `<div style="min-width:170px;">
              <div style="font-weight:700;color:#38BDF8;margin-bottom:4px;">${escapeHtml(group.label)}</div>
              <div style="font-size:11px;color:#f1ede4;margin-bottom:4px;">Entrance in ${escapeHtml(group.zoneName)}</div>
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
      const opacity = isFuture ? 0.3 : 0.98;
      const isSelected = selectedEventId === event.id;

      const isDeath = event.eventType === "DEATH";
      const isLevel = event.eventType === "LEVEL_UP";
      const isBoss = event.eventType === "BOSS_KILL";
      const isLoot = event.eventType === "LOOT" || event.eventType === "RARE_DROP";
      const isPvp = event.eventType === "PVP_KILL";
      const isZoneFirst = event.eventType === "ZONE_FIRST";
      const isQuestMilestone = event.eventType === "QUEST_MILESTONE";
      const hasShot = Boolean(screenshot?.signedUrl);

      if (point.isInstanceEntrance && !isDeath && !isLevel && !isBoss && !isLoot && !hasShot) {
        continue;
      }

      const showForType =
        (isDeath && layers.DEATH) ||
        (isLevel && layers.LEVEL_UP) ||
        (isBoss && layers.BOSS_KILL) ||
        (isLoot && layers.LOOT) ||
        (isPvp && layers.PVP_KILL) ||
        (isZoneFirst && layers.ZONE_FIRST) ||
        (isQuestMilestone && layers.LEVEL_UP) ||
        (hasShot && layers.SCREENSHOT);

      if (!showForType && !isSelected) continue;

      let markerHtml = `<div style="width:12px;height:12px;border-radius:9999px;background:#E5B85C;border:2px solid #0b0e14;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.7);"></div>`;
      let size: [number, number] = [14, 14];

      if (isDeath) {
        const glow = isHardcoreFallen
          ? "box-shadow:0 0 18px rgba(239,68,68,0.85);"
          : "box-shadow:0 0 8px rgba(239,68,68,0.6);";
        markerHtml = `<div class="${isHardcoreFallen ? "hat-beacon-ring" : ""}" style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:#450a0a;border:2px solid #ef4444;color:#fecaca;font-size:13px;opacity:${opacity};${glow}">☠</div>`;
        size = [24, 24];
      } else if (isBoss) {
        markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:#431407;border:2px solid #fb923c;color:#fed7aa;font-size:12px;font-weight:700;opacity:${opacity};box-shadow:0 0 12px rgba(251,146,60,0.65);">♛</div>`;
        size = [24, 24];
      } else if (isLevel) {
        markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:9999px;background:#2a1f0b;border:2px solid #E5B85C;color:#F5C451;font-size:11px;font-weight:700;opacity:${opacity};box-shadow:0 2px 8px rgba(0,0,0,0.75);">★</div>`;
        size = [20, 20];
      } else if (isPvp) {
        markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;background:#4c0519;border:1.5px solid #f43f5e;color:#fecdd3;font-size:10px;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.7);">⚔</div>`;
        size = [18, 18];
      } else if (isZoneFirst) {
        markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;background:#042f2e;border:1.5px solid #2dd4bf;color:#ccfbf1;font-size:10px;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.7);">◎</div>`;
        size = [18, 18];
      } else if (isQuestMilestone) {
        markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:9999px;background:#451a03;border:1.5px solid #f59e0b;color:#fde68a;font-size:10px;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.7);">!</div>`;
        size = [16, 16];
      } else if (hasShot) {
        markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:6px;background:#064e3b;border:1.5px solid #10B981;color:#d1fae5;font-size:10px;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.7);">📷</div>`;
        size = [18, 18];
      } else if (isLoot) {
        const isEpic = Number(event.payload?.quality ?? 0) >= 4;
        const borderCol = isEpic ? "#c084fc" : "#38bdf8";
        markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:9999px;background:#3b0764;border:1.5px solid ${borderCol};color:#f3e8ff;font-size:10px;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.75);">✦</div>`;
        size = [16, 16];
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
      const bossName =
        typeof event.payload?.encounterName === "string" && event.payload.encounterName
          ? event.payload.encounterName
          : event.note;
      const partyList = Array.isArray(event.payload?.party)
        ? (event.payload.party as Array<{ name?: string; class?: string; guild?: string }>)
        : [];
      const partyHtml =
        partyList.length > 0
          ? `<div style="font-size:10px;color:#cbd5e1;margin-top:4px;border-top:1px solid rgba(255,255,255,0.12);padding-top:4px;">Party (${partyList.length}): ${partyList
              .slice(0, 8)
              .map((m) => escapeHtml(m.name ?? "Ally"))
              .join(", ")}${partyList.length > 8 ? ` +${partyList.length - 8}` : ""}</div>`
          : "";

      const title = isDeath
        ? `Fallen at Level ${event.level}`
        : isBoss
          ? `Boss Slain: ${bossName ?? "Encounter"}`
          : isLevel
            ? `Reached Level ${event.level}`
            : isPvp
              ? `PvP Kill: ${event.note ?? "Honorable Kill"}`
              : isZoneFirst
                ? `Discovered ${event.zoneName ?? point.zoneName}`
                : isQuestMilestone
                  ? `Milestone: ${event.note ?? "Dungeon Quest"}`
                  : itemName
                    ? `Looted ${itemName}`
                    : event.eventType;

      const popupEl = document.createElement("div");
      popupEl.style.minWidth = "180px";
      popupEl.innerHTML = `
        <div style="font-weight:700;color:${isDeath ? "#fca5a5" : isBoss ? "#fdba74" : isZoneFirst ? "#5eead4" : "#e5b85c"};margin-bottom:3px;">${escapeHtml(title)}</div>
        <div style="font-size:11px;color:#f1ede4;">${escapeHtml(event.zoneName ?? point.zoneName)}${
          event.coordX !== null && event.coordY !== null
            ? ` (${event.coordX.toFixed(1)}, ${event.coordY.toFixed(1)})`
            : ""
        }</div>
        ${killer ? `<div style="font-size:11px;color:#fca5a5;margin-top:2px;">Slain by ${escapeHtml(killer)}</div>` : ""}
        ${partyHtml}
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

      const marker = L.marker(getLatLngForItem(item), { icon })
        .bindPopup(popupEl)
        .addTo(vectorLayer);

      marker.on("click", () => {
        onSelectEvent(event.id);
      });
    }
  }, [
    viewLevel,
    activeZoneDef,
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

    if (!activeSnapshotPoint || viewLevel === "world") {
      return;
    }

    let beaconLatLng: [number, number] | null = null;
    if (viewLevel === "zone" && activeZoneDef) {
      if (activeSnapshotPoint.mapId === activeZoneDef.mapId && activeSnapshot) {
        const local = projectZoneLocalCoord(activeSnapshot.coordX, activeSnapshot.coordY);
        beaconLatLng = [local.lat, local.lng];
      }
    } else if (activeSnapshotPoint.continent === continent) {
      beaconLatLng = [activeSnapshotPoint.lat, activeSnapshotPoint.lng];
    }

    if (!beaconLatLng) {
      return;
    }

    const isDeathSnapshot = activeSnapshot?.reason === "DEATH" && isHardcoreFallen;
    const beaconIcon = L.divIcon({
      className: "hat-position-beacon",
      html: `<div class="hat-beacon-ring" style="width:26px;height:26px;border-radius:9999px;border:2px solid ${
        isDeathSnapshot ? "#ef4444" : "#E5B85C"
      };background:${
        isDeathSnapshot ? "rgba(239,68,68,0.28)" : "rgba(229,184,92,0.26)"
      };display:flex;align-items:center;justify-content:center;box-shadow:0 0 18px ${
        isDeathSnapshot ? "rgba(239,68,68,0.85)" : "rgba(229,184,92,0.85)"
      };"><div style="width:9px;height:9px;border-radius:9999px;background:${
        isDeathSnapshot ? "#fecaca" : "#fef08a"
      };"></div></div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    L.marker(beaconLatLng, {
      icon: beaconIcon,
      zIndexOffset: 1000,
    })
      .bindTooltip(
        `Time Machine • Lv ${activeSnapshot?.level ?? "?"} (${activeSnapshotPoint.zoneName})`,
        { direction: "top" },
      )
      .addTo(beaconLayer);
  }, [
    viewLevel,
    activeZoneDef,
    activeSnapshotPoint,
    continent,
    activeSnapshot,
    isHardcoreFallen,
  ]);

  const visibleQuickZones =
    visitedZones.length <= 3 ? visitedZones : visitedZones.slice(0, 2);

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hat-card-sheen ${
        tall ? "mx-auto max-w-[1050px]" : ""
      }`}
    >
      {/* Slim Single Top Bar: Breadcrumb, Continent Switch & Visited Zones */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3.5 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setViewLevel("world");
                setActiveZoneMapId(null);
              }}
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
                  onClick={() => {
                    setViewLevel("continent");
                    setActiveZoneMapId(null);
                  }}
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

            {viewLevel === "zone" && activeZoneDef && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span className="px-1.5 py-0.5 font-semibold text-[var(--accent-gold)]">
                  {activeZoneDef.name}
                </span>
              </>
            )}
          </div>

          {viewLevel !== "world" && (
            <button
              type="button"
              onClick={() => {
                if (viewLevel === "zone") {
                  setViewLevel("continent");
                  setActiveZoneMapId(null);
                } else {
                  setViewLevel("world");
                }
              }}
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
              onClick={() => {
                setContinent("eastern_kingdoms");
                setViewLevel("continent");
                setActiveZoneMapId(null);
              }}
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
              onClick={() => {
                setContinent("kalimdor");
                setViewLevel("continent");
                setActiveZoneMapId(null);
              }}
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
                    onClick={() => {
                      setContinent(z.continent);
                      setViewLevel("zone");
                      setActiveZoneMapId(z.mapId);
                    }}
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
                      setContinent(selected.continent);
                      setViewLevel("zone");
                      setActiveZoneMapId(selected.mapId);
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

      {/* Isolated 3:2 Leaflet Viewport (traps Leaflet panes beneath sticky chrome) */}
      <div className="relative z-0 isolate overflow-hidden bg-[#13100c]">
        <div ref={containerRef} className="aspect-[3/2] w-full" />

        {projectedEvents.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 p-6 text-center">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-5 py-4 text-xs text-[var(--text-secondary)]">
              No overworld or dungeon coordinates logged yet.
            </div>
          </div>
        )}

        {/* Floating Translucent Frosted-Glass Layer HUD */}
        <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 z-[450] flex flex-col items-start gap-1.5 sm:flex-row sm:items-end sm:justify-between sm:gap-2">
          <button
            type="button"
            aria-expanded={mobileLayersOpen}
            onClick={() => setMobileLayersOpen((prev) => !prev)}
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
                  onClick={() =>
                    setLayers((prev) => ({ ...prev, [layer.key]: !prev[layer.key] }))
                  }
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
      </div>
    </div>
  );
}
