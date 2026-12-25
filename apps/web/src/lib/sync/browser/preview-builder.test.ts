import { describe, expect, it } from "vitest";
import { buildPreviewFromScan } from "./preview-builder";

const SAMPLE_LUA = `
HearthAndTrailDB = {
  ["schemaVersion"] = 2,
  ["characters"] = {
    ["US:Arthas-Menethil"] = {
      ["meta"] = {
        ["region"] = "us",
        ["firstName"] = "Arthas",
        ["surname"] = "Menethil",
        ["slug"] = "arthas-menethil",
        ["ruleset"] = "Hardcore",
        ["isHardcore"] = true,
        ["classFile"] = "PALADIN",
        ["raceFile"] = "Human",
        ["faction"] = "Alliance",
        ["lastKnownPlayedSeconds"] = 4000,
      },
      ["events"] = {
        {
          ["seq"] = 1,
          ["type"] = "LEVEL_UP",
          ["ts"] = 1730000100,
          ["level"] = 12,
          ["played"] = 3600,
          ["money"] = 5000,
          ["zone"] = "Westfall",
        },
        {
          ["seq"] = 2,
          ["type"] = "BOSS_KILL",
          ["ts"] = 1730000500,
          ["level"] = 15,
          ["played"] = 4000,
          ["money"] = 8000,
          ["zone"] = "The Deadmines",
          ["screenshotRequestedAt"] = 1730000500,
        },
      },
      ["snapshots"] = {
        {
          ["seq"] = 1,
          ["ts"] = 1730000500,
          ["reason"] = "LEVEL_UP",
          ["level"] = 15,
          ["played"] = 4000,
          ["money"] = 8000,
          ["zone"] = "The Deadmines",
          ["equipment"] = {},
        },
      },
    },
  },
}
`;

describe("buildPreviewFromScan", () => {
  it("flags empty-file guard when no Lua files are provided", () => {
    const result = buildPreviewFromScan("drag_drop", "Drop", [], [], []);
    expect(result.emptyFileDetected).toBe(true);
    expect(result.characters).toHaveLength(0);
    expect(result.batches).toHaveLength(0);
  });

  it("flags empty-file guard and warning on whitespace-only Lua content", () => {
    const result = buildPreviewFromScan(
      "browser_fsa",
      "_forever_",
      [{ accountName: "ACC1", filename: "HearthAndTrail.lua", text: "   \n " }],
      [],
      [],
    );
    expect(result.emptyFileDetected).toBe(true);
    expect(result.parseWarnings[0]).toContain("is empty");
  });

  it("parses character preview, matches screenshots, and warns on partial history", () => {
    const screenshotTimestamp = new Date(1730000502 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    const filename = `WoWScrnShot_${pad(screenshotTimestamp.getMonth() + 1)}${pad(screenshotTimestamp.getDate())}${String(screenshotTimestamp.getFullYear()).slice(-2)}_${pad(screenshotTimestamp.getHours())}${pad(screenshotTimestamp.getMinutes())}${pad(screenshotTimestamp.getSeconds())}.jpg`;

    const result = buildPreviewFromScan(
      "browser_fsa",
      "_forever_",
      [{ accountName: "DREAMSTARTER", filename: "HearthAndTrail.lua", text: SAMPLE_LUA }],
      [
        {
          filename,
          file: new File(["img"], filename, { type: "image/jpeg" }),
          lastModifiedMs: 1730000502 * 1000,
        },
      ],
      [{ region: "us", slug: "arthas-menethil", counts: { events: 10 } }],
    );

    expect(result.emptyFileDetected).toBe(false);
    expect(result.partialHistoryDetected).toBe(true);
    expect(result.characters).toHaveLength(1);
    expect(result.characters[0]).toMatchObject({
      accountName: "DREAMSTARTER",
      firstName: "Arthas",
      surname: "Menethil",
      isHardcore: true,
      highestLevel: 15,
      eventsCount: 2,
      snapshotsCount: 1,
      matchedScreenshotsCount: 1,
    });
    expect(result.parseWarnings.some((w) => w.includes("already stored in cloud"))).toBe(
      true,
    );
    expect(result.batches.length).toBeGreaterThan(0);
  });

  it("throws LuaParseError on malformed Lua syntax so callers can surface scanError", () => {
    expect(() =>
      buildPreviewFromScan(
        "drag_drop",
        "Drop",
        [{ accountName: "ACC", filename: "HearthAndTrail.lua", text: "not valid lua {{{{" }],
        [],
        [],
      ),
    ).toThrow(/Expected '='/);
  });
});
