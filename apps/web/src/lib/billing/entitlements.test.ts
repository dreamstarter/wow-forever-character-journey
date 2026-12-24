import { describe, expect, it } from "vitest";
import {
  FREE_TIER_MAX_CHARACTERS,
  FREE_TIER_MAX_SCREENSHOTS,
  evaluateEntitlements,
} from "./entitlements";

describe("billing entitlements", () => {
  it("enforces Free tier limits at 20 cloud screenshots and disables custom themes", () => {
    const freeUnder = evaluateEntitlements({
      planTier: "free",
      subscriptionStatus: null,
      currentPeriodEnd: null,
      activeCharacters: 1,
      cloudScreenshots: 19,
    });
    expect(freeUnder.isSoloPro).toBe(false);
    expect(freeUnder.limits.maxCharacters).toBe(FREE_TIER_MAX_CHARACTERS);
    expect(freeUnder.limits.maxScreenshots).toBe(FREE_TIER_MAX_SCREENSHOTS);
    expect(freeUnder.canUploadScreenshot).toBe(true);
    expect(freeUnder.canUseCustomTheme).toBe(false);

    const freeAtCap = evaluateEntitlements({
      planTier: "free",
      subscriptionStatus: null,
      currentPeriodEnd: null,
      activeCharacters: 2,
      cloudScreenshots: 20,
    });
    expect(freeAtCap.canUploadScreenshot).toBe(false);
  });

  it("unlocks unlimited screenshots, characters, and themes for active Solo Pro", () => {
    const futureDate = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    const pro = evaluateEntitlements({
      planTier: "solo_pro",
      subscriptionStatus: "active",
      currentPeriodEnd: futureDate,
      activeCharacters: 8,
      cloudScreenshots: 250,
      paidKeepsakeCharacterIds: ["char-1"],
    });
    expect(pro.isSoloPro).toBe(true);
    expect(pro.limits.maxCharacters).toBeNull();
    expect(pro.limits.maxScreenshots).toBeNull();
    expect(pro.canUploadScreenshot).toBe(true);
    expect(pro.canUseCustomTheme).toBe(true);
    expect(pro.paidKeepsakeCharacterIds).toEqual(["char-1"]);
  });

  it("falls back to Free when subscription is canceled or expired", () => {
    const pastDate = new Date(Date.now() - 5 * 24 * 3600 * 1000);
    const canceled = evaluateEntitlements({
      planTier: "solo_pro",
      subscriptionStatus: "canceled",
      currentPeriodEnd: pastDate,
      activeCharacters: 1,
      cloudScreenshots: 25,
    });
    expect(canceled.isSoloPro).toBe(false);
    expect(canceled.planTier).toBe("free");
    expect(canceled.canUploadScreenshot).toBe(false);
  });
});
