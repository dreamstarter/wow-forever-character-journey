import { describe, expect, it } from "vitest";
import {
  correlateScreenshotsToEvents,
  parseWowScreenshotFilename,
} from "./correlate";

function localEpoch(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): number {
  return Math.floor(
    new Date(year, month - 1, day, hour, minute, second).getTime() / 1000,
  );
}

describe("parseWowScreenshotFilename", () => {
  it("parses valid WoWScrnShot filenames across supported extensions case-insensitively", () => {
    const jpg = parseWowScreenshotFilename("WoWScrnShot_121426_194120.jpg");
    expect(jpg.matched).toBe(true);
    if (jpg.matched) {
      expect(jpg.extension).toBe("jpg");
      expect(jpg.localDate.getFullYear()).toBe(2026);
      expect(jpg.localDate.getMonth()).toBe(11);
      expect(jpg.localDate.getDate()).toBe(14);
      expect(jpg.localDate.getHours()).toBe(19);
      expect(jpg.localDate.getMinutes()).toBe(41);
      expect(jpg.localDate.getSeconds()).toBe(20);
      expect(jpg.epochSeconds).toBe(localEpoch(2026, 12, 14, 19, 41, 20));
    }

    const png = parseWowScreenshotFilename(
      "Screenshots\\WoWScrnShot_010526_080910.PNG",
    );
    expect(png.matched).toBe(true);
    if (png.matched) {
      expect(png.extension).toBe("png");
      expect(png.epochSeconds).toBe(localEpoch(2026, 1, 5, 8, 9, 10));
    }

    const tga = parseWowScreenshotFilename(
      "_forever_/Screenshots/WoWScrnShot_070426_235959.TgA",
    );
    expect(tga.matched).toBe(true);
    if (tga.matched) {
      expect(tga.extension).toBe("tga");
    }
  });

  it("rejects invalid filenames and invalid calendar dates", () => {
    expect(parseWowScreenshotFilename("random_image.jpg")).toEqual({
      matched: false,
    });
    expect(parseWowScreenshotFilename("WoWScrnShot_121426_194120.webp")).toEqual({
      matched: false,
    });
    // Month 13
    expect(parseWowScreenshotFilename("WoWScrnShot_131426_194120.jpg")).toEqual({
      matched: false,
    });
    // Feb 30 rollover
    expect(parseWowScreenshotFilename("WoWScrnShot_023026_120000.jpg")).toEqual({
      matched: false,
    });
    // Hour 24
    expect(parseWowScreenshotFilename("WoWScrnShot_121426_240000.jpg")).toEqual({
      matched: false,
    });
  });
});

