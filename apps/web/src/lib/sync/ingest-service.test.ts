import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { extractSyncBatches, parseHearthAndTrailLua } from "@hearth-and-trail/shared/lua-parser";
import {
  ingestSyncPayload,
  SyncEventsRequestSchema,
  type BreadcrumbInsertRow,
  type CharacterRecordSummary,
  type EventInsertRow,
  type SnapshotInsertRow,
  type SyncIngestStore,
  type SyncRunInsert,
} from "./ingest-service";

function loadFixture(name: string): string {
  return readFileSync(
    resolve(process.cwd(), "../../packages/shared/src/lua-parser/__fixtures__", name),
    "utf8",
  );
}

function createInMemorySyncIngestStore(): {
  store: SyncIngestStore;
  characters: Map<string, CharacterRecordSummary>;
  events: Map<string, EventInsertRow & { id: string }>;
  snapshots: Map<string, SnapshotInsertRow & { id: string }>;
  breadcrumbs: Map<string, BreadcrumbInsertRow>;
  syncRuns: Array<SyncRunInsert & { id: string }>;
} {
  const profiles = new Set<string>();
  const characters = new Map<string, CharacterRecordSummary>();
  const events = new Map<string, EventInsertRow & { id: string }>();
  const snapshots = new Map<string, SnapshotInsertRow & { id: string }>();
  const breadcrumbs = new Map<string, BreadcrumbInsertRow>();
  const syncRuns: Array<SyncRunInsert & { id: string }> = [];
  let idCounter = 1;

  const store: SyncIngestStore = {
    async ensureProfile(userId) {
      profiles.add(userId);
    },

    async upsertCharacter(input) {
      const key = `${input.userId}:${input.region}:${input.slug}`;
      const existing = characters.get(key);
      if (existing) {
        if (input.preserveIfExists) {
          return existing;
        }
        const updated: CharacterRecordSummary = {
          ...existing,
          firstName: input.firstName,
          surname: input.surname,
          rulesetSlug: input.rulesetSlug,
          isHardcore: existing.isHardcore || input.isHardcore,
          currentLevel: Math.max(existing.currentLevel, input.currentLevel),
          totalPlayedSeconds: Math.max(existing.totalPlayedSeconds, input.totalPlayedSeconds),
          currentMoneyCopper: input.currentMoneyCopper ?? existing.currentMoneyCopper,
        };
        characters.set(key, updated);
        return updated;
      }

      const created: CharacterRecordSummary = {
        id: `char-${idCounter++}`,
        userId: input.userId,
        shareId: `share-${idCounter++}`,
        region: input.region,
        firstName: input.firstName,
        surname: input.surname,
        slug: input.slug,
        rulesetSlug: input.rulesetSlug,
        isHardcore: input.isHardcore,
        hcStatus: "alive",
        fallenAt: null,
        fallenEventId: null,
        fallenLevel: null,
        fallenZone: null,
        fallenKiller: null,
        currentLevel: input.currentLevel,
        currentMoneyCopper: input.currentMoneyCopper ?? 0,
        totalPlayedSeconds: input.totalPlayedSeconds,
      };
      characters.set(key, created);
      return created;
    },

    async insertJourneyEvents(rows) {
      const insertedHashes: string[] = [];
      for (const row of rows) {
        const key = `${row.characterId}:${row.eventHash}`;
        if (!events.has(key)) {
          events.set(key, { ...row, id: `evt-${idCounter++}` });
          insertedHashes.push(row.eventHash);
        }
      }
      return { insertedHashes };
    },

    async findEventRefsByHash(characterId, hashes) {
      const wanted = new Set(hashes);
      const refs = [];
      for (const row of events.values()) {
        if (row.characterId === characterId && wanted.has(row.eventHash)) {
          refs.push({
            eventId: row.id,
            eventHash: row.eventHash,
            type: row.eventType,
            ts: Math.floor(row.occurredAt.getTime() / 1000),
            screenshotRequestedAt: row.screenshotRequestedAt
              ? Math.floor(row.screenshotRequestedAt.getTime() / 1000)
              : undefined,
            level: row.level,
            zone: row.zoneName ?? undefined,
          });
        }
      }
      return refs;
    },

    async insertCharacterSnapshots(rows) {
      let insertedCount = 0;
      for (const row of rows) {
        const key = `${row.characterId}:${row.snapshotHash}`;
        if (!snapshots.has(key)) {
          snapshots.set(key, { ...row, id: `snap-${idCounter++}` });
          insertedCount += 1;
        }
      }
      return { insertedCount };
    },

    async insertCharacterBreadcrumbs(rows) {
      let insertedCount = 0;
      for (const row of rows) {
        const key = `${row.characterId}:${row.recordedAt.getTime()}:${row.mapId}`;
        if (!breadcrumbs.has(key)) {
          breadcrumbs.set(key, row);
          insertedCount += 1;
        }
      }
      return { insertedCount };
    },

    async markCharacterFallen(characterId, death) {
      for (const [key, char] of characters.entries()) {
        if (char.id === characterId) {
          const updated: CharacterRecordSummary = {
            ...char,
            hcStatus: "fallen",
            fallenAt: char.fallenAt ?? death.fallenAt,
            fallenEventId: char.fallenEventId ?? death.fallenEventId,
            fallenLevel: char.fallenLevel ?? death.fallenLevel,
            fallenZone: char.fallenZone ?? death.fallenZone,
            fallenKiller: char.fallenKiller ?? death.fallenKiller,
          };
          characters.set(key, updated);
          return updated;
        }
      }
      throw new Error(`Character ${characterId} not found`);
    },

    async insertSyncRun(run) {
      const id = `run-${idCounter++}`;
      syncRuns.push({ ...run, id });
      return { id };
    },
  };

  return { store, characters, events, snapshots, breadcrumbs, syncRuns };
}

