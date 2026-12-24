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
});
