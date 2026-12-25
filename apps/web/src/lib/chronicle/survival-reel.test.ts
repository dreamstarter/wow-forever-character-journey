import { describe, expect, it } from "vitest";
import type { ChronicleEventDto } from "./types";
import { computeSurvivalLuckIndex, extractCloseCallEntries } from "./survival-reel";

function makeEvent(overrides: Partial<ChronicleEventDto>): ChronicleEventDto {
  return {
    id: overrides.id ?? "ev-1",
    eventHash: overrides.eventHash ?? "hash-1",
    eventType: overrides.eventType ?? "CLOSE_CALL",
    occurredAt: overrides.occurredAt ?? "2026-12-25T05:00:00.000Z",
    level: overrides.level ?? 24,
    playedSeconds: overrides.playedSeconds ?? 36000,
    moneyCopper: overrides.moneyCopper ?? 50000,
    mapId: overrides.mapId ?? 1433,
    coordX: overrides.coordX ?? 41.2,
    coordY: overrides.coordY ?? 66.5,
    zoneName: overrides.zoneName ?? "Redridge Mountains",
    subzoneName: overrides.subzoneName ?? "Stonewatch",
    instanceId: null,
    instanceName: null,
    payload: overrides.payload ?? {},
    note: overrides.note ?? null,
  };
}

describe("survival-reel helpers", () => {
  it("returns null luck index when zero close calls exist", () => {
    expect(
      computeSurvivalLuckIndex({
        closeCalls: [],
        currentLevel: 40,
        isHardcore: true,
        hcStatus: "alive",
      }),
    ).toBeNull();
  });

  it("extracts and sorts close calls by lowest HP percentage first and links screenshots", () => {
    const entries = extractCloseCallEntries(
      [
        makeEvent({ id: "normal", eventType: "LEVEL_UP" }),
        makeEvent({
          id: "cc-12",
          occurredAt: "2026-12-25T04:00:00.000Z",
          payload: { hp: 80, maxHp: 640, hpPct: 12.5, targetName: "Defias Pillager" },
        }),
        makeEvent({
          id: "cc-1",
          occurredAt: "2026-12-25T05:00:00.000Z",
          payload: { hp: 6, maxHp: 600 },
        }),
        makeEvent({
          id: "cc-bad",
          occurredAt: "2026-12-25T03:00:00.000Z",
          payload: { hpPct: "invalid" },
        }),
      ],
      [
        {
          id: "shot-1",
          eventId: "cc-1",
          originalFilename: "WoWScrnShot_1.jpg",
          capturedAt: "2026-12-25T05:00:01.000Z",
          width: 1920,
          height: 1080,
          caption: null,
          signedUrl: "https://example.com/shot-1.webp",
        },
      ],
    );

    expect(entries).toHaveLength(3);
    expect(entries[0]?.id).toBe("cc-1");
    expect(entries[0]?.hpPct).toBe(1);
    expect(entries[0]?.screenshotUrl).toBe("https://example.com/shot-1.webp");
    expect(entries[1]?.id).toBe("cc-12");
    expect(entries[2]?.id).toBe("cc-bad");
    expect(entries[2]?.hpPct).toBe(15);
  });

  it("scores living Hardcore razor-edge escapes higher than fallen heroes", () => {
    const aliveScore = computeSurvivalLuckIndex({
      closeCalls: [{ hpPct: 1.2 }, { hpPct: 4.5 }, { hpPct: 9.0 }],
      currentLevel: 45,
      isHardcore: true,
      hcStatus: "alive",
    });
    const fallenScore = computeSurvivalLuckIndex({
      closeCalls: [{ hpPct: 1.2 }, { hpPct: 4.5 }, { hpPct: 9.0 }],
      currentLevel: 45,
      isHardcore: true,
      hcStatus: "fallen",
    });

    expect(aliveScore).not.toBeNull();
    expect(fallenScore).not.toBeNull();
    expect(aliveScore!).toBeGreaterThan(fallenScore!);
    expect(aliveScore!).toBeLessThanOrEqual(100);
    expect(fallenScore!).toBeGreaterThanOrEqual(1);
  });
});
