import { describe, expect, it } from "vitest";
import {
  extractCharacterSheetSummary,
  findLatestArmorySnapshot,
} from "./character-sheet";
import type { ChronicleSnapshotDto, StaticItemDto } from "./types";

function makeSnapshot(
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
      "1": { itemId: 1001, itemLevel: 54 },
      "4": { itemId: 1004, itemLevel: 1 }, // Shirt (ignored)
      "16": { itemId: 1016 }, // Resolved via staticItems
      "19": { itemId: 1019, itemLevel: 1 }, // Tabard (ignored)
    },
    talents: {},
    stats: {},
    bnetExtras: {},
    ...overrides,
  };
}

describe("character-sheet extractor", () => {
  it("selects the latest blizzard_api snapshot even when scrubbing onto an addon snapshot", () => {
    const snapshots = [
      makeSnapshot("addon-1", { capturedAt: "2026-12-14T18:00:00.000Z" }),
      makeSnapshot("bnet-1", {
        source: "blizzard_api",
        reason: "BLIZZARD_HYDRATE",
        capturedAt: "2026-12-14T19:00:00.000Z",
      }),
      makeSnapshot("addon-2", { capturedAt: "2026-12-14T20:00:00.000Z" }),
      makeSnapshot("bnet-2", {
        source: "blizzard_api",
        reason: "BLIZZARD_HYDRATE",
        capturedAt: "2026-12-14T22:00:00.000Z",
      }),
    ];

    // At addon-2 timestamp (20:00), picks bnet-1 (19:00)
    const atMid = findLatestArmorySnapshot(
      snapshots,
      Date.parse("2026-12-14T20:00:00.000Z"),
    );
    expect(atMid?.id).toBe("bnet-1");

    // At earlier addon-1 timestamp (18:00), falls back to newest overall (bnet-2)
    const beforeFirst = findLatestArmorySnapshot(
      snapshots,
      Date.parse("2026-12-14T18:00:00.000Z"),
    );
    expect(beforeFirst?.id).toBe("bnet-2");

    // Without timestamp, picks newest overall (bnet-2)
    expect(findLatestArmorySnapshot(snapshots)?.id).toBe("bnet-2");
    expect(findLatestArmorySnapshot([snapshots[0]!])).toBeNull();
  });

  it("extracts live WoW: Forever Battle.net specializations, professions, reputations, achievements, and estimated iLvl", () => {
    const armorySnap = makeSnapshot("bnet-live", {
      source: "blizzard_api",
      reason: "BLIZZARD_HYDRATE",
      capturedAt: "2026-12-14T21:15:00.000Z",
      stats: {
        activeSpec: null,
        averageItemLevel: null,
        equippedItemLevel: null,
        achievementPoints: 0,
      },
      bnetExtras: {
        specializations: {
          specialization_groups: [
            {
              is_active: true,
              specializations: [
                {
                  specialization_name: "Holy",
                  spent_points: 12,
                  talents: [
                    {
                      talent: { id: 145961, name: "Divine Strength" },
                      talent_rank: 5,
                      spell_tooltip: { description: "Increases Strength by 10%." },
                    },
                  ],
                },
                {
                  specialization_name: "Protection",
                  spent_points: 5,
                  talents: [],
                },
                {
                  specialization_name: "Retribution",
                  spent_points: 25,
                  talents: [
                    {
                      talent: { id: 135001, name: "Seal of Command" },
                      talent_rank: 1,
                      spell_tooltip: { description: "Unleashes a Seal of Command." },
                    },
                  ],
                },
              ],
            },
          ],
        },
        professions: {
          primaries: [
            {
              profession: { id: 186, name: "Mining" },
              tiers: [
                {
                  tier: { id: 2946, name: "Mining" },
                  skill_points: 261,
                  max_skill_points: 300,
                  known_recipes: [{ id: 1 }, { id: 2 }],
                },
              ],
            },
            {
              profession: { id: 164, name: "Blacksmithing" },
              tiers: [
                {
                  tier: { id: 2938, name: "Artisan Blacksmithing" },
                  skill_points: 234,
                  max_skill_points: 300,
                  known_recipes: new Array(125).fill({ id: 10 }),
                },
              ],
            },
          ],
          secondaries: [
            {
              profession: { id: 185, name: "Cooking" },
              tiers: [
                {
                  tier: { id: 2939, name: "Cooking" },
                  skill_points: 300,
                  max_skill_points: 300,
                  known_recipes: [],
                },
              ],
            },
          ],
        },
        reputations: {
          reputations: [
            {
              faction: { id: 577, name: "Everlook" },
              standing: { name: "Friendly", tier: 4, value: 3851, max: 6000 },
            },
            {
              faction: { id: 81, name: "Thunder Bluff" },
              standing: { name: "Honored", tier: 5, value: 2036, max: 12000 },
            },
          ],
        },
        achievements: {
          total_quantity: 9,
          total_points: 0,
          recent_events: [
            {
              timestamp: 1797205348000,
              achievement: { id: 773, name: "Explore The Hinterlands" },
            },
            {
              timestamp: 1797272280000,
              achievement: { id: 62016, name: "Expert Blacksmith" },
            },
          ],
        },
      },
    });

    const equipSnap = makeSnapshot("addon-equip");
    const staticItems: Record<number, StaticItemDto> = {
      1016: {
        itemId: 1016,
        name: "Executioner's Cleaver",
        quality: "RARE",
        itemLevel: 48,
        inventoryType: "TWOHWEAPON",
        iconUrl: null,
        tooltipData: {},
      },
    };

    const summary = extractCharacterSheetSummary({
      armorySnapshot: armorySnap,
      equipmentSnapshot: equipSnap,
      staticItems,
    });

    expect(summary.hasArmoryData).toBe(true);
    expect(summary.talents.primarySpecName).toBe("Retribution");
    expect(summary.talents.splitLabel).toBe("12 / 5 / 25");
    expect(summary.talents.totalPoints).toBe(42);
    expect(summary.talents.trees).toHaveLength(3);
    expect(summary.talents.trees[0]!.talents[0]?.name).toBe("Divine Strength");

    expect(summary.professions.primaries).toEqual([
      {
        name: "Mining",
        tierName: null,
        skillPoints: 261,
        maxSkillPoints: 300,
        recipeCount: 2,
      },
      {
        name: "Blacksmithing",
        tierName: "Artisan Blacksmithing",
        skillPoints: 234,
        maxSkillPoints: 300,
        recipeCount: 125,
      },
    ]);
    expect(summary.professions.secondaries).toHaveLength(1);

    // Honored (tier 5) sorts above Friendly (tier 4)
    expect(summary.reputations.map((r) => r.name)).toEqual([
      "Thunder Bluff",
      "Everlook",
    ]);
    expect(summary.reputations[0]?.percent).toBe(17);
    expect(summary.reputations[1]?.percent).toBe(64);

    // Recent achievements sorted newest-first
    expect(summary.achievements.totalQuantity).toBe(9);
    expect(summary.achievements.recentEvents.map((e) => e.name)).toEqual([
      "Expert Blacksmith",
      "Explore The Hinterlands",
    ]);

    // Excludes Shirt ("4") and Tabard ("19"), averages 54 and 48 => 51
    expect(summary.itemLevel.equipped).toBeNull();
    expect(summary.itemLevel.estimatedEquipped).toBe(51);
    expect(summary.itemLevel.resolvedSlots).toBe(2);
    expect(summary.itemLevel.totalGearSlots).toBe(2);
  });

  it("gracefully falls back to addon talent summary and local iLvl when no Armory snapshot exists", () => {
    const equipSnap = makeSnapshot("addon-lowbie", {
      level: 7,
      talents: {
        specName: "Retribution",
        summary: "0 / 0 / 0",
        points: [0, 0, 0],
      },
    });

    const summary = extractCharacterSheetSummary({
      armorySnapshot: null,
      equipmentSnapshot: equipSnap,
      staticItems: {},
    });

    expect(summary.hasArmoryData).toBe(false);
    expect(summary.armoryCapturedAt).toBeNull();
    expect(summary.talents.primarySpecName).toBe("Retribution");
    expect(summary.professions.primaries).toEqual([]);
    expect(summary.reputations).toEqual([]);
    expect(summary.achievements.recentEvents).toEqual([]);
    expect(summary.itemLevel.estimatedEquipped).toBe(54);
    expect(summary.itemLevel.resolvedSlots).toBe(1);
    expect(summary.itemLevel.totalGearSlots).toBe(2);
  });
});
