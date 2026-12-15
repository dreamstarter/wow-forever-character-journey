import { describe, expect, it } from "vitest";
import {
  CLASS_COLORS,
  ITEM_QUALITY_META,
  PAPER_DOLL_BOTTOM_SLOTS,
  PAPER_DOLL_LEFT_SLOTS,
  PAPER_DOLL_RIGHT_SLOTS,
  PAPER_DOLL_SLOT_LABELS,
  RULESET_BADGES,
  formatClassName,
  formatCopperText,
  formatPlayed,
  formatRaceName,
  getChronicleSharePath,
  getClassColor,
  getItemQualityMeta,
  getRulesetBadge,
  getWowheadAchievementUrl,
  getWowheadItemUrl,
  splitCopper,
} from "./wow";

describe("copper & played formatting", () => {
  it("splits and formats copper values with clamping and zero-padding", () => {
    expect(splitCopper(1421805)).toEqual({ gold: 142, silver: 18, copper: 5 });
    expect(splitCopper(-500)).toEqual({ gold: 0, silver: 0, copper: 0 });
    expect(splitCopper(Number.NaN)).toEqual({ gold: 0, silver: 0, copper: 0 });

    expect(formatCopperText(1421805)).toBe("142g 18s 05c");
    expect(formatCopperText(1805)).toBe("18s 05c");
    expect(formatCopperText(42)).toBe("42c");
    expect(formatCopperText(0)).toBe("0c");
  });

  it("formats /played seconds into hours/minutes or < 1m", () => {
    expect(formatPlayed(370 * 3600 + 13 * 60)).toBe("370h 13m");
    expect(formatPlayed(42 * 60)).toBe("42m");
    expect(formatPlayed(59)).toBe("< 1m");
    expect(formatPlayed(-10)).toBe("< 1m");
  });
});

describe("class, race, ruleset, quality, and paper-doll helpers", () => {
  it("resolves class colors and formats class and race names", () => {
    expect(CLASS_COLORS.PALADIN).toBe("#F48CBA");
    expect(getClassColor("paladin")).toBe("#F48CBA");
    expect(getClassColor("UNKNOWN")).toBe("#F1EDE4");

    expect(formatClassName("PALADIN")).toBe("Paladin");
    expect(formatRaceName("NightElf")).toBe("Night Elf");
    expect(formatRaceName("BLOOD_ELF")).toBe("Blood Elf");
    expect(formatRaceName("Human")).toBe("Human");
  });

  it("resolves ruleset badges and item quality metadata", () => {
    expect(getRulesetBadge("hardcore")).toEqual(RULESET_BADGES.hardcore);
    expect(getRulesetBadge("RP-PVP")).toEqual(RULESET_BADGES["rp-pvp"]);
    expect(getRulesetBadge("unknown")).toEqual(RULESET_BADGES.normal);

    expect(getItemQualityMeta(3)).toEqual(ITEM_QUALITY_META.rare);
    expect(getItemQualityMeta("4")).toEqual(ITEM_QUALITY_META.epic);
    expect(getItemQualityMeta("LEGENDARY")).toEqual(ITEM_QUALITY_META.legendary);
    expect(getItemQualityMeta(null)).toEqual(ITEM_QUALITY_META.common);
  });

  it("exposes all 19 Classic paper-doll slot labels and layout groups", () => {
    const allSlots = [
      ...PAPER_DOLL_LEFT_SLOTS,
      ...PAPER_DOLL_RIGHT_SLOTS,
      ...PAPER_DOLL_BOTTOM_SLOTS,
    ];
    expect(allSlots).toHaveLength(19);
    expect(new Set(allSlots).size).toBe(19);
    expect(Object.keys(PAPER_DOLL_SLOT_LABELS)).toHaveLength(19);
    expect(PAPER_DOLL_SLOT_LABELS[16]).toBe("Main Hand");
    expect(PAPER_DOLL_SLOT_LABELS[18]).toBe("Ranged / Relic");
  });

  it("computes canonical vs share_id chronicle paths", () => {
    expect(
      getChronicleSharePath({
        region: "US",
        slug: "aldric-stormwind",
        shareId: "share-uuid-1",
        isPublic: true,
        bnetVerifiedOwner: true,
      }),
    ).toBe("/c/us/aldric-stormwind");

    expect(
      getChronicleSharePath({
        region: "us",
        slug: "aldric-stormwind",
        shareId: "share-uuid-1",
        isPublic: true,
        bnetVerifiedOwner: false,
      }),
    ).toBe("/c/s/share-uuid-1");

    expect(
      getChronicleSharePath({
        region: "us",
        slug: "aldric-stormwind",
        shareId: "share-uuid-1",
        isPublic: false,
        bnetVerifiedOwner: true,
      }),
    ).toBe("/c/s/share-uuid-1");
  });

  it("builds Wowhead Forever item and achievement URLs", () => {
    expect(getWowheadItemUrl(19019)).toBe("https://www.wowhead.com/forever/item=19019");
    expect(getWowheadAchievementUrl(773)).toBe(
      "https://www.wowhead.com/forever/achievement=773",
    );
  });
});
