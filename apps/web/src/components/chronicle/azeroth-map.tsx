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
} from "@hearth-and-trail/shared/coords";
import type {
  ChronicleEventDto,
  ChronicleScreenshotDto,
  ChronicleSnapshotDto,
  StaticItemDto,
} from "@/lib/chronicle/types";
import { MapLayerHud } from "./map-layer-hud";
import {
  buildBeaconIcon,
  buildContinentBadgeIcon,
  buildEventMarkerIcon,
  buildEventPopupElement,
  buildPortalMarkerIcon,
  buildPortalPopupHtml,
  type LayerKey,
  type MapViewLevel,
  type ProjectedEventItem,
} from "./map-marker-builders";
import { MapToolbar } from "./map-toolbar";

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
        const icon = buildContinentBadgeIcon(L, target.label, target.count);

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

        const icon = buildPortalMarkerIcon(L, count, isFutureAll);

        L.marker(group.latLng, { icon })
          .bindPopup(buildPortalPopupHtml(group))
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

      const icon = buildEventMarkerIcon(L, event, hasShot, opacity, isHardcoreFallen);
      const popupEl = buildEventPopupElement(item, staticItems, onOpenScreenshot);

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
    const beaconIcon = buildBeaconIcon(L, isDeathSnapshot);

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

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hat-card-sheen ${
        tall ? "mx-auto max-w-[1050px]" : ""
      }`}
    >
      <MapToolbar
        viewLevel={viewLevel}
        continent={continent}
        continentCounts={continentCounts}
        activeZoneMapId={activeZoneMapId}
        activeZoneName={activeZoneDef?.name ?? null}
        visitedZones={visitedZones}
        onSelectWorld={() => {
          setViewLevel("world");
          setActiveZoneMapId(null);
        }}
        onSelectContinent={(target) => {
          setContinent(target);
          setViewLevel("continent");
          setActiveZoneMapId(null);
        }}
        onZoomOut={() => {
          if (viewLevel === "zone") {
            setViewLevel("continent");
            setActiveZoneMapId(null);
          } else {
            setViewLevel("world");
          }
        }}
        onSelectZone={(z) => {
          setContinent(z.continent);
          setViewLevel("zone");
          setActiveZoneMapId(z.mapId);
        }}
      />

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

        <MapLayerHud
          layers={layers}
          mobileLayersOpen={mobileLayersOpen}
          tall={tall}
          onToggleMobileOpen={() => setMobileLayersOpen((prev) => !prev)}
          onToggleLayer={(key) =>
            setLayers((prev) => ({ ...prev, [key]: !prev[key] }))
          }
        />
      </div>
    </div>
  );
}
