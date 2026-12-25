import { describe, expect, it } from "vitest";
import type { AccountVaultBatch } from "@hearth-and-trail/shared/lua-parser";
import {
  ingestAccountVaultPayload,
  type VaultCurrencyInsertRow,
  type VaultIngestStore,
  type VaultInventoryInsertRow,
  type VaultLockoutUpsertRow,
  type VaultProfessionInsertRow,
  type VaultReputationInsertRow,
} from "./ingest-vault";

function createInMemoryVaultStore() {
  const inventorySnapshots: VaultInventoryInsertRow[] = [];
  const currencies: VaultCurrencyInsertRow[] = [];
  const professions: VaultProfessionInsertRow[] = [];
  const reputations: VaultReputationInsertRow[] = [];
  const lockouts = new Map<string, VaultLockoutUpsertRow>();
  const profiles = new Set<string>();
  const characters = new Map<string, string>();
  let seq = 1;

  const store: VaultIngestStore = {
    async ensureProfile(userId) {
      profiles.add(userId);
    },
    async resolveOrCreateCharacter(input) {
      const key = `${input.userId}:${input.region}:${input.slug}`;
      let id = characters.get(key);
      if (!id) {
        id = `char-${seq++}`;
        characters.set(key, id);
      }
      return { id };
    },
    async getLatestInventorySnapshot(characterId) {
      const matching = inventorySnapshots
        .filter((r) => r.characterId === characterId)
        .sort((a, b) => b.capturedAt.getTime() - a.capturedAt.getTime());
      const latest = matching[0];
      if (!latest) return null;
      return {
        bankTotalSlots: latest.bankTotalSlots,
        bankUsedSlots: latest.bankUsedSlots,
        bankCapturedAt: latest.bankCapturedAt,
        containers: latest.containers,
        items: latest.items,
      };
    },
    async insertInventorySnapshot(row) {
      const exists = inventorySnapshots.some(
        (r) => r.characterId === row.characterId && r.snapshotHash === row.snapshotHash,
      );
      if (exists) return { inserted: false };
      inventorySnapshots.push(row);
      return { inserted: true };
    },
    async getLatestCurrencies(characterId) {
      const map = new Map<number, { quantity: number; maxQuantity: number | null }>();
      for (const row of [...currencies].reverse()) {
        if (row.characterId === characterId && !map.has(row.currencyId)) {
          map.set(row.currencyId, { quantity: row.quantity, maxQuantity: row.maxQuantity });
        }
      }
      return map;
    },
    async insertCurrencies(rows) {
      let insertedCount = 0;
      for (const row of rows) {
        const dup = currencies.some(
          (c) =>
            c.characterId === row.characterId &&
            c.currencyId === row.currencyId &&
            c.capturedAt.getTime() === row.capturedAt.getTime(),
        );
        if (!dup) {
          currencies.push(row);
          insertedCount += 1;
        }
      }
      return { insertedCount };
    },
    async getLatestProfessions(characterId) {
      const map = new Map<
        string,
        { skillPoints: number; maxSkillPoints: number; tierName: string | null }
      >();
      for (const row of [...professions].reverse()) {
        if (row.characterId === characterId && !map.has(row.professionName)) {
          map.set(row.professionName, {
            skillPoints: row.skillPoints,
            maxSkillPoints: row.maxSkillPoints,
            tierName: row.tierName,
          });
        }
      }
      return map;
    },
    async insertProfessions(rows) {
      let insertedCount = 0;
      for (const row of rows) {
        const dup = professions.some(
          (p) =>
            p.characterId === row.characterId &&
            p.professionName === row.professionName &&
            p.capturedAt.getTime() === row.capturedAt.getTime(),
        );
        if (!dup) {
          professions.push(row);
          insertedCount += 1;
        }
      }
      return { insertedCount };
    },
    async getLatestReputations(characterId) {
      const map = new Map<
        string,
        { standingId: number; currentValue: number; maxValue: number }
      >();
      for (const row of [...reputations].reverse()) {
        if (row.characterId === characterId && !map.has(row.factionKey)) {
          map.set(row.factionKey, {
            standingId: row.standingId,
            currentValue: row.currentValue,
            maxValue: row.maxValue,
          });
        }
      }
      return map;
    },
    async insertReputations(rows) {
      let insertedCount = 0;
      for (const row of rows) {
        const dup = reputations.some(
          (r) =>
            r.characterId === row.characterId &&
            r.factionKey === row.factionKey &&
            r.capturedAt.getTime() === row.capturedAt.getTime(),
        );
        if (!dup) {
          reputations.push(row);
          insertedCount += 1;
        }
      }
      return { insertedCount };
    },
    async upsertLockouts(rows) {
      for (const row of rows) {
        const key = `${row.characterId}:${row.instanceName}:${row.difficultyName}:${row.resetAt.toISOString()}`;
        lockouts.set(key, row);
      }
      return { upsertedCount: rows.length };
    },
  };

  return { store, inventorySnapshots, currencies, professions, reputations, lockouts };
}

