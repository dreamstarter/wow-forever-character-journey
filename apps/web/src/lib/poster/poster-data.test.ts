import { describe, expect, it } from "vitest";
import { MOCK_LEVEL_60_CHRONICLE } from "@hearth-and-trail/shared/export-codec";
import { buildWorkspaceFromImportPayload } from "@/lib/chronicle/import-adapter";
import { buildJourneyPosterData } from "./poster-data";

describe("buildJourneyPosterData", () => {
  it("extracts route stops, top allies, bosses, iconic loot, and death counts", () => {
    const workspace = buildWorkspaceFromImportPayload(MOCK_LEVEL_60_CHRONICLE, {
      importId: "test",
      sharePath: "/c/i/test",
    });
    const data = buildJourneyPosterData(workspace);

    expect(data.characterName).toBe("Aldric Stormwind");
    expect(data.level).toBe(60);
    expect(data.totalDeaths).toBe(2);
    expect(data.totalBossKills).toBe(2);
    expect(data.routeStops.length).toBeGreaterThanOrEqual(5);
    expect(data.topBosses.map((b) => b.name)).toContain("Ragnaros");
    expect(data.topAllies[0]?.count).toBeGreaterThanOrEqual(2);
    expect(data.iconicLoot[0]?.name).toBe("Eye of Sulfuras");
  });

  it("extracts Wave 4A trail SVG segments and close-call callouts", () => {
    const workspace = buildWorkspaceFromImportPayload(MOCK_LEVEL_60_CHRONICLE, {
      importId: "test-4a",
      sharePath: "/c/i/test-4a",
    });
    workspace.breadcrumbs = [
      { mapId: 1429, x: 25, y: 40, recordedAt: "2026-12-25T01:00:00.000Z", level: 5 },
      { mapId: 1429, x: 45, y: 55, recordedAt: "2026-12-25T01:01:00.000Z", level: 6 },
      { mapId: 1429, x: 70, y: 60, recordedAt: "2026-12-25T01:02:00.000Z", level: 7 },
    ];
    workspace.events.push({
      id: "cc-poster-1",
      eventHash: "cc-hash-1",
      eventType: "CLOSE_CALL",
      occurredAt: "2026-12-25T01:03:00.000Z",
      level: 7,
      playedSeconds: 3600,
      moneyCopper: 500,
      mapId: 1429,
      coordX: 70,
      coordY: 60,
      zoneName: "Elwynn Forest",
      subzoneName: null,
      instanceId: null,
      instanceName: null,
      payload: { hp: 12, maxHp: 200, hpPct: 6.0, targetName: "Hogger" },
      note: null,
    });

    const data = buildJourneyPosterData(workspace);
    expect(data.closeCallCount).toBe(1);
    expect(data.lowestCloseCallHpPct).toBe(6);
    expect(data.trailPointCount).toBe(3);
    expect(data.trailSvgSegments.length).toBeGreaterThanOrEqual(1);
    expect(data.trailSvgSegments[0]?.d.startsWith("M")).toBe(true);
  });
});
