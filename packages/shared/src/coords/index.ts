import {
  CLASSIC_CONTINENT_AREA_IDS,
  CLASSIC_INSTANCES,
  CLASSIC_ZONES,
  MAP_CANVAS_HEIGHT,
  MAP_CANVAS_WIDTH,
  type ClassicInstanceDef,
  type ClassicZoneDef,
  type ContinentBounds,
  type ContinentId,
} from "./classic-zones";

export {
  CLASSIC_CONTINENT_AREA_IDS,
  CLASSIC_INSTANCES,
  CLASSIC_ZONES,
  MAP_CANVAS_HEIGHT,
  MAP_CANVAS_WIDTH,
  type ClassicInstanceDef,
  type ClassicZoneDef,
  type ContinentBounds,
  type ContinentId,
};

export interface ProjectedPoint {
  continent: ContinentId;
  mapId: number;
  wowheadAreaId: number;
  /** Calibrated continent X in 0..1002 (west -> east) */
  continentX: number;
  /** Calibrated continent Y in 0..668 (north -> south) */
  continentY: number;
  /** Leaflet L.CRS.Simple Y (MAP_CANVAS_HEIGHT - continentY, north-up) */
  lat: number;
  /** Leaflet L.CRS.Simple X (continentX, west-left) */
  lng: number;
  zoneName: string;
  isInstanceEntrance: boolean;
  instanceName?: string;
}

const ZONE_BY_MAP_ID = new Map<number, ClassicZoneDef>(
  CLASSIC_ZONES.map((zone) => [zone.mapId, zone]),
);

const ZONE_BY_NAME = new Map<string, ClassicZoneDef>(
  CLASSIC_ZONES.map((zone) => [zone.name.toLowerCase(), zone]),
);

const INSTANCE_BY_ID = new Map<number, ClassicInstanceDef>(
  CLASSIC_INSTANCES.map((inst) => [inst.instanceId, inst]),
);

const INSTANCE_BY_NAME = new Map<string, ClassicInstanceDef>(
  CLASSIC_INSTANCES.map((inst) => [inst.name.toLowerCase(), inst]),
);

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.min(100, Math.max(0, value));
}

/**
 * Resolves the authentic in-game WoW Classic parchment map URL (`1002 x 668`).
 */
export function getClassicMapImageUrl(areaId: number): string {
  return `https://wow.zamimg.com/images/wow/classic/maps/enus/original/${areaId}.jpg`;
}

/**
 * Resolves a Classic Azeroth zone definition by WoW `uiMapID` or zone name.
 */
export function findClassicZone(
  mapId?: number | null,
  zoneName?: string | null,
): ClassicZoneDef | null {
  if (typeof mapId === "number" && Number.isFinite(mapId)) {
    const byId = ZONE_BY_MAP_ID.get(mapId);
    if (byId) return byId;
  }

  if (zoneName && zoneName.trim().length > 0) {
    const normalized = zoneName.trim().toLowerCase();
    const exact = ZONE_BY_NAME.get(normalized);
    if (exact) return exact;

    for (const [key, zone] of ZONE_BY_NAME.entries()) {
      if (normalized.includes(key) || key.includes(normalized)) {
        return zone;
      }
    }
  }

  return null;
}

/**
 * Projects a zone-local (0..100, 0..100) coordinate onto a 1:1 zone map (`1002 x 668`).
 */
export function projectZoneLocalCoord(
  coordX: number | string | null | undefined,
  coordY: number | string | null | undefined,
): { lat: number; lng: number } {
  const parsedX = typeof coordX === "string" ? Number.parseFloat(coordX) : coordX;
  const parsedY = typeof coordY === "string" ? Number.parseFloat(coordY) : coordY;
  const xPct = clampPercent(typeof parsedX === "number" && Number.isFinite(parsedX) ? parsedX : 50);
  const yPct = clampPercent(typeof parsedY === "number" && Number.isFinite(parsedY) ? parsedY : 50);

  const lng = Number(((xPct / 100) * MAP_CANVAS_WIDTH).toFixed(2));
  const lat = Number((MAP_CANVAS_HEIGHT - (yPct / 100) * MAP_CANVAS_HEIGHT).toFixed(2));
  return { lat, lng };
}

/**
 * Projects a zone-local (0..100, 0..100) coordinate onto its calibrated `1002 x 668` continent canvas.
 */
export function projectZoneCoordToContinent(
  mapId: number | null | undefined,
  coordX: number | string | null | undefined,
  coordY: number | string | null | undefined,
  zoneName?: string | null,
): ProjectedPoint | null {
  const zone = findClassicZone(mapId, zoneName);
  if (!zone) {
    return null;
  }

  const parsedX = typeof coordX === "string" ? Number.parseFloat(coordX) : coordX;
  const parsedY = typeof coordY === "string" ? Number.parseFloat(coordY) : coordY;
  const xPct = clampPercent(typeof parsedX === "number" && Number.isFinite(parsedX) ? parsedX : 50);
  const yPct = clampPercent(typeof parsedY === "number" && Number.isFinite(parsedY) ? parsedY : 50);

  const continentX = Number(
    (zone.bounds.minX + (xPct / 100) * (zone.bounds.maxX - zone.bounds.minX)).toFixed(2),
  );
  const continentY = Number(
    (zone.bounds.minY + (yPct / 100) * (zone.bounds.maxY - zone.bounds.minY)).toFixed(2),
  );

  return {
    continent: zone.continent,
    mapId: zone.mapId,
    wowheadAreaId: zone.wowheadAreaId,
    continentX,
    continentY,
    lat: Number((MAP_CANVAS_HEIGHT - continentY).toFixed(2)),
    lng: continentX,
    zoneName: zone.name,
    isInstanceEntrance: false,
  };
}

