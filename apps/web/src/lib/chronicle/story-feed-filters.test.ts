import { describe, expect, it } from "vitest";
import {
  SMALL_MONEY_DELTA_THRESHOLD_COPPER,
  filterStoryFeedEvents,
  isSmallMoneyDeltaEvent,
} from "./story-feed-filters";
import type { ChronicleEventDto } from "./types";

function makeEvent(
  id: string,
  eventType: string,
  overrides: Partial<ChronicleEventDto> = {},
): ChronicleEventDto {
  return {
    id,
    eventHash: `hash-${id}`,
    eventType,
    occurredAt: "2026-12-14T20:00:00.000Z",
    level: 51,
    playedSeconds: 1000,
    moneyCopper: 50000,
    mapId: 1444,
    coordX: 50,
    coordY: 50,
    zoneName: "Feralas",
    subzoneName: null,
    instanceId: null,
    instanceName: null,
    payload: {},
    note: null,
    ...overrides,
  };
}

describe("story-feed-filters", () => {
  it("identifies < 1g (10,000c) MONEY_DELTA micro-deltas accurately", () => {
    expect(SMALL_MONEY_DELTA_THRESHOLD_COPPER).toBe(10_000);
    expect(isSmallMoneyDeltaEvent(makeEvent("m1", "MONEY_DELTA", { payload: { deltaCopper: 512 } }))).toBe(true);
    expect(isSmallMoneyDeltaEvent(makeEvent("m2", "MONEY_DELTA", { payload: { deltaCopper: -9999 } }))).toBe(true);
    expect(isSmallMoneyDeltaEvent(makeEvent("m3", "MONEY_DELTA", { payload: {} }))).toBe(true);
    expect(isSmallMoneyDeltaEvent(makeEvent("m4", "MONEY_DELTA", { payload: { deltaCopper: 10_000 } }))).toBe(false);
    expect(isSmallMoneyDeltaEvent(makeEvent("m5", "MONEY_DELTA", { payload: { deltaCopper: -25_000 } }))).toBe(false);
    expect(isSmallMoneyDeltaEvent(makeEvent("l1", "LOOT", { payload: { deltaCopper: 100 } }))).toBe(false);
  });

  it("hides < 1g MONEY_DELTA events by default while preserving >= 1g swings and toggle recovery", () => {
    const events = [
      makeEvent("e1", "LOGIN"),
      makeEvent("m-small-1", "MONEY_DELTA", { payload: { deltaCopper: 215 } }),
      makeEvent("m-small-2", "MONEY_DELTA", { payload: { deltaCopper: -480 } }),
      makeEvent("m-big", "MONEY_DELTA", { payload: { deltaCopper: 14_500 } }),
      makeEvent("q1", "QUEST_TURN_IN", { payload: { questId: 2879, questTitle: "The Stave of Equinex" } }),
      makeEvent("d1", "ZONE_CHANGE", { instanceId: 349, instanceName: "Maraudon" }),
    ];

    const screenshotIds = new Set(["e1"]);

    const defaultResult = filterStoryFeedEvents(events, {
      filter: "all",
      showSmallMoneyDeltas: false,
      screenshotEventIds: screenshotIds,
    });

    expect(defaultResult.smallMoneyTotalCount).toBe(2);
    expect(defaultResult.hiddenSmallMoneyCount).toBe(2);
    expect(defaultResult.filteredEvents.map((e) => e.id)).toEqual([
      "e1",
      "m-big",
      "q1",
      "d1",
    ]);

    const expandedResult = filterStoryFeedEvents(events, {
      filter: "all",
      showSmallMoneyDeltas: true,
      screenshotEventIds: screenshotIds,
    });
    expect(expandedResult.hiddenSmallMoneyCount).toBe(0);
    expect(expandedResult.filteredEvents).toHaveLength(6);

    const questResult = filterStoryFeedEvents(events, {
      filter: "QUEST_TURN_IN",
      showSmallMoneyDeltas: false,
      screenshotEventIds: screenshotIds,
    });
    expect(questResult.filteredEvents.map((e) => e.id)).toEqual(["q1"]);

    const dungeonResult = filterStoryFeedEvents(events, {
      filter: "DUNGEONS",
      showSmallMoneyDeltas: false,
      screenshotEventIds: screenshotIds,
    });
    expect(dungeonResult.filteredEvents.map((e) => e.id)).toEqual(["d1"]);

    const shotResult = filterStoryFeedEvents(events, {
      filter: "SCREENSHOTS",
      showSmallMoneyDeltas: false,
      screenshotEventIds: screenshotIds,
    });
    expect(shotResult.filteredEvents.map((e) => e.id)).toEqual(["e1"]);
  });
});