describe("correlateScreenshotsToEvents", () => {
  it("matches exact timestamps and enforces ±5s window boundaries", () => {
    const baseTs = localEpoch(2026, 12, 14, 19, 41, 20);
    const files = [
      { id: "exact", filename: "WoWScrnShot_121426_194120.jpg" },
      { id: "edge-5s", filename: "WoWScrnShot_121426_194125.jpg" },
      { id: "outside-6s", filename: "WoWScrnShot_121426_194126.jpg" },
    ];
    const events = [
      { id: "ev-1", type: "LEVEL_UP", ts: baseTs, screenshotRequestedAt: baseTs },
      {
        id: "ev-2",
        type: "DEATH",
        ts: baseTs + 100,
        screenshotRequestedAt: baseTs + 100,
      },
    ];

    const res1 = correlateScreenshotsToEvents([files[0]!], [events[0]!]);
    expect(res1.matched).toHaveLength(1);
    expect(res1.matched[0]?.deltaSeconds).toBe(0);
    expect(res1.unmatched).toHaveLength(0);

    // 5s matches
    const res5 = correlateScreenshotsToEvents([files[1]!], [events[0]!]);
    expect(res5.matched).toHaveLength(1);
    expect(res5.matched[0]?.deltaSeconds).toBe(5);

    // 6s does not match
    const res6 = correlateScreenshotsToEvents([files[2]!], [events[0]!]);
    expect(res6.matched).toHaveLength(0);
    expect(res6.unmatched).toEqual([
      { file: files[2]!, capturedAtSeconds: baseTs + 6 },
    ]);
  });

  it("prefers events with explicit screenshotRequestedAt over ts on equal delta", () => {
    const shotTs = localEpoch(2026, 12, 14, 19, 41, 20);
    const files = [{ id: "f1", filename: "WoWScrnShot_121426_194120.jpg" }];
    const events = [
      { id: "zone-only-ts", type: "ZONE_CHANGE", ts: shotTs },
      {
        id: "ding-requested",
        type: "LEVEL_UP",
        ts: shotTs - 1,
        screenshotRequestedAt: shotTs,
      },
    ];

    const result = correlateScreenshotsToEvents(files, events);
    expect(result.matched).toHaveLength(1);
    expect(result.matched[0]?.event.id).toBe("ding-requested");
  });

  it("performs 1-to-1 greedy closest assignment when 2 files and 2 events are close", () => {
    const t0 = localEpoch(2026, 12, 14, 19, 41, 20);
    const files = [
      { id: "f-a", filename: "WoWScrnShot_121426_194121.jpg" }, // t0 + 1
      { id: "f-b", filename: "WoWScrnShot_121426_194122.jpg" }, // t0 + 2
    ];
    const events = [
      { id: "ev-early", type: "LEVEL_UP", ts: t0, screenshotRequestedAt: t0 }, // t0
      {
        id: "ev-exact-b",
        type: "DEATH",
        ts: t0 + 2,
        screenshotRequestedAt: t0 + 2,
      }, // t0 + 2
    ];

    const result = correlateScreenshotsToEvents(files, events);
    expect(result.matched).toHaveLength(2);
    expect(result.unmatched).toHaveLength(0);

    // f-b matches ev-exact-b with delta=0 first, leaving f-a to match ev-early with delta=1
    const matchForA = result.matched.find((m) => m.file.id === "f-a");
    const matchForB = result.matched.find((m) => m.file.id === "f-b");
    expect(matchForB?.event.id).toBe("ev-exact-b");
    expect(matchForB?.deltaSeconds).toBe(0);
    expect(matchForA?.event.id).toBe("ev-early");
    expect(matchForA?.deltaSeconds).toBe(1);
  });

  it("falls back to lastModifiedMs when filename is non-standard and keeps un-timestamped files unmatched", () => {
    const ts = localEpoch(2026, 12, 14, 19, 41, 20);
    const files = [
      {
        id: "renamed",
        filename: "boss-kill.png",
        lastModifiedMs: (ts + 2) * 1000,
      },
      {
        id: "no-ts",
        filename: "mystery.png",
      },
    ];
    const events = [
      { id: "ev-1", type: "LOOT", ts, screenshotRequestedAt: ts },
    ];

    const result = correlateScreenshotsToEvents(files, events);
    expect(result.matched).toHaveLength(1);
    expect(result.matched[0]?.file.id).toBe("renamed");
    expect(result.matched[0]?.deltaSeconds).toBe(2);
    expect(result.matched[0]?.capturedAtSeconds).toBe(ts + 2);

    expect(result.unmatched).toEqual([
      { file: files[1]!, capturedAtSeconds: null },
    ]);
  });

  it("prioritizes deterministic screenshotHint basename matching even outside the timestamp window", () => {
    const baseTs = localEpoch(2026, 12, 14, 19, 41, 20);
    const files = [
      { id: "hinted", filename: "Screenshots/WoWScrnShot_121426_214120.jpg" }, // +2h timezone drift
    ];
    const events = [
      {
        id: "ev-boss",
        type: "BOSS_KILL",
        ts: baseTs,
        screenshotRequestedAt: baseTs,
        screenshotHint: "WoWScrnShot_121426_214120.jpg",
      },
    ];

    const result = correlateScreenshotsToEvents(files, events, 5);
    expect(result.matched).toHaveLength(1);
    expect(result.matched[0]?.event.id).toBe("ev-boss");
    expect(result.matched[0]?.deltaSeconds).toBe(0);
    expect(result.unmatched).toHaveLength(0);
  });
});
