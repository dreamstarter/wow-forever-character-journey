import type { ChronicleEventDto } from "./types";

export type StoryFeedFilterKey =
  | "all"
  | "LEVEL_UP"
  | "BOSS_KILL"
  | "SCREENSHOTS"
  | "DEATH"
  | "CLOSE_CALL"
  | "LOOT"
  | "DUNGEONS"
  | "QUEST_TURN_IN";

/** 1 gold = 10,000 copper. Coin deltas strictly smaller than 1g are hidden by default. */
export const SMALL_MONEY_DELTA_THRESHOLD_COPPER = 10_000;

/**
 * Returns true when an event is a `MONEY_DELTA` whose absolute change is under 1g (10,000c).
 */
export function isSmallMoneyDeltaEvent(ev: ChronicleEventDto): boolean {
  if (ev.eventType !== "MONEY_DELTA") {
    return false;
  }
  const rawDelta = ev.payload?.deltaCopper;
  const deltaCopper =
    typeof rawDelta === "number" && Number.isFinite(rawDelta) ? rawDelta : 0;
  return Math.abs(deltaCopper) < SMALL_MONEY_DELTA_THRESHOLD_COPPER;
}

/**
 * Filters Chronicle events for the Milestone Story Feed, optionally suppressing `< 1g`
 * `MONEY_DELTA` noise in `"all"` view while keeping every event intact for analytics.
 */
export function filterStoryFeedEvents(
  events: ChronicleEventDto[],
  options: {
    filter: StoryFeedFilterKey;
    showSmallMoneyDeltas: boolean;
    screenshotEventIds: ReadonlySet<string>;
  },
): {
  filteredEvents: ChronicleEventDto[];
  smallMoneyTotalCount: number;
  hiddenSmallMoneyCount: number;
} {
  let smallMoneyTotalCount = 0;
  let hiddenSmallMoneyCount = 0;
  const filteredEvents: ChronicleEventDto[] = [];

  for (const ev of events) {
    const isSmallMoney = isSmallMoneyDeltaEvent(ev);
    if (isSmallMoney) {
      smallMoneyTotalCount += 1;
    }

    if (options.filter === "all") {
      if (isSmallMoney && !options.showSmallMoneyDeltas) {
        hiddenSmallMoneyCount += 1;
        continue;
      }
      filteredEvents.push(ev);
      continue;
    }

    if (options.filter === "SCREENSHOTS") {
      if (options.screenshotEventIds.has(ev.id)) {
        filteredEvents.push(ev);
      }
      continue;
    }

    if (options.filter === "DUNGEONS") {
      if (
        ev.instanceId !== null ||
        Boolean(ev.instanceName) ||
        ev.eventType === "BOSS_KILL" ||
        ev.eventType === "BOSS_WIPE" ||
        ev.eventType === "INSTANCE_SPLIT"
      ) {
        filteredEvents.push(ev);
      }
      continue;
    }

    if (options.filter === "LOOT") {
      if (ev.eventType === "LOOT" || ev.eventType === "RARE_DROP") {
        filteredEvents.push(ev);
      }
      continue;
    }

    if (options.filter === "QUEST_TURN_IN") {
      if (ev.eventType === "QUEST_TURN_IN" || ev.eventType === "QUEST_MILESTONE") {
        filteredEvents.push(ev);
      }
      continue;
    }

    if (ev.eventType === options.filter) {
      filteredEvents.push(ev);
    }
  }

  return {
    filteredEvents,
    smallMoneyTotalCount,
    hiddenSmallMoneyCount,
  };
}
