import { describe, expect, it } from "vitest";
import {
  CLASSIC_CONTINENT_AREA_IDS,
  CLASSIC_INSTANCES,
  CLASSIC_ZONES,
  getClassicMapImageUrl,
  getLevelBracket,
  getLevelBracketColor,
  MAP_CANVAS_HEIGHT,
  MAP_CANVAS_WIDTH,
  projectEventLocation,
  projectInstanceToContinent,
  projectZoneCoordToContinent,
  projectZoneLocalCoord,
  simplifyTrailPoints,
} from "./index";

describe("Azeroth 1002x668 coordinate projection", () => {
  it("uses WoW Classic 1002x668 canvas dimensions and continent area IDs", () => {
    expect(MAP_CANVAS_WIDTH).toBe(1002);
    expect(MAP_CANVAS_HEIGHT).toBe(668);
    expect(CLASSIC_CONTINENT_AREA_IDS).toEqual({
      azeroth: -1,
      eastern_kingdoms: -3,
      kalimdor: -6,
    });
    expect(getClassicMapImageUrl(357)).toBe(
      "https://wow.zamimg.com/images/wow/classic/maps/enus/original/357.jpg",
    );
  });

  it("projects Elwynn Forest and Stormwind Gates onto Eastern Kingdoms 1002x668 canvas", () => {
    const point = projectZoneCoordToContinent(1429, 25, 42, "Elwynn Forest");
    expect(point).not.toBeNull();
    expect(point?.continent).toBe("eastern_kingdoms");
    expect(point?.wowheadAreaId).toBe(12);
    expect(point?.continentX).toBeGreaterThan(416);
    expect(point?.continentX).toBeLessThan(504);
    expect(point?.lat).toBeCloseTo(MAP_CANVAS_HEIGHT - (point?.continentY ?? 0), 2);
  });

  it("projects Barrens Crossroads and Feralas landmarks onto Kalimdor", () => {
    const crossroads = projectZoneCoordToContinent(1413, 51.5, 30.4);
    expect(crossroads?.continent).toBe("kalimdor");
    expect(crossroads?.zoneName).toBe("The Barrens");
    expect(crossroads?.wowheadAreaId).toBe(17);

    const feralas = projectZoneCoordToContinent(1444, 49.5, 50.1);
    expect(feralas?.continent).toBe("kalimdor");
    expect(feralas?.zoneName).toBe("Feralas");
    expect(feralas?.wowheadAreaId).toBe(357);
  });

  it("projects 1:1 zone-local coordinates cleanly across the 1002x668 frame", () => {
    const pt = projectZoneLocalCoord(49.5, 50.1);
    expect(pt.lng).toBeCloseTo(495.99, 1);
    expect(pt.lat).toBeCloseTo(333.33, 1);
  });

  it("clamps out-of-range zone coordinates to [0, 100]", () => {
    const min = projectZoneCoordToContinent(1434, -20, -10);
    const max = projectZoneCoordToContinent(1434, 150, 180);
    expect(min?.continentX).toBe(432);
    expect(min?.continentY).toBe(530);
    expect(max?.continentX).toBe(524);
    expect(max?.continentY).toBe(632);
  });

  it("resolves dungeon entrances for The Deadmines and Wailing Caverns", () => {
    const deadmines = projectInstanceToContinent(36, "The Deadmines");
    expect(deadmines).not.toBeNull();
    expect(deadmines?.continent).toBe("eastern_kingdoms");
    expect(deadmines?.isInstanceEntrance).toBe(true);
    expect(deadmines?.zoneName).toBe("Westfall");

    const wc = projectInstanceToContinent(43);
    expect(wc?.continent).toBe("kalimdor");
    expect(wc?.zoneName).toBe("The Barrens");
  });

  it("falls back cleanly to zoneName or instance entrance in projectEventLocation", () => {
    const byName = projectEventLocation({
      zoneName: "Stranglethorn Vale",
      coordX: "27.50",
      coordY: "76.80",
    });
    expect(byName?.continent).toBe("eastern_kingdoms");
    expect(byName?.zoneName).toBe("Stranglethorn Vale");

    const insideDungeon = projectEventLocation({
      instanceId: 189,
      instanceName: "Scarlet Monastery",
    });
    expect(insideDungeon?.continent).toBe("eastern_kingdoms");
    expect(insideDungeon?.isInstanceEntrance).toBe(true);
  });

  it("covers all 46 Classic zones with positive wowheadAreaIds and 26 instances", () => {
    expect(CLASSIC_ZONES).toHaveLength(46);
    for (const z of CLASSIC_ZONES) {
      expect(z.wowheadAreaId).toBeGreaterThan(0);
    }
    expect(CLASSIC_INSTANCES.length).toBeGreaterThanOrEqual(26);
  });

  it("returns distinct level-bracket colors from 1 to 60+", () => {
    expect(getLevelBracket(1).key).toBe("1-10");
    expect(getLevelBracket(15).key).toBe("11-20");
    expect(getLevelBracket(28).key).toBe("21-30");
    expect(getLevelBracket(34).key).toBe("31-40");
    expect(getLevelBracket(49).key).toBe("41-50");
    expect(getLevelBracket(60).key).toBe("51-60");
    expect(getLevelBracketColor(51)).toBe("#E5B85C");
  });

  it("simplifies collinear trail points with Douglas-Peucker while preserving sharp corners", () => {
    expect(simplifyTrailPoints([], 0.5)).toEqual([]);
    const two = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ];
    expect(simplifyTrailPoints(two, 0.5)).toEqual(two);

    const collinear = [
      { x: 0, y: 0 },
      { x: 5, y: 0.1 },
      { x: 10, y: 0 },
      { x: 15, y: -0.1 },
      { x: 20, y: 0 },
    ];
    expect(simplifyTrailPoints(collinear, 0.5)).toEqual([
      { x: 0, y: 0 },
      { x: 20, y: 0 },
    ]);

    const corner = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 10 },
    ];
    expect(simplifyTrailPoints(corner, 0.5)).toEqual(corner);
  });
});
