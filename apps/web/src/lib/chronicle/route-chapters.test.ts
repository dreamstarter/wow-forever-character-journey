import { describe, expect, it } from "vitest";
import { buildRouteChapters } from "./route-chapters";
import type { ChronicleEventDto, ChronicleScreenshotDto } from "./types";

function makeEvent(
  id: string,
  overrides: Partial<ChronicleEventDto>,
): ChronicleEventDto {
  return {
    id,
    eventHash: `hash-${id}`,
    eventType: "QUEST_TURN_IN",
    occurredAt: "2026-12-10T10:00:00Z",
    level: 20,
    playedSeconds: 36_000,
    moneyCopper: 50_000,
    mapId: 1440,
    coordX: 45.2,
    coordY: 51.8,
    zoneName: "Ashenvale",
    subzoneName: null,
    instanceId: null,
    instanceName: null,
    payload: {},
    note: null,
    ...overrides,
  };
}

describe("buildRouteChapters", () => {
  it("groups open-world zones and dungeon visits into distinct narrative chapters with rewards & screenshots", () => {
    const events: ChronicleEventDto[] = [
      makeEvent("e1", {
        eventType: "QUEST_TURN_IN",
        occurredAt: "2026-12-10T10:00:00Z",
        level: 22,
        playedSeconds: 40_000,
        zoneName: "Ashenvale",
        coordX: null,
        coordY: null,
        payload: { questId: 101, questTitle: "The Tower of Althalaxx", xpReward: 1850, moneyReward: 1500 },
      }),
      makeEvent("e2", {
        eventType: "LEVEL_UP",
        occurredAt: "2026-12-10T10:30:00Z",
        level: 23,
        playedSeconds: 41_800, // +1800s = 30m
        zoneName: "Ashenvale",
        coordX: 38.4,
        coordY: 22.1,
      }),
      makeEvent("e3", {
        eventType: "ZONE_CHANGE",
        occurredAt: "2026-12-10T11:00:00Z",
        level: 23,
        playedSeconds: 42_000,
        zoneName: "Blackfathom Deeps",
        instanceId: 48,
        instanceName: "Blackfathom Deeps",
      }),
      makeEvent("e4", {
        eventType: "LOOT",
        occurredAt: "2026-12-10T11:38:00Z",
        level: 23,
        playedSeconds: 44_280, // +2280s = 38m
        zoneName: "Blackfathom Deeps",
        instanceId: 48,
        instanceName: "Blackfathom Deeps",
        payload: { itemId: 6907, itemName: "Strike of the Hydra" },
      }),
      makeEvent("e5", {
        eventType: "DEATH",
        occurredAt: "2026-12-10T11:45:00Z",
        level: 23,
        playedSeconds: 44_700, // +2700s = 45m total in dungeon
        zoneName: "Blackfathom Deeps",
        instanceId: 48,
        instanceName: "Blackfathom Deeps",
        payload: { killerName: "Aku'mai" },
      }),
      makeEvent("e6", {
        eventType: "QUEST_TURN_IN",
        occurredAt: "2026-12-10T12:10:00Z",
        level: 24,
        playedSeconds: 45_900,
        zoneName: "Ashenvale",
        payload: { questId: 102, questTitle: "Amongst the Ruins", xpReward: 2400, moneyReward: 3200 },
      }),
    ];

    const screenshots: ChronicleScreenshotDto[] = [
      {
        id: "shot-1",
        eventId: "e2",
        originalFilename: "WoWScrnShot_121026_103000.jpg",
        capturedAt: "2026-12-10T10:30:02Z",
        width: 1920,
        height: 1080,
        caption: "Ding 23",
        signedUrl: "https://example.com/shot1.webp",
      },
    ];

    const chapters = buildRouteChapters(events, screenshots);
    expect(chapters).toHaveLength(3);

    expect(chapters[0]).toMatchObject({
      kind: "zone",
      title: "Ashenvale",
      levelRange: { min: 22, max: 23 },
      durationMinutes: 30,
      durationSource: "played",
      questCount: 1,
      totalQuestXp: 1850,
      totalQuestMoneyCopper: 1500,
      levelUps: [23],
      deathCount: 0,
      anchorEventId: "e2", // skipped e1 without coords
    });
    expect(chapters[0]?.screenshots).toHaveLength(1);

    expect(chapters[1]).toMatchObject({
      kind: "dungeon",
      title: "Blackfathom Deeps",
      durationMinutes: 45,
      durationSource: "played",
      lootCount: 1,
      deathCount: 1,
    });

    expect(chapters[2]).toMatchObject({
      kind: "zone",
      title: "Ashenvale",
      questCount: 1,
      totalQuestXp: 2400,
      totalQuestMoneyCopper: 3200,
      durationSource: "none",
    });
  });

  it("splits separate dungeon runs > 4h apart and falls back to bounded wall-clock when /played is missing", () => {
    const events: ChronicleEventDto[] = [
      makeEvent("d1", {
        eventType: "ZONE_CHANGE",
        occurredAt: "2026-12-10T10:00:00Z",
        playedSeconds: null,
        zoneName: "The Stockade",
        instanceId: 34,
        instanceName: "The Stockade",
      }),
      makeEvent("d2", {
        eventType: "LOOT",
        occurredAt: "2026-12-10T10:25:00Z",
        playedSeconds: null,
        zoneName: "The Stockade",
        instanceId: 34,
        instanceName: "The Stockade",
      }),
      makeEvent("d3", {
        eventType: "ZONE_CHANGE",
        occurredAt: "2026-12-10T16:00:00Z", // 5h35m later
        playedSeconds: null,
        zoneName: "The Stockade",
        instanceId: 34,
        instanceName: "The Stockade",
      }),
    ];

    const chapters = buildRouteChapters(events, []);
    expect(chapters).toHaveLength(2);
    expect(chapters[0]?.durationMinutes).toBe(25);
    expect(chapters[0]?.durationSource).toBe("wall_clock");
    expect(chapters[1]?.events).toHaveLength(1);
  });
});
