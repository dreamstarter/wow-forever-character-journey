import { describe, expect, it } from "vitest";
import { computeReputationExaltedEta } from "./reputation-eta";

describe("computeReputationExaltedEta", () => {
  it("returns null for Exalted factions or single-point histories", () => {
    expect(
      computeReputationExaltedEta([
        {
          factionKey: "argent-dawn",
          factionId: 529,
          factionName: "Argent Dawn",
          standingId: 8,
          standingName: "Exalted",
          currentValue: 999,
          maxValue: 999,
          capturedAt: "2026-12-20T00:00:00.000Z",
        },
        {
          factionKey: "argent-dawn",
          factionId: 529,
          factionName: "Argent Dawn",
          standingId: 8,
          standingName: "Exalted",
          currentValue: 999,
          maxValue: 999,
          capturedAt: "2026-12-25T00:00:00.000Z",
        },
      ]),
    ).toBeNull();

    expect(computeReputationExaltedEta([])).toBeNull();
  });

  it("calculates rep/day velocity and Exalted ETA across standing transitions", () => {
    const eta = computeReputationExaltedEta([
      {
        factionKey: "argent-dawn",
        factionId: 529,
        factionName: "Argent Dawn",
        standingId: 6, // Honored (base 51,000) + 10,000 = 61,000
        standingName: "Honored",
        currentValue: 10_000,
        maxValue: 12_000,
        capturedAt: "2026-12-20T00:00:00.000Z",
      },
      {
        factionKey: "argent-dawn",
        factionId: 529,
        factionName: "Argent Dawn",
        standingId: 7, // Revered (base 63,000) + 3,000 = 66,000 (gained 5,000 in 5 days = 1,000/day)
        standingName: "Revered",
        currentValue: 3_000,
        maxValue: 21_000,
        capturedAt: "2026-12-25T00:00:00.000Z",
      },
    ]);

    expect(eta).not.toBeNull();
    expect(eta?.repPerDay).toBe(1000);
    expect(eta?.remainingToExalted).toBe(18_000);
    expect(eta?.estimatedDays).toBe(18);
  });
});
