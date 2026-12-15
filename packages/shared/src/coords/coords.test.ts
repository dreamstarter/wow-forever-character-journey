import { describe, expect, it } from "vitest";
import {
  CLASSIC_INSTANCES,
  CLASSIC_ZONES,
  getLevelBracket,
  getLevelBracketColor,
  projectEventLocation,
  projectInstanceToContinent,
  projectZoneCoordToContinent,
} from "./index";

describe("Azeroth coordinate projection", () => {
  it("projects Elwynn Forest and Stormwind Gates onto Eastern Kingdoms", () => {
    const point = projectZoneCoordToContinent(1429, 25, 42, "Elwynn Forest");
    expect(point).not.toBeNull();
    expect(point?.continent).toBe("eastern_kingdoms");
    expect(point?.continentX).toBeGreaterThan(325);
    expect(point?.continentX).toBeLessThan(500);
    expect(point?.lat).toBeCloseTo(1000 - (point?.continentY ?? 0), 2);
  });

  it("projects Barrens Crossroads and Feralas landmarks onto Kalimdor", () => {
    const crossroads = projectZoneCoordToContinent(1413, 51.5, 30.4);
    expect(crossroads?.continent).toBe("kalimdor");
    expect(crossroads?.zoneName).toBe("The Barrens");

    const feralas = projectZoneCoordToContinent(1444, 48.2, 50.0);
    expect(feralas?.continent).toBe("kalimdor");
    expect(feralas?.zoneName).toBe("Feralas");
  });

  it("clamps out-of-range zone coordinates to [0, 100]", () => {
    const min = projectZoneCoordToContinent(1434, -20, -10);
    const max = projectZoneCoordToContinent(1434, 150, 180);
    expect(min?.continentX).toBe(315);
    expect(min?.continentY).toBe(880);
    expect(max?.continentX).toBe(510);
    expect(max?.continentY).toBe(985);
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

  it("covers all expected Classic open-world zones and instances", () => {
    expect(CLASSIC_ZONES.length).toBeGreaterThanOrEqual(45);
    expect(CLASSIC_INSTANCES.length).toBeGreaterThanOrEqual(24);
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
});
