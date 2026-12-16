import { describe, expect, it, vi } from "vitest";
import {
  discoverUserBattleNetCharacters,
  hydrateCharacterFromBattleNet,
  hydrateStaticItems,
  syncStaticRulesets,
  type BattleNetCharacterDiscoveryUpsert,
  type BattleNetHydrationClient,
  type BattleNetHydrationStore,
  type BlizzardSnapshotInsert,
  type HydratableCharacterRow,
  type StaticItemUpsertRow,
} from "./hydration";

interface InMemoryCharacterRecord extends HydratableCharacterRow {
  bnetVerifiedOwner: boolean;
  guildName?: string | null;
  guildSlug?: string | null;
}

class InMemoryHydrationStore implements BattleNetHydrationStore {
  readonly characters = new Map<string, InMemoryCharacterRecord>();
  readonly staticItems = new Map<number, StaticItemUpsertRow>();
  readonly staticRulesets = new Map<
    string,
    { rulesetId: number; slug: string; name: string; isHardcore: boolean }
  >();
  readonly snapshots: BlizzardSnapshotInsert[] = [];
  private readonly snapshotKeys = new Set<string>();

  seedCharacter(row: HydratableCharacterRow, bnetVerifiedOwner = false): void {
    this.characters.set(row.id, { ...row, bnetVerifiedOwner });
  }

  seedStaticItem(row: StaticItemUpsertRow): void {
    this.staticItems.set(row.itemId, { ...row });
  }

  async upsertStaticRulesets(
    rows: Array<{
      rulesetId: number;
      slug: string;
      name: string;
      isHardcore: boolean;
    }>,
  ): Promise<void> {
    for (const row of rows) {
      this.staticRulesets.set(row.slug, { ...row });
    }
  }

  async findExistingStaticItemIds(itemIds: number[]): Promise<Set<number>> {
    const found = new Set<number>();
    for (const id of itemIds) {
      if (this.staticItems.has(id)) {
        found.add(id);
      }
    }
    return found;
  }

  async upsertStaticItems(rows: StaticItemUpsertRow[]): Promise<void> {
    for (const row of rows) {
      this.staticItems.set(row.itemId, { ...row });
    }
  }

  async getCharacterById(
    characterId: string,
  ): Promise<HydratableCharacterRow | null> {
    return this.characters.get(characterId) ?? null;
  }

  async updateCharacterBnetStatus(
    characterId: string,
    patch: {
      bnetSyncStatus:
        | "pending"
        | "synced"
        | "under_level_10"
        | "privacy_or_404"
        | "error";
      lastBnetSyncAt: Date;
      avatarUrl?: string | null;
      renderUrl?: string | null;
      currentLevel?: number;
      rulesetSlug?: string;
      isHardcore?: boolean;
      guildName?: string | null;
      guildSlug?: string | null;
    },
  ): Promise<HydratableCharacterRow> {
    const existing = this.characters.get(characterId);
    if (!existing) {
      throw new Error(`Character ${characterId} not found.`);
    }

    const updated: InMemoryCharacterRecord = {
      ...existing,
      bnetSyncStatus: patch.bnetSyncStatus,
      lastBnetSyncAt: patch.lastBnetSyncAt,
      ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
      ...(patch.renderUrl !== undefined ? { renderUrl: patch.renderUrl } : {}),
      ...(patch.currentLevel !== undefined
        ? {
            currentLevel: Math.max(existing.currentLevel, patch.currentLevel),
          }
        : {}),
      ...(patch.rulesetSlug !== undefined
        ? { rulesetSlug: patch.rulesetSlug }
        : {}),
      ...(patch.isHardcore !== undefined
        ? { isHardcore: existing.isHardcore || patch.isHardcore }
        : {}),
      ...(patch.guildName !== undefined ? { guildName: patch.guildName } : {}),
      ...(patch.guildSlug !== undefined ? { guildSlug: patch.guildSlug } : {}),
    };

    this.characters.set(characterId, updated);
    return updated;
  }

  async insertBlizzardSnapshot(
    snapshot: BlizzardSnapshotInsert,
  ): Promise<{ inserted: boolean }> {
    const key = `${snapshot.characterId}:${snapshot.snapshotHash}`;
    if (this.snapshotKeys.has(key)) {
      return { inserted: false };
    }
    this.snapshotKeys.add(key);
    this.snapshots.push(snapshot);
    return { inserted: true };
  }