/**
 * Resolves a dungeon/raid `instanceId` or name to its overworld entrance marker.
 */
export function projectInstanceToContinent(
  instanceId?: number | null,
  instanceName?: string | null,
): ProjectedPoint | null {
  let inst: ClassicInstanceDef | undefined;

  if (typeof instanceId === "number" && Number.isFinite(instanceId)) {
    inst = INSTANCE_BY_ID.get(instanceId);
  }
  if (!inst && instanceName && instanceName.trim().length > 0) {
    const normalized = instanceName.trim().toLowerCase();
    inst = INSTANCE_BY_NAME.get(normalized);
    if (!inst) {
      for (const [key, candidate] of INSTANCE_BY_NAME.entries()) {
        if (normalized.includes(key) || key.includes(normalized)) {
          inst = candidate;
          break;
        }
      }
    }
  }

  if (!inst) {
    return null;
  }

  const projected = projectZoneCoordToContinent(
    inst.entranceMapId,
    inst.entranceX,
    inst.entranceY,
    inst.entranceZone,
  );
  if (!projected) {
    return null;
  }

  return {
    ...projected,
    isInstanceEntrance: true,
    instanceName: inst.name,
  };
}

/**
 * Unified projection for an event or snapshot row (prioritizing dungeon entrance if inside an instance).
 */
export function projectEventLocation(input: {
  mapId?: number | null;
  coordX?: number | string | null;
  coordY?: number | string | null;
  zoneName?: string | null;
  instanceId?: number | null;
  instanceName?: string | null;
}): ProjectedPoint | null {
  if (input.instanceId !== null && input.instanceId !== undefined) {
    const entrance = projectInstanceToContinent(input.instanceId, input.instanceName);
    if (entrance) {
      return entrance;
    }
  }

  if (
    input.coordX !== null &&
    input.coordX !== undefined &&
    input.coordY !== null &&
    input.coordY !== undefined
  ) {
    const direct = projectZoneCoordToContinent(
      input.mapId,
      input.coordX,
      input.coordY,
      input.zoneName,
    );
    if (direct) {
      return direct;
    }
  }

  if (input.zoneName || input.mapId) {
    const centerFallback = projectZoneCoordToContinent(input.mapId, 50, 50, input.zoneName);
    if (centerFallback) {
      return centerFallback;
    }
  }

  if (input.instanceName) {
    return projectInstanceToContinent(null, input.instanceName);
  }

  return null;
}

export interface LevelBracketMeta {
  key: "1-10" | "11-20" | "21-30" | "31-40" | "41-50" | "51-60";
  label: string;
  color: string;
}

const LEVEL_BRACKETS: LevelBracketMeta[] = [
  { key: "1-10", label: "Levels 1–10", color: "#10B981" },
  { key: "11-20", label: "Levels 11–20", color: "#38BDF8" },
  { key: "21-30", label: "Levels 21–30", color: "#F59E0B" },
  { key: "31-40", label: "Levels 31–40", color: "#8B5CF6" },
  { key: "41-50", label: "Levels 41–50", color: "#FB7185" },
  { key: "51-60", label: "Levels 51–60+", color: "#E5B85C" },
];

export function getLevelBracket(level: number): LevelBracketMeta {
  if (level <= 10) return LEVEL_BRACKETS[0]!;
  if (level <= 20) return LEVEL_BRACKETS[1]!;
  if (level <= 30) return LEVEL_BRACKETS[2]!;
  if (level <= 40) return LEVEL_BRACKETS[3]!;
  if (level <= 50) return LEVEL_BRACKETS[4]!;
  return LEVEL_BRACKETS[5]!;
}

export function getLevelBracketColor(level: number): string {
  return getLevelBracket(level).color;
}

function perpendicularDistance<T extends { x: number; y: number }>(
  point: T,
  lineStart: T,
  lineEnd: T,
): number {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(point.x - lineStart.x, point.y - lineStart.y);
  }
  const num = Math.abs(
    dy * point.x - dx * point.y + lineEnd.x * lineStart.y - lineEnd.y * lineStart.x,
  );
  return num / Math.sqrt(lenSq);
}

/**
 * Pure Douglas-Peucker polyline simplification shared by Leaflet trails and Satori posters.
 * Always preserves the first and last points of the input slice.
 */
export function simplifyTrailPoints<T extends { x: number; y: number }>(
  points: readonly T[],
  epsilon = 0.6,
): T[] {
  if (points.length <= 2) {
    return [...points];
  }

  const first = points[0]!;
  const last = points[points.length - 1]!;
  let maxDist = 0;
  let splitIndex = 0;

  for (let i = 1; i < points.length - 1; i += 1) {
    const dist = perpendicularDistance(points[i]!, first, last);
    if (dist > maxDist) {
      maxDist = dist;
      splitIndex = i;
    }
  }

  if (maxDist > epsilon && splitIndex > 0) {
    const left = simplifyTrailPoints(points.slice(0, splitIndex + 1), epsilon);
    const right = simplifyTrailPoints(points.slice(splitIndex), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  return [first, last];
}