function makeBatch(overrides?: Partial<AccountVaultBatch["vault"]>): AccountVaultBatch {
  return {
    source: "browser_fsa",
    characterKey: "US:Lunicide-Moonweaver",
    meta: {
      region: "us",
      firstName: "Lunicide",
      surname: "Moonweaver",
      slug: "lunicide-moonweaver",
      classFile: "PALADIN",
      raceFile: "Scourge",
      faction: "Horde",
      ruleset: "Normal",
      isHardcore: false,
    },
    vault: {
      schemaVersion: 1,
      capturedAt: 1797500000,
      bagsTotalSlots: 64,
      bagsUsedSlots: 2,
      bankTotalSlots: 24,
      bankUsedSlots: 1,
      bankCapturedAt: 1797499900,
      containers: [
        { scope: "bags", bagId: 0, name: "Backpack", totalSlots: 16, usedSlots: 2 },
        { scope: "bank", bagId: -1, name: "Main Bank", totalSlots: 24, usedSlots: 1 },
      ],
      items: [
        {
          container: "bags",
          bagId: 0,
          slotId: 1,
          itemId: 6948,
          count: 1,
          name: "Hearthstone",
        },
        {
          container: "bank",
          bagId: -1,
          slotId: 1,
          itemId: 13446,
          count: 5,
          name: "Major Healing Potion",
        },
      ],
      currencies: [{ currencyId: 1901, name: "Honor Points", quantity: 3200 }],
      professions: [
        {
          name: "Blacksmithing",
          category: "primary",
          skillPoints: 280,
          maxSkillPoints: 300,
        },
      ],
      reputations: [
        {
          name: "Argent Dawn",
          standingId: 6,
          standingName: "Honored",
          currentValue: 4000,
          maxValue: 12000,
        },
      ],
      lockouts: [
        {
          instanceName: "Molten Core",
          difficultyName: "40 Player",
          resetAt: 1797700000,
          locked: true,
          extended: false,
          encounterProgress: 5,
          totalEncounters: 10,
        },
      ],
      collections: { mountsCount: 2, petsCount: 5 },
      ...overrides,
    },
  };
}

describe("ingestAccountVaultPayload", () => {
  it("deduplicates unchanged repeat vault syncs and preserves bank data when syncing away from a bank", async () => {
    const mem = createInMemoryVaultStore();

    const first = await ingestAccountVaultPayload({
      store: mem.store,
      userId: "user-1",
      payload: makeBatch(),
    });
    expect(first.inventorySnapshotInserted).toBe(true);
    expect(first.currenciesInserted).toBe(1);
    expect(first.professionsInserted).toBe(1);
    expect(first.reputationsInserted).toBe(1);
    expect(first.lockoutsUpserted).toBe(1);

    // Repeat sync with identical state at a later capturedAt appends zero duplicate rows
    const repeat = await ingestAccountVaultPayload({
      store: mem.store,
      userId: "user-1",
      payload: makeBatch({ capturedAt: 1797500600 }),
    });
    expect(repeat.inventorySnapshotInserted).toBe(false);
    expect(repeat.currenciesInserted).toBe(0);
    expect(repeat.professionsInserted).toBe(0);
    expect(repeat.reputationsInserted).toBe(0);
    expect(mem.inventorySnapshots).toHaveLength(1);

    // Sync from the field (bags updated, bank not opened) preserves prior stored bank items & slots
    const fieldSync = await ingestAccountVaultPayload({
      store: mem.store,
      userId: "user-1",
      payload: makeBatch({
        capturedAt: 1797501200,
        bagsUsedSlots: 3,
        bankTotalSlots: 0,
        bankUsedSlots: 0,
        bankCapturedAt: undefined,
        containers: [{ scope: "bags", bagId: 0, name: "Backpack", totalSlots: 16, usedSlots: 3 }],
        items: [
          {
            container: "bags",
            bagId: 0,
            slotId: 1,
            itemId: 6948,
            count: 1,
            name: "Hearthstone",
          },
          {
            container: "bags",
            bagId: 0,
            slotId: 2,
            itemId: 14047,
            count: 20,
            name: "Runecloth",
          },
        ],
        currencies: [{ currencyId: 1901, name: "Honor Points", quantity: 3650 }],
        professions: [
          {
            name: "Blacksmithing",
            category: "primary",
            skillPoints: 285,
            maxSkillPoints: 300,
          },
        ],
      }),
    });

    expect(fieldSync.inventorySnapshotInserted).toBe(true);
    expect(fieldSync.bankPreservedFromPrevious).toBe(true);
    expect(fieldSync.currenciesInserted).toBe(1);
    expect(fieldSync.professionsInserted).toBe(1);
    expect(fieldSync.reputationsInserted).toBe(0);
    expect(mem.inventorySnapshots[1]?.bankTotalSlots).toBe(24);
    expect(mem.inventorySnapshots[1]?.items.some((i) => i.container === "bank")).toBe(true);
  });

  it("upserts Wave 4B known recipes and raid attunement flags", async () => {
    const mem = createInMemoryVaultStore();
    const recipes: Array<{ recipeId: number; recipeName: string }> = [];
    const attunements: Array<{ attunementKey: string; completed: boolean }> = [];

    mem.store.upsertRecipes = async (rows) => {
      for (const r of rows) recipes.push({ recipeId: r.recipeId, recipeName: r.recipeName });
      return { upsertedCount: rows.length };
    };
    mem.store.upsertAttunements = async (rows) => {
      for (const a of rows) attunements.push({ attunementKey: a.attunementKey, completed: a.completed });
      return { upsertedCount: rows.length };
    };

    const res = await ingestAccountVaultPayload({
      store: mem.store,
      userId: "user-1",
      payload: makeBatch({
        recipes: [
          { recipeId: 20034, name: "Enchant Weapon - Crusader", profession: "Enchanting", quality: 3 },
        ],
        attunements: [
          { key: "onyxia", label: "Onyxia's Lair", completed: true, source: "item" },
          { key: "molten_core", label: "Molten Core", completed: false },
        ],
      }),
    });

    expect(res.recipesUpserted).toBe(1);
    expect(res.attunementsUpserted).toBe(2);
    expect(recipes).toEqual([{ recipeId: 20034, recipeName: "Enchant Weapon - Crusader" }]);
    expect(attunements).toEqual([
      { attunementKey: "onyxia", completed: true },
      { attunementKey: "molten_core", completed: false },
    ]);
  });
});