  async upsertDiscoveredCharacter(
    input: BattleNetCharacterDiscoveryUpsert,
  ): Promise<HydratableCharacterRow> {
    const existing = Array.from(this.characters.values()).find(
      (c) =>
        c.userId === input.userId &&
        c.region === input.region &&
        c.slug === input.slug,
    );

    if (existing) {
      const updated: InMemoryCharacterRecord = {
        ...existing,
        rulesetSlug: input.rulesetSlug,
        isHardcore: existing.isHardcore || input.isHardcore,
        currentLevel: Math.max(existing.currentLevel, input.currentLevel),
        bnetVerifiedOwner: true,
      };
      this.characters.set(existing.id, updated);
      return updated;
    }

    const id = `char_${input.region}_${input.slug}`;
    const created: InMemoryCharacterRecord = {
      id,
      userId: input.userId,
      region: input.region,
      firstName: input.firstName,
      surname: input.surname,
      slug: input.slug,
      rulesetSlug: input.rulesetSlug,
      isHardcore: input.isHardcore,
      classFile: input.classFile,
      raceFile: input.raceFile,
      faction: input.faction,
      currentLevel: input.currentLevel,
      avatarUrl: null,
      renderUrl: null,
      bnetSyncStatus: "pending",
      lastBnetSyncAt: null,
      bnetVerifiedOwner: true,
    };
    this.characters.set(id, created);
    return created;
  }
}

function createMockClient(
  overrides: Partial<BattleNetHydrationClient> = {},
): BattleNetHydrationClient {
  return {
    getRulesetIndex: vi.fn(async () => ({ rulesets: [] })),
    getCharacterProfile: vi.fn(async () => ({
      ok: false as const,
      status: 404 as const,
      reason: "not_found_or_under_level_10",
    })),
    getCharacterMedia: vi.fn(async () => null),
    getCharacterEquipment: vi.fn(async () => null),
    getCharacterSpecializations: vi.fn(async () => null),
    getCharacterProfessions: vi.fn(async () => null),
    getCharacterReputations: vi.fn(async () => null),
    getCharacterAchievements: vi.fn(async () => null),
    getStaticItem: vi.fn(async (_region, itemId) => ({
      id: itemId,
      name: `Item ${itemId}`,
      quality: { type: "COMMON", name: "Common" },
      level: 10,
      inventory_type: { type: "TWOHWEAPON", name: "Two-Hand" },
    })),
    getStaticItemMedia: vi.fn(async (_region, itemId) => ({
      id: itemId,
      assets: [
        {
          key: "icon",
          value: `https://render.worldofwarcraft.com/us/icons/56/${itemId}.jpg`,
        },
      ],
    })),
    getUserWowProfile: vi.fn(async () => ({ wow_accounts: [] })),
    ...overrides,
  };
}

function makeCharacterRow(
  overrides: Partial<HydratableCharacterRow> = {},
): HydratableCharacterRow {
  return {
    id: "char-1",
    userId: "user-1",
    region: "us",
    firstName: "Aldric",
    surname: "Stormwind",
    slug: "aldric-stormwind",
    rulesetSlug: "normal",
    isHardcore: false,
    classFile: "PALADIN",
    raceFile: "Human",
    faction: "Alliance",
    currentLevel: 14,
    avatarUrl: null,
    renderUrl: null,
    bnetSyncStatus: "pending",
    lastBnetSyncAt: null,
    ...overrides,
  };
}

