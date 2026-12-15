import { describe, expect, it } from "vitest";
import {
  findDefaultSnapshotIndex,
  findNearestPopulatedEquipmentSnapshot,
  findPreviousPopulatedEquipmentSnapshot,
  hasEquippedGear,
  resolveSnapshotMoneyCopper,
} from "./snapshot-fallback";
import type { ChronicleSnapshotDto } from "./types";

function makeSnap(
  id: string,
  overrides: Partial<ChronicleSnapshotDto> = {},
): ChronicleSnapshotDto {
  return {
    id,
    source: "addon",
    reason: "GEAR_CHANGE",
    capturedAt: "2026-12-14T20:00:00.000Z",
    level: 51,
    playedSeconds: 1332502,
    moneyCopper: 402183,
    mapId: 1444,
    coordX: 50,
    coordY: 50,
    zoneName: "Feralas",
    instanceId: null,
    instanceName: null,
    equipment: {
      "1": { itemId: 250543, enchantId: 0 },
    },
    talents: {},
    stats: {},
    bnetExtras: {},
    ...overrides,
  };
}

describe("snapshot-fallback helpers", () => {
  it("picks latest populated gear snapshot over trailing empty LOGOUT snapshot", () => {
    const snapshots = [
      makeSnap("s1", { capturedAt: "2026-12-14T19:14:27.000Z" }),
      makeSnap("s2", { reason: "LOGOUT", capturedAt: "2026-12-14T19:15:41.000Z" }),
      makeSnap("s3", {
        reason: "LOGOUT",
        capturedAt: "2026-12-14T20:23:58.000Z",
        moneyCopper: 0,
        equipment: {},
      }),
    ];

    expect(hasEquippedGear(snapshots[2])).toBe(false);
    expect(findDefaultSnapshotIndex(snapshots)).toBe(1);

    // When scrubbed onto empty teardown s3, fallback resolves backwards to s2
    const resolved = findNearestPopulatedEquipmentSnapshot(snapshots, 2);
    expect(resolved.isFallback).toBe(true);
    expect(resolved.snapshot?.id).toBe("s2");

    // Teardown 0c money falls back cleanly to s2 or character balance
    expect(resolveSnapshotMoneyCopper(snapshots[2], resolved.snapshot, 443048)).toBe(402183);
    expect(resolveSnapshotMoneyCopper(snapshots[2], null, 443048)).toBe(443048);
  });

  it("returns active snapshot directly when it has gear and handles forward search", () => {
    const snapshots = [
      makeSnap("s1", { reason: "LOGOUT", equipment: {}, moneyCopper: 0 }),
      makeSnap("s2", { equipment: { "16": { itemId: 15253 } }, moneyCopper: 50000 }),
    ];

    const forward = findNearestPopulatedEquipmentSnapshot(snapshots, 0);
    expect(forward.isFallback).toBe(true);
    expect(forward.snapshot?.id).toBe("s2");

    const direct = findNearestPopulatedEquipmentSnapshot(snapshots, 1);
    expect(direct.isFallback).toBe(false);
    expect(direct.snapshot?.id).toBe("s2");
    expect(resolveSnapshotMoneyCopper(snapshots[1], null, 99999)).toBe(50000);
  });

  it("skips empty teardown snapshots when finding previous populated equipment snapshot", () => {
    const snapshots = [
      makeSnap("s1", { equipment: { "1": { itemId: 100 } } }),
      makeSnap("s2", { reason: "LOGOUT", equipment: {} }),
      makeSnap("s3", { equipment: { "1": { itemId: 200 } } }),
    ];

    expect(findPreviousPopulatedEquipmentSnapshot(snapshots, "s3")?.id).toBe("s1");
    expect(findPreviousPopulatedEquipmentSnapshot(snapshots, "s1")).toBeNull();
    expect(findPreviousPopulatedEquipmentSnapshot(snapshots, null)).toBeNull();

    const emptyPrefix = [
      makeSnap("e1", { reason: "LOGOUT", equipment: {} }),
      makeSnap("p1", { equipment: { "1": { itemId: 300 } } }),
    ];
    expect(findPreviousPopulatedEquipmentSnapshot(emptyPrefix, "p1")).toBeNull();
  });
});
