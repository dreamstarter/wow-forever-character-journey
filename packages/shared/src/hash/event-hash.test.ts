import { describe, expect, it } from "vitest";
import { SyncBatchSchema } from "../schemas/sync";
import { computeEventHash, computeSnapshotHash } from "./event-hash";

describe("computeEventHash", () => {
  it("produces identical SHA-256 hashes when payload object keys are ordered differently", () => {
    const hashA = computeEventHash({
      characterKey: "US:Aldric-Stormwind",
      type: "LOOT",
      ts: 1797281400,
      seq: 104,
      level: 14,
      mapId: 1436,
      x: 56.42,
      y: 47.18,
      payload: {
        itemId: 2042,
        quality: 3,
        nested: { z: true, a: 1 },
      },
    });

    const hashB = computeEventHash({
      characterKey: "US:Aldric-Stormwind",
      type: "LOOT",
      ts: 1797281400,
      seq: 104,
      level: 14,
      mapId: 1436,
      x: 56.42,
      y: 47.18,
      payload: {
        nested: { a: 1, z: true },
        quality: 3,
        itemId: 2042,
      },
    });

    expect(hashA).toBe(hashB);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
  });

  it("produces distinct hashes when ts, type, level, or payload differ", () => {
    const base = {
      characterKey: "US:Aldric-Stormwind",
      type: "LEVEL_UP" as const,
      ts: 1797281400,
      seq: 104,
      level: 14,
      mapId: 1436,
      x: 56.42,
      y: 47.18,
      payload: { previousLevel: 13 },
    };

    const baseHash = computeEventHash(base);

    expect(computeEventHash({ ...base, ts: base.ts + 1 })).not.toBe(baseHash);
    expect(computeEventHash({ ...base, type: "ZONE_CHANGE" })).not.toBe(baseHash);
    expect(computeEventHash({ ...base, level: 15 })).not.toBe(baseHash);
    expect(
      computeEventHash({ ...base, payload: { previousLevel: 12 } }),
    ).not.toBe(baseHash);
  });
});

describe("computeSnapshotHash", () => {
  it("produces identical SHA-256 hashes regardless of equipment or talent key ordering", () => {
    const hashA = computeSnapshotHash({
      characterKey: "US:Aldric-Stormwind",
      reason: "GEAR_CHANGE",
      ts: 1797281402,
      seq: 29,
      level: 14,
      mapId: 1436,
      zone: "Westfall",
      equipment: {
        "16": { itemId: 2042, enchantId: 0 },
        "1": { enchantId: 15, itemId: 1122 },
      },
      talents: {
        summary: "5/0/0",
        points: [5, 0, 0],
      },
    });

    const hashB = computeSnapshotHash({
      characterKey: "US:Aldric-Stormwind",
      reason: "GEAR_CHANGE",
      ts: 1797281402,
      seq: 29,
      level: 14,
      mapId: 1436,
      zone: "Westfall",
      equipment: {
        "1": { itemId: 1122, enchantId: 15 },
        "16": { enchantId: 0, itemId: 2042 },
      },
      talents: {
        points: [5, 0, 0],
        summary: "5/0/0",
      },
    });

    expect(hashA).toBe(hashB);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);
  });

  it("produces distinct hashes when reason, level, equipment, or talents differ", () => {
    const base = {
      characterKey: "US:Aldric-Stormwind",
      reason: "LEVEL_UP" as const,
      ts: 1797281402,
      seq: 29,
      level: 14,
      mapId: 1436,
      zone: "Westfall",
      equipment: {
        "16": { itemId: 2042, enchantId: 0 },
      },
      talents: {
        summary: "5/0/0",
        points: [5, 0, 0],
      },
    };

    const baseHash = computeSnapshotHash(base);

    expect(computeSnapshotHash({ ...base, reason: "DEATH" })).not.toBe(baseHash);
    expect(computeSnapshotHash({ ...base, level: 15 })).not.toBe(baseHash);
    expect(
      computeSnapshotHash({
        ...base,
        equipment: { "16": { itemId: 2043, enchantId: 0 } },
      }),
    ).not.toBe(baseHash);
    expect(
      computeSnapshotHash({
        ...base,
        talents: { summary: "6/0/0", points: [6, 0, 0] },
      }),
    ).not.toBe(baseHash);
  });
});

describe("SyncBatchSchema", () => {
  const validBaseBatch = {
    source: "browser_fsa" as const,
    characterKey: "US:Aldric-Stormwind",
    meta: {
      region: "us" as const,
      firstName: "Aldric",
      surname: "Stormwind",
      slug: "aldric-stormwind",
      classFile: "PALADIN",
      raceFile: "Human",
      faction: "Alliance",
      ruleset: "Hardcore" as const,
      isHardcore: true,
      lastPlayedSync: {
        totalSeconds: 48210,
        uptimeAtSample: 1240.5,
      },
    },
    events: [
      {
        seq: 104,
        type: "DEATH" as const,
        ts: 1797281400,
        level: 14,
        played: 48210,
        money: 18450,
        mapId: 1436,
        x: 56.42,
        y: 47.18,
        zone: "Westfall",
        subzone: "The Dead Acre",
        screenshotRequestedAt: 1797281400,
        payload: { killerName: "Defias Pillager" },
      },
    ],
    snapshots: [
      {
        seq: 29,
        ts: 1797281400,
        reason: "DEATH" as const,
        level: 14,
        played: 48210,
        money: 18450,
        mapId: 1436,
        zone: "Westfall",
        talents: { summary: "5/0/0", points: [5, 0, 0] },
        equipment: {
          "16": { itemId: 2042, enchantId: 0 },
        },
      },
    ],
  };

  it("accepts valid Phase 0 payloads including Hardcore DEATH event", () => {
    const parsed = SyncBatchSchema.safeParse(validBaseBatch);
    expect(parsed.success).toBe(true);
  });

  it("rejects negative level and unknown region", () => {
    const negativeLevel = SyncBatchSchema.safeParse({
      ...validBaseBatch,
      events: [
        {
          ...validBaseBatch.events[0],
          level: -1,
        },
      ],
    });
    expect(negativeLevel.success).toBe(false);

    const unknownRegion = SyncBatchSchema.safeParse({
      ...validBaseBatch,
      meta: {
        ...validBaseBatch.meta,
        region: "cn",
      },
    });
    expect(unknownRegion.success).toBe(false);
  });
});
