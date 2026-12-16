import { describe, expect, it } from "vitest";
import {
  evaluateLeaderboardEligibility,
  type LeaderboardCandidate,
} from "./leaderboards";

function makeCandidate(
  overrides?: Partial<LeaderboardCandidate>,
): LeaderboardCandidate {
  return {
    id: "char-1",
    shareId: "share-1",
    region: "us",
    firstName: "Lunicide",
    surname: "Moonweaver",
    slug: "lunicide-moonweaver",
    rulesetSlug: "normal",
    isHardcore: false,
    hcStatus: "alive",
    classFile: "PALADIN",
    raceFile: "Scourge",
    faction: "Horde",
    guildName: "Hearthfire Keepers",
    guildSlug: "hearthfire-keepers",
    guildOptIn: true,
    currentLevel: 60,
    totalPlayedSeconds: 360_000, // 100h
    isPublic: true,
    bnetVerifiedOwner: true,
    leaderboardOptIn: true,
    moderationStatus: "active",
    bnetSyncStatus: "synced",
    bnetSnapshotLevel: 60,
    avatarUrl: null,
    ...overrides,
  };
}

describe("evaluateLeaderboardEligibility (anti-tamper guardrails)", () => {
  it("admits Battle.net verified, Armory-synced active characters with plausible pace", () => {
    const res = evaluateLeaderboardEligibility(makeCandidate());
    expect(res).toEqual({ eligible: true, anomalyFlags: [] });
  });

  it("rejects unverified local characters and flagged/excluded characters", () => {
    expect(
      evaluateLeaderboardEligibility(makeCandidate({ bnetVerifiedOwner: false })),
    ).toMatchObject({
      eligible: false,
      anomalyFlags: expect.arrayContaining(["unverified_owner"]),
    });

    expect(
      evaluateLeaderboardEligibility(makeCandidate({ moderationStatus: "flagged" })),
    ).toMatchObject({
      eligible: false,
      anomalyFlags: expect.arrayContaining(["moderation_flagged"]),
    });
  });

  it("rejects impossible SavedVariables edits and Armory level mismatches", () => {
    const tampered = evaluateLeaderboardEligibility(
      makeCandidate({
        currentLevel: 60,
        totalPlayedSeconds: 18_000, // 5 hours for 1-60
        bnetSnapshotLevel: 12,
      }),
    );

    expect(tampered.eligible).toBe(false);
    expect(tampered.anomalyFlags).toEqual(
      expect.arrayContaining([
        "impossible_1_to_60_pace",
        "implausible_leveling_pace",
        "armory_level_mismatch",
      ]),
    );
  });
});