describe("ingestSyncPayload", () => {
  it("inserts events & snapshots once and skips 100% of duplicates on repeat sync", async () => {
    const parsed = parseHearthAndTrailLua(loadFixture("normal-journey.lua"));
    const batches = extractSyncBatches(parsed.db, "browser_fsa");
    expect(batches).toHaveLength(1);
    const batch = batches[0]!;

    const mem = createInMemorySyncIngestStore();

    const first = await ingestSyncPayload({
      store: mem.store,
      userId: "user-1",
      payload: batch,
    });

    expect(first.status).toBe("success");
    expect(first.eventsInserted).toBe(batch.events.length);
    expect(first.eventsSkipped).toBe(0);
    expect(first.snapshotsInserted).toBe(batch.snapshots.length);
    expect(first.snapshotsSkipped).toBe(0);
    expect(first.eventRefs).toHaveLength(batch.events.length);

    const second = await ingestSyncPayload({
      store: mem.store,
      userId: "user-1",
      payload: batch,
    });

    expect(second.status).toBe("success");
    expect(second.eventsInserted).toBe(0);
    expect(second.eventsSkipped).toBe(batch.events.length);
    expect(second.snapshotsInserted).toBe(0);
    expect(second.snapshotsSkipped).toBe(batch.snapshots.length);
    expect(second.eventRefs).toHaveLength(batch.events.length);
    expect(mem.events.size).toBe(batch.events.length);
    expect(mem.snapshots.size).toBe(batch.snapshots.length);
  });

  it("preserves all existing cloud records and warns on empty-file or 0-event batches", async () => {
    const parsed = parseHearthAndTrailLua(loadFixture("normal-journey.lua"));
    const batches = extractSyncBatches(parsed.db, "browser_fsa");
    const batch = batches[0]!;
    const mem = createInMemorySyncIngestStore();

    const seeded = await ingestSyncPayload({
      store: mem.store,
      userId: "user-1",
      payload: batch,
    });
    const originalLevel = seeded.character!.currentLevel;
    const originalPlayed = seeded.character!.totalPlayedSeconds;

    const emptyFileResult = await ingestSyncPayload({
      store: mem.store,
      userId: "user-1",
      payload: { source: "browser_fsa", emptyFile: true },
    });

    expect(emptyFileResult.status).toBe("warning");
    expect(emptyFileResult.preservedCloudData).toBe(true);
    expect(emptyFileResult.warnings.length).toBeGreaterThan(0);
    expect(mem.events.size).toBe(batch.events.length);
    expect(mem.snapshots.size).toBe(batch.snapshots.length);

    const zeroBatchResult = await ingestSyncPayload({
      store: mem.store,
      userId: "user-1",
      payload: {
        ...batch,
        meta: { ...batch.meta, lastKnownPlayedSeconds: 0 },
        events: [],
        snapshots: [],
      },
    });

    expect(zeroBatchResult.status).toBe("warning");
    expect(zeroBatchResult.preservedCloudData).toBe(true);
    expect(zeroBatchResult.character?.currentLevel).toBe(originalLevel);
    expect(zeroBatchResult.character?.totalPlayedSeconds).toBe(originalPlayed);
    expect(mem.events.size).toBe(batch.events.length);
  });

  it("automatically transitions Hardcore characters to fallen on DEATH without overwriting original death fields on resync", async () => {
    const parsed = parseHearthAndTrailLua(loadFixture("hardcore-fallen.lua"));
    const batches = extractSyncBatches(parsed.db, "drag_drop");
    const batch = batches.find(
      (b) => b.meta.isHardcore && b.events.some((e) => e.type === "DEATH"),
    )!;
    expect(batch).toBeDefined();

    const mem = createInMemorySyncIngestStore();
    const result = await ingestSyncPayload({
      store: mem.store,
      userId: "user-hc",
      payload: batch,
    });

    expect(result.hcTransitionedToFallen).toBe(true);
    expect(result.character?.isHardcore).toBe(true);
    expect(result.character?.hcStatus).toBe("fallen");
    expect(result.character?.fallenLevel).toBeGreaterThan(0);
    expect(result.character?.fallenZone).toBeTruthy();
    expect(result.character?.fallenKiller).toBeTruthy();
    expect(result.character?.fallenEventId).toBeTruthy();

    const originalFallenAt = result.character?.fallenAt;
    const originalFallenEventId = result.character?.fallenEventId;

    const resync = await ingestSyncPayload({
      store: mem.store,
      userId: "user-hc",
      payload: batch,
    });

    expect(resync.hcTransitionedToFallen).toBe(false);
    expect(resync.character?.hcStatus).toBe("fallen");
    expect(resync.character?.fallenAt).toEqual(originalFallenAt);
    expect(resync.character?.fallenEventId).toBe(originalFallenEventId);
  });

  it("rejects malformed sync payloads via SyncEventsRequestSchema", () => {
    const bad = SyncEventsRequestSchema.safeParse({
      source: "browser_fsa",
      characterKey: "",
      events: [{ type: "UNKNOWN_TYPE" }],
    });

    expect(bad.success).toBe(false);
  });

  it("ignores LOGOUT money: 0 so client teardown never zeroes out prior character gold", async () => {
    const parsed = parseHearthAndTrailLua(loadFixture("normal-journey.lua"));
    const batches = extractSyncBatches(parsed.db, "browser_fsa");
    const base = batches[0]!;
    const mem = createInMemorySyncIngestStore();

    const first = await ingestSyncPayload({
      store: mem.store,
      userId: "user-gold",
      payload: base,
    });
    expect(first.character?.currentMoneyCopper).toBeGreaterThan(0);
    const preservedGold = first.character!.currentMoneyCopper;

    const logoutOnlyZero = await ingestSyncPayload({
      store: mem.store,
      userId: "user-gold",
      payload: {
        ...base,
        events: [
          {
            seq: 999,
            type: "LOGOUT",
            ts: 1797299999,
            level: first.character!.currentLevel,
            played: first.character!.totalPlayedSeconds + 60,
            money: 0,
            zone: "Feralas",
            payload: { sessionSeconds: 60 },
          },
        ],
        snapshots: [
          {
            seq: 999,
            ts: 1797299999,
            reason: "LOGOUT",
            level: first.character!.currentLevel,
            played: first.character!.totalPlayedSeconds + 60,
            money: 0,
            zone: "Feralas",
            equipment: {},
          },
        ],
      },
    });

    expect(logoutOnlyZero.character?.currentMoneyCopper).toBe(preservedGold);
  });

  it("ingests Wave 4A breadcrumbs idempotently and never marks Hardcore characters fallen on CLOSE_CALL", async () => {
    const mem = createInMemorySyncIngestStore();
    const payload = {
      source: "node_watcher" as const,
      characterKey: "US:Iron-Survivor",
      meta: {
        region: "us" as const,
        firstName: "Iron",
        surname: "Survivor",
        slug: "iron-survivor",
        classFile: "WARRIOR",
        raceFile: "Dwarf",
        faction: "Alliance",
        ruleset: "Hardcore" as const,
        isHardcore: true,
      },
      events: [
        {
          seq: 1,
          type: "CLOSE_CALL" as const,
          ts: 1797600800,
          level: 28,
          mapId: 1433,
          x: 41.2,
          y: 66.5,
          zone: "Redridge Mountains",
          payload: { hp: 32, maxHp: 800, hpPct: 4.0, targetName: "Blackrock Outrunner" },
        },
      ],
      snapshots: [],
      breadcrumbs: [
        { mapId: 1429, x: 42.1, y: 65.3, ts: 1797600100, level: 28 },
        { mapId: 1429, x: 44.0, y: 66.0, ts: 1797600145, level: 28 },
      ],
    };

    const first = await ingestSyncPayload({ store: mem.store, userId: "user-hc", payload });
    expect(first.status).toBe("success");
    expect(first.breadcrumbsInserted).toBe(2);
    expect(first.breadcrumbsSkipped).toBe(0);
    expect(first.hcTransitionedToFallen).toBe(false);
    expect(first.character?.hcStatus).toBe("alive");

    const second = await ingestSyncPayload({ store: mem.store, userId: "user-hc", payload });
    expect(second.breadcrumbsInserted).toBe(0);
    expect(second.breadcrumbsSkipped).toBe(2);
    expect(second.character?.hcStatus).toBe("alive");
  });

  it("derives Wave 4B encounter_attempts and instance_runs from BOSS_WIPE and INSTANCE_SPLIT", async () => {
    const mem = createInMemorySyncIngestStore();
    const recordedAttempts: Array<{ encounterName: string; success: boolean; pullIndex: number | null }> = [];
    const recordedRuns: Array<{ instanceName: string; deathless: boolean; bossCount: number }> = [];

    mem.store.insertEncounterAttempts = async (rows) => {
      for (const r of rows) {
        recordedAttempts.push({
          encounterName: r.encounterName,
          success: r.success,
          pullIndex: r.pullIndex,
        });
      }
      return { insertedCount: rows.length };
    };
    mem.store.insertInstanceRuns = async (rows) => {
      for (const r of rows) {
        recordedRuns.push({
          instanceName: r.instanceName,
          deathless: r.deathless,
          bossCount: r.bossCount,
        });
      }
      return { insertedCount: rows.length };
    };

    const result = await ingestSyncPayload({
      store: mem.store,
      userId: "user-raid",
      payload: {
        source: "node_watcher",
        characterKey: "US:Raid-Lead",
        meta: {
          region: "us",
          firstName: "Raid",
          surname: "Lead",
          slug: "raid-lead",
          classFile: "WARRIOR",
          raceFile: "Human",
          faction: "Alliance",
          ruleset: "Normal",
          isHardcore: false,
        },
        events: [
          {
            seq: 1,
            type: "BOSS_WIPE",
            ts: 1797610000,
            level: 60,
            instanceId: 409,
            instanceName: "Molten Core",
            payload: { encounterId: 672, encounterName: "Ragnaros", durationSeconds: 210, pullIndex: 1 },
          },
          {
            seq: 2,
            type: "BOSS_KILL",
            ts: 1797610400,
            level: 60,
            instanceId: 409,
            instanceName: "Molten Core",
            payload: { encounterId: 672, encounterName: "Ragnaros", durationSeconds: 245, pullIndex: 2 },
          },
          {
            seq: 3,
            type: "INSTANCE_SPLIT",
            ts: 1797610500,
            level: 60,
            instanceId: 409,
            instanceName: "Molten Core",
            payload: { durationSeconds: 3600, deathCount: 0, bossCount: 1, deathless: true, bossSplits: [{ bossName: "Ragnaros", splitSeconds: 3500 }] },
          },
        ],
        snapshots: [],
      },
    });

    expect(result.status).toBe("success");
    expect(recordedAttempts).toEqual([
      { encounterName: "Ragnaros", success: false, pullIndex: 1 },
      { encounterName: "Ragnaros", success: true, pullIndex: 2 },
    ]);
    expect(recordedRuns).toEqual([
      { instanceName: "Molten Core", deathless: true, bossCount: 1 },
    ]);
  });

  it("derives Wave 4C owner-only economy_ledger_entries and auction_transactions on sync", async () => {
    const mem = createInMemorySyncIngestStore();
    const recordedLedger: Array<{ category: string; deltaCopper: number; userId: string }> = [];
    const recordedAuctions: Array<{ action: string; itemName: string | null; amountCopper: number | null }> = [];

    mem.store.insertEconomyLedgerEntries = async (rows) => {
      for (const r of rows) {
        recordedLedger.push({
          category: r.category,
          deltaCopper: r.deltaCopper,
          userId: r.userId,
        });
      }
      return { insertedCount: rows.length };
    };
    mem.store.insertAuctionTransactions = async (rows) => {
      for (const r of rows) {
        recordedAuctions.push({
          action: r.action,
          itemName: r.itemName,
          amountCopper: r.amountCopper,
        });
      }
      return { insertedCount: rows.length };
    };

    const result = await ingestSyncPayload({
      store: mem.store,
      userId: "user-econ",
      payload: {
        source: "node_watcher",
        characterKey: "US:Gold-Hand",
        meta: {
          region: "us",
          firstName: "Gold",
          surname: "Hand",
          slug: "gold-hand",
          classFile: "ROGUE",
          raceFile: "Human",
          faction: "Alliance",
          ruleset: "Normal",
          isHardcore: false,
        },
        events: [
          {
            seq: 1,
            type: "MONEY_DELTA",
            ts: 1797620000,
            level: 60,
            zone: "Ironforge",
            payload: { deltaCopper: -150000, category: "repair", subCategory: "gear_repair" },
          },
          {
            seq: 2,
            type: "MONEY_DELTA",
            ts: 1797620100,
            level: 60,
            zone: "Elwynn Forest",
            payload: { deltaCopper: 42000 }, // legacy uncategorized fallback -> loot
          },
          {
            seq: 3,
            type: "AH_TRANSACTION",
            ts: 1797620200,
            level: 60,
            zone: "Ironforge",
            payload: { action: "sold", itemName: "Flask of the Titans" },
          },
          {
            seq: 4,
            type: "AH_TRANSACTION",
            ts: 1797620260,
            level: 60,
            zone: "Ironforge",
            payload: { action: "payout", amountCopper: 850000 },
          },
        ],
        snapshots: [],
      },
    });

    expect(result.status).toBe("success");
    expect(recordedLedger).toEqual([
      { category: "repair", deltaCopper: -150000, userId: "user-econ" },
      { category: "loot", deltaCopper: 42000, userId: "user-econ" },
    ]);
    expect(recordedAuctions).toEqual([
      { action: "sold", itemName: "Flask of the Titans", amountCopper: null },
      { action: "payout", itemName: null, amountCopper: 850000 },
    ]);
  });

  it("derives Wave 4D character_duels, character_collections, and corpse-run columns", async () => {
    const mem = createInMemorySyncIngestStore();
    const recordedDuels: Array<{ outcome: string; opponentName: string; opponentClass: string | null }> = [];
    const recordedCols: Array<{ kind: string; collectionId: number; name: string; earnedZone: string | null }> = [];

    mem.store.insertCharacterDuels = async (rows) => {
      recordedDuels.push(
        ...rows.map((r) => ({
          outcome: r.outcome,
          opponentName: r.opponentName,
          opponentClass: r.opponentClass,
        })),
      );
      return { insertedCount: rows.length };
    };
    mem.store.upsertCharacterCollections = async (rows) => {
      recordedCols.push(
        ...rows.map((r) => ({
          kind: r.kind,
          collectionId: r.collectionId,
          name: r.name,
          earnedZone: r.earnedZone,
        })),
      );
      return { upsertedCount: rows.length };
    };

    const result = await ingestSyncPayload({
      store: mem.store,
      userId: "user-4d",
      payload: {
        source: "node_watcher",
        characterKey: "US:Trophy-Tester",
        meta: {
          region: "us",
          firstName: "Trophy",
          surname: "Tester",
          slug: "trophy-tester",
          classFile: "PALADIN",
          raceFile: "Human",
          faction: "Alliance",
          ruleset: "Normal",
          isHardcore: false,
        },
        events: [
          {
            seq: 1,
            type: "DUEL_RESULT",
            ts: 1797630000,
            level: 40,
            zone: "Elwynn Forest",
            payload: {
              outcome: "win",
              opponentName: "Thane",
              opponentClass: "warrior",
              opponentLevel: 41,
              reason: "knockout",
            },
          },
          {
            seq: 2,
            type: "COLLECTION_EARNED",
            ts: 1797630100,
            level: 40,
            zone: "Stormwind City",
            payload: {
              kind: "mount",
              collectionId: 71,
              name: "Summon Warhorse",
            },
          },
          {
            seq: 3,
            type: "CORPSE_RUN",
            ts: 1797630200,
            level: 40,
            zone: "Duskwood",
            payload: {
              ghostSeconds: 140,
              corpseRunYards: 520,
            },
          },
        ],
        snapshots: [],
      },
    });

    expect(result.status).toBe("success");
    expect(recordedDuels).toEqual([
      { outcome: "win", opponentName: "Thane", opponentClass: "WARRIOR" },
    ]);
    expect(recordedCols).toEqual([
      { kind: "mount", collectionId: 71, name: "Summon Warhorse", earnedZone: "Stormwind City" },
    ]);
  });
});
