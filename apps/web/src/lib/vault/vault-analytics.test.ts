import { describe, expect, it } from "vitest";
import type { StaticItemDto } from "@/lib/chronicle/types";
import type { VaultCharacterSummaryDto } from "./types";
import {
  analyzeCapacityGaps,
  buildCurrencyTimelineSeries,
  buildProfessionTimelineSeries,
  buildUnifiedItemEntries,
  findDuplicateItems,
  searchVaultItems,
} from "./vault-analytics";

function makeChar(overrides: Partial<VaultCharacterSummaryDto>): VaultCharacterSummaryDto {
  return {
    characterId: "char-1",
    region: "us",
    firstName: "Lunicide",
    surname: "Moonweaver",
    slug: "lunicide-moonweaver",
    chroniclePath: "/c/us/lunicide-moonweaver",
    rulesetSlug: "normal",
    isHardcore: false,
    hcStatus: "alive",
    classFile: "PALADIN",
    raceFile: "Scourge",
    faction: "Horde",
    currentLevel: 52,
    currentMoneyCopper: 560000,
    totalPlayedSeconds: 1360000,
    avatarUrl: null,
    lastAddonSyncAt: "2026-12-15T18:00:00.000Z",
    lastVaultSyncAt: "2026-12-15T18:00:00.000Z",
    hasVaultData: true,
    bagsTotalSlots: 64,
    bagsUsedSlots: 58,
    bagsFreeSlots: 6,
    bankTotalSlots: 0,
    bankUsedSlots: 0,
    bankFreeSlots: 0,
    bankCapturedAt: null,
    collections: { mountsCount: 2, petsCount: 4 },
    containers: [
      { scope: "bags", bagId: 0, name: "Backpack", totalSlots: 16, usedSlots: 16, bagItemId: null },
      { scope: "bags", bagId: 1, name: "Small Brown Pouch", totalSlots: 8, usedSlots: 8, bagItemId: 4496 },
    ],
    items: [
      {
        container: "bags",
        bagId: 0,
        slotId: 1,
        itemId: 14047,
        count: 20,
        name: "Runecloth",
        quality: 1,
        itemLevel: 45,
        isBound: false,
      },
      {
        container: "equipped",
        bagId: null,
        slotId: 16,
        itemId: 19364,
        count: 1,
        name: "Ashkandi",
        quality: 4,
        itemLevel: 81,
        isBound: true,
      },
    ],
    currencies: [{ currencyId: 1901, name: "Honor Points", quantity: 1500, maxQuantity: 75000, iconFileId: null, capturedAt: "2026-12-15T18:00:00.000Z" }],
    currencyHistory: [
      { currencyId: 1901, name: "Honor Points", quantity: 900, maxQuantity: 75000, iconFileId: null, capturedAt: "2026-12-14T18:00:00.000Z" },
      { currencyId: 1901, name: "Honor Points", quantity: 1500, maxQuantity: 75000, iconFileId: null, capturedAt: "2026-12-15T18:00:00.000Z" },
    ],
    professions: [{ professionName: "Blacksmithing", category: "primary", skillPoints: 285, maxSkillPoints: 300, tierName: "Artisan", source: "addon", capturedAt: "2026-12-15T18:00:00.000Z" }],
    professionHistory: [
      { professionName: "Blacksmithing", category: "primary", skillPoints: 250, maxSkillPoints: 300, tierName: "Artisan", source: "addon", capturedAt: "2026-12-14T18:00:00.000Z" },
      { professionName: "Blacksmithing", category: "primary", skillPoints: 285, maxSkillPoints: 300, tierName: "Artisan", source: "addon", capturedAt: "2026-12-15T18:00:00.000Z" },
    ],
    reputations: [],
    lockouts: [],
    ...overrides,
  };
}

describe("Account Vault analytics", () => {
  it("merges equipped, bag, and bank items with search, duplicate detection, and gap alerts", () => {
    const alt1 = makeChar({});
    const alt2 = makeChar({
      characterId: "char-2",
      firstName: "Wildthorne",
      surname: "Forever",
      classFile: "DRUID",
      currentLevel: 34,
      bagsTotalSlots: 72,
      bagsUsedSlots: 21,
      bagsFreeSlots: 51,
      bankTotalSlots: 24,
      bankUsedSlots: 10,
      bankFreeSlots: 14,
      bankCapturedAt: "2026-12-15T17:00:00.000Z",
      containers: [
        { scope: "bags", bagId: 0, name: "Backpack", totalSlots: 16, usedSlots: 5, bagItemId: null },
        { scope: "bags", bagId: 1, name: "Runecloth Bag", totalSlots: 14, usedSlots: 4, bagItemId: 14046 },
        { scope: "bags", bagId: 2, name: "Runecloth Bag", totalSlots: 14, usedSlots: 4, bagItemId: 14046 },
        { scope: "bags", bagId: 3, name: "Runecloth Bag", totalSlots: 14, usedSlots: 4, bagItemId: 14046 },
        { scope: "bags", bagId: 4, name: "Runecloth Bag", totalSlots: 14, usedSlots: 4, bagItemId: 14046 },
      ],
      items: [
        {
          container: "bank",
          bagId: -1,
          slotId: 3,
          itemId: 14047,
          count: 40,
          name: "Runecloth",
          quality: 1,
          itemLevel: 45,
          isBound: false,
        },
      ],
    });

    const staticItems: Record<number, StaticItemDto> = {
      19364: {
        itemId: 19364,
        name: "Ashkandi, Greatsword of the Brotherhood",
        quality: "EPIC",
        itemLevel: 81,
        inventoryType: "TWOHWEAPON",
        iconUrl: null,
        tooltipData: {},
      },
    };

    const entries = buildUnifiedItemEntries([alt1, alt2], staticItems);
    expect(entries).toHaveLength(3);
    expect(entries[0]?.qualityKey).toBe("epic");

    const filtered = searchVaultItems(entries, { query: "ashkandi", location: "equipped" });
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.itemId).toBe(19364);

    const dups = findDuplicateItems(entries, "multi_alt");
    expect(dups).toHaveLength(1);
    expect(dups[0]?.itemId).toBe(14047);
    expect(dups[0]?.totalCount).toBe(60);
    expect(dups[0]?.distinctCharacters).toBe(2);

    const gearDups = findDuplicateItems(entries, "gear");
    expect(gearDups).toHaveLength(0);

    const gaps = analyzeCapacityGaps([alt1, alt2]);
    expect(gaps[0]?.alerts.some((a) => a.message.includes("empty bag slot"))).toBe(true);
    expect(gaps[0]?.alerts.some((a) => a.message.includes("small bag"))).toBe(true);
    expect(gaps[0]?.alerts.some((a) => a.message.includes("Bank not yet scanned"))).toBe(true);
    expect(gaps[1]?.alerts).toHaveLength(0);

    const currTimeline = buildCurrencyTimelineSeries([alt1, alt2], 1901);
    expect(currTimeline.rows).toHaveLength(2);
    expect(currTimeline.seriesKeys).toContain("Lunicide Moonweaver");

    const profTimeline = buildProfessionTimelineSeries([alt1, alt2], "Blacksmithing");
    expect(profTimeline.rows).toHaveLength(2);
  });
});