describe("Battle.net Forever hydration", () => {
  it("marks < Level 10 characters returning 404 as under_level_10 and preserves existing level", async () => {
    const store = new InMemoryHydrationStore();
    store.seedCharacter(
      makeCharacterRow({
        id: "char-low",
        currentLevel: 7,
      }),
    );
    const client = createMockClient();

    const result = await hydrateCharacterFromBattleNet("char-low", {
      client,
      store,
    });

    expect(result.status).toBe("under_level_10");
    expect(result.character.bnetSyncStatus).toBe("under_level_10");
    expect(result.character.currentLevel).toBe(7);
    expect(result.character.lastBnetSyncAt).toBeInstanceOf(Date);
    expect(store.snapshots).toHaveLength(0);
  });

  it("marks >= Level 10 characters returning 404 as privacy_or_404", async () => {
    const store = new InMemoryHydrationStore();
    store.seedCharacter(
      makeCharacterRow({
        id: "char-private",
        currentLevel: 18,
      }),
    );
    const client = createMockClient();

    const result = await hydrateCharacterFromBattleNet("char-private", {
      client,
      store,
    });

    expect(result.status).toBe("privacy_or_404");
    expect(result.character.bnetSyncStatus).toBe("privacy_or_404");
    expect(result.character.currentLevel).toBe(18);
    expect(result.character.lastBnetSyncAt).toBeInstanceOf(Date);
    expect(store.snapshots).toHaveLength(0);
  });

  it("resolves nameless ruleset index entries via getRuleset and normalizes Roleplay / Roleplay PvP", async () => {
    const store = new InMemoryHydrationStore();
    const getRuleset = vi.fn(async (_region, rulesetId: number) => {
      if (rulesetId === 1) return { id: 1, name: "PvP" };
      if (rulesetId === 2) return { id: 2, name: "Normal" };
      if (rulesetId === 3) return { id: 3, name: "Roleplay" };
      if (rulesetId === 15) return { id: 15, name: "Roleplay PvP" };
      return null;
    });

    const client = createMockClient({
      getRulesetIndex: vi.fn(async () => ({
        rulesets: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 15 }],
      })),
      getRuleset,
    });

    const res = await syncStaticRulesets("us", { client, store });
    expect(res.count).toBe(4);
    expect(getRuleset).toHaveBeenCalledTimes(4);
    expect(store.staticRulesets.get("pvp")?.rulesetId).toBe(1);
    expect(store.staticRulesets.get("normal")?.rulesetId).toBe(2);
    expect(store.staticRulesets.get("rp")?.rulesetId).toBe(3);
    expect(store.staticRulesets.get("rp-pvp")?.rulesetId).toBe(15);
  });

  it("hydrates 200 profile, skips cached static_items, stores blizzard_api snapshot, and prevents level downgrade on lag", async () => {
    const store = new InMemoryHydrationStore();
    store.seedCharacter(
      makeCharacterRow({
        id: "char-lagged",
        currentLevel: 25,
      }),
    );
    store.seedStaticItem({
      itemId: 1111,
      region: "us",
      namespace: "static-1.60.1_70399-forever-us",
      name: "Cached Helm",
      quality: "UNCOMMON",
      itemLevel: 24,
      inventoryType: "HEAD",
      iconUrl: "https://render.worldofwarcraft.com/us/icons/56/1111.jpg",
      tooltipData: { id: 1111 },
    });

    const getStaticItem = vi.fn(async (_region, itemId: number) => ({
      id: itemId,
      name: "Cruel Barb",
      quality: { type: "RARE", name: "Rare" },
      level: 24,
      inventory_type: { type: "ONE_HAND", name: "One-Hand" },
    }));
    const getStaticItemMedia = vi.fn(async (_region, itemId: number) => ({
      id: itemId,
      assets: [
        {
          key: "icon",
          value: `https://render.worldofwarcraft.com/us/icons/56/${itemId}.jpg`,
        },
      ],
    }));

    const client = createMockClient({
      getCharacterProfile: vi.fn(async () => ({
        ok: true as const,
        data: {
          id: 9001,
          name: "Aldric-Stormwind",
          level: 23, // lagged behind addon level 25
          last_login_timestamp: 1797285000000,
          average_item_level: 21,
          equipped_item_level: 20,
          achievement_points: 140,
          active_spec: { name: "Retribution" },
          ruleset: { slug: "normal", name: "Normal" },
          guild: { id: 77, name: "Scarlet Vanguard" },
        },
      })),
      getCharacterMedia: vi.fn(async () => ({
        assets: [
          {
            key: "avatar",
            value: "https://render.worldofwarcraft.com/us/avatar/aldric.jpg",
          },
          {
            key: "main-raw",
            value: "https://render.worldofwarcraft.com/us/main-raw/aldric.png",
          },
        ],
      })),
      getCharacterEquipment: vi.fn(async () => ({
        equipped_items: [
          {
            item: { id: 1111 },
            slot: { type: "HEAD", name: "Head" },
            name: "Cached Helm",
            quality: { type: "UNCOMMON" },
          },
          {
            item: { id: 5191 },
            slot: { type: "MAIN_HAND", name: "Main Hand" },
            name: "Cruel Barb",
            quality: { type: "RARE" },
            enchantments: [{ enchantment_id: 15, display_string: "+5 Damage" }],
          },
        ],
      })),
      getCharacterSpecializations: vi.fn(async () => ({
        specialization_groups: [{ is_active: true }],
      })),
      getCharacterProfessions: vi.fn(async () => ({
        primaries: [{ profession: { name: "Blacksmithing" } }],
      })),
      getCharacterReputations: vi.fn(async () => ({
        reputations: [{ faction: { name: "Stormwind" } }],
      })),
      getCharacterAchievements: vi.fn(async () => ({
        total_quantity: 12,
      })),
      getStaticItem,
      getStaticItemMedia,
    });

    const result = await hydrateCharacterFromBattleNet("char-lagged", {
      client,
      store,
    });

    expect(result.status).toBe("synced");
    if (result.status !== "synced") {
      throw new Error("Expected synced result");
    }

    // Lag reconciliation: local addon level 25 must NOT downgrade to Battle.net 23
    expect(result.character.currentLevel).toBe(25);
    expect(result.character.bnetSyncStatus).toBe("synced");
    expect(result.character.avatarUrl).toBe(
      "https://render.worldofwarcraft.com/us/avatar/aldric.jpg",
    );
    expect(result.character.renderUrl).toBe(
      "https://render.worldofwarcraft.com/us/main-raw/aldric.png",
    );

    // Static item caching: 1111 skipped, 5191 hydrated
    expect(result.hydratedItems).toEqual({
      hydrated: 1,
      cached: 1,
      failed: 0,
    });
    expect(store.characters.get("char-lagged")?.guildName).toBe("Scarlet Vanguard");
    expect(store.characters.get("char-lagged")?.guildSlug).toBe("scarlet-vanguard");
    expect(getStaticItem).toHaveBeenCalledTimes(1);
    expect(getStaticItem).toHaveBeenCalledWith("us", 5191);
    expect(getStaticItemMedia).toHaveBeenCalledTimes(1);

    const cached5191 = store.staticItems.get(5191);
    expect(cached5191).toMatchObject({
      itemId: 5191,
      name: "Cruel Barb",
      quality: "RARE",
      itemLevel: 24,
      iconUrl: "https://render.worldofwarcraft.com/us/icons/56/5191.jpg",
    });

    // Blizzard snapshot written with normalized 19-slot keys + bnetExtras
    expect(result.snapshotInserted).toBe(true);
    expect(store.snapshots).toHaveLength(1);
    const snap = store.snapshots[0]!;
    expect(snap.source).toBe("blizzard_api");
    expect(snap.level).toBe(23);
    expect(snap.equipment["1"]?.itemId).toBe(1111);
    expect(snap.equipment["16"]?.itemId).toBe(5191);
    expect(snap.equipment["16"]?.enchantId).toBe(15);
    expect(snap.bnetExtras).toEqual({
      specializations: { specialization_groups: [{ is_active: true }] },
      professions: { primaries: [{ profession: { name: "Blacksmithing" } }] },
      reputations: { reputations: [{ faction: { name: "Stormwind" } }] },
      achievements: { total_quantity: 12 },
    });

    // Cooldown guard blocks immediate second call without force
    const cooldownResult = await hydrateCharacterFromBattleNet("char-lagged", {
      client,
      store,
    });
    expect(cooldownResult.status).toBe("cooldown");

    // Re-running with force=true is snapshot-idempotent
    const forcedResult = await hydrateCharacterFromBattleNet("char-lagged", {
      client,
      store,
      force: true,
    });
    expect(forcedResult.status).toBe("synced");
    if (forcedResult.status === "synced") {
      expect(forcedResult.snapshotInserted).toBe(false);
    }
    expect(store.snapshots).toHaveLength(1);
  });

  it("discovers FirstName-Surname Forever characters from /profile/user/wow with bnetVerifiedOwner and Hardcore detection", async () => {
    const store = new InMemoryHydrationStore();
    const client = createMockClient({
      getUserWowProfile: vi.fn(async () => ({
        id: 777,
        wow_accounts: [
          {
            id: 1,
            characters: [
              {
                id: 101,
                name: "Aldric-Stormwind",
                level: 14,
                ruleset: { id: 1, slug: "normal", name: "Normal" },
                playable_class: { name: "Paladin" },
                playable_race: { name: "Human" },
                faction: { type: "ALLIANCE", name: "Alliance" },
              },
              {
                id: 102,
                name: "Kaelen-Duskwood",
                level: 22,
                ruleset: { id: 5, name: "Hardcore" },
                playable_class: { name: "Mage" },
                playable_race: { name: "Undead" },
                faction: { type: "HORDE", name: "Horde" },
              },
            ],
          },
        ],
      })),
    });

    const result = await discoverUserBattleNetCharacters(
      "user-42",
      "us",
      "user_oauth_tok",
      { client, store },
    );

    expect(result.discoveredCount).toBe(2);
    expect(result.verifiedCount).toBe(2);
    expect(result.characters).toHaveLength(2);

    const aldric = store.characters.get("char_us_aldric-stormwind");
    expect(aldric).toMatchObject({
      userId: "user-42",
      region: "us",
      firstName: "Aldric",
      surname: "Stormwind",
      slug: "aldric-stormwind",
      rulesetSlug: "normal",
      isHardcore: false,
      classFile: "PALADIN",
      raceFile: "Human",
      faction: "Alliance",
      currentLevel: 14,
      bnetVerifiedOwner: true,
    });

    const kaelen = store.characters.get("char_us_kaelen-duskwood");
    expect(kaelen).toMatchObject({
      firstName: "Kaelen",
      surname: "Duskwood",
      slug: "kaelen-duskwood",
      rulesetSlug: "hardcore",
      isHardcore: true,
      currentLevel: 22,
      bnetVerifiedOwner: true,
    });
  });

  it("syncs static rulesets and short-circuits hydrateStaticItems when all items are cached", async () => {
    const store = new InMemoryHydrationStore();
    store.seedStaticItem({
      itemId: 2042,
      region: "us",
      namespace: "static-1.60.1_70399-forever-us",
      name: "Worn Shortbow",
      quality: "COMMON",
      itemLevel: 1,
      inventoryType: "RANGED",
      iconUrl: null,
      tooltipData: {},
    });

    const client = createMockClient({
      getRulesetIndex: vi.fn(async () => ({
        rulesets: [
          { id: 1, name: "Normal", slug: "normal" },
          { id: 5, name: "Hardcore", slug: "hardcore" },
        ],
      })),
    });

    const rulesets = await syncStaticRulesets("us", { client, store });
    expect(rulesets.count).toBe(2);
    expect(store.staticRulesets.get("hardcore")?.isHardcore).toBe(true);

    const itemStats = await hydrateStaticItems("us", [2042], {
      client,
      store,
    });
    expect(itemStats).toEqual({ hydrated: 0, cached: 1, failed: 0 });
    expect(client.getStaticItem).not.toHaveBeenCalled();
  });

  it("extracts real Forever surnames from char.surname and character.href instead of falling back to Forever", async () => {
    const store = new InMemoryHydrationStore();
    const client = createMockClient({
      getUserWowProfile: vi.fn(async () => ({
        wow_accounts: [
          {
            id: 1,
            characters: [
              {
                name: "Lunicide",
                surname: "Moonweaver",
                level: 51,
                ruleset: { slug: "normal", name: "Normal" },
                playable_class: { name: "Paladin" },
                playable_race: { name: "Scourge" },
                faction: { name: "Horde" },
              },
              {
                name: "Lunazephyr",
                character: {
                  href: "https://us.api.blizzard.com/profile/wow/character/lunazephyr-skyborne?namespace=profile-forever-us",
                },
                level: 12,
                ruleset: { slug: "normal", name: "Normal" },
                playable_class: { name: "Shaman" },
                playable_race: { name: "Tauren" },
                faction: { name: "Horde" },
              },
            ],
          },
        ],
      })),
    });

    const result = await discoverUserBattleNetCharacters("user-99", "us", "tok", {
      client,
      store,
    });

    expect(result.discoveredCount).toBe(2);
    expect(store.characters.get("char_us_lunicide-moonweaver")).toMatchObject({
      firstName: "Lunicide",
      surname: "Moonweaver",
      slug: "lunicide-moonweaver",
      bnetVerifiedOwner: true,
    });
    expect(store.characters.get("char_us_lunazephyr-skyborne")).toMatchObject({
      firstName: "Lunazephyr",
      surname: "Skyborne",
      slug: "lunazephyr-skyborne",
      bnetVerifiedOwner: true,
    });
  });
});
