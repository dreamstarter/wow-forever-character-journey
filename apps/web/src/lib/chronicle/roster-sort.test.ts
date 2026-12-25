import { describe, expect, it } from "vitest";
import { sortRosterCharacters } from "./roster-sort";

describe("sortRosterCharacters", () => {
  const roster = [
    { id: "alt-low", currentLevel: 1, totalPlayedSeconds: 0, firstName: "Wildthorne" },
    { id: "alt-mid", currentLevel: 1, totalPlayedSeconds: 1122, firstName: "Lunazephyr" },
    { id: "main-55", currentLevel: 55, totalPlayedSeconds: 1632816, firstName: "Lunicide" },
    { id: "alt-55-low", currentLevel: 55, totalPlayedSeconds: 500000, firstName: "Aeloria" },
  ];

  it("sorts by level desc, then /played desc, then firstName asc when no main is pinned", () => {
    const sorted = sortRosterCharacters(roster, null);
    expect(sorted.map((c) => c.id)).toEqual([
      "main-55",
      "alt-55-low",
      "alt-mid",
      "alt-low",
    ]);
  });

  it("places the pinned main character first regardless of level or /played", () => {
    const sorted = sortRosterCharacters(roster, "alt-low");
    expect(sorted.map((c) => c.id)).toEqual([
      "alt-low",
      "main-55",
      "alt-55-low",
      "alt-mid",
    ]);
  });

  it("ignores unknown pinnedMainId without mutating the input array", () => {
    const copy = [...roster];
    const sorted = sortRosterCharacters(roster, "non-existent");
    expect(sorted.map((c) => c.id)).toEqual([
      "main-55",
      "alt-55-low",
      "alt-mid",
      "alt-low",
    ]);
    expect(roster).toEqual(copy);
  });
});
