import { describe, expect, it } from "vitest";
import {
  computeCorpseRunYards,
  extractFlightPaths,
  extractHearthChapters,
  extractSkillMilestones,
  parseDuelSystemMessage,
  rollupDuelStats,
  rollupNemesisLedger,
} from "./chronicle-extras";

describe("chronicle-extras (Wave 4D)", () => {
  describe("parseDuelSystemMessage", () => {
    it("parses knockout wins and losses with realm suffixes", () => {
      expect(parseDuelSystemMessage("Lunicide has defeated Arathor in a duel", "Lunicide-Moonweaver")).toEqual({
        outcome: "win",
        opponentName: "Arathor",
        reason: "knockout",
      });
      expect(parseDuelSystemMessage("Arathor has defeated Lunicide-Moonweaver in a duel.", "Lunicide")).toEqual({
        outcome: "loss",
        opponentName: "Arathor",
        reason: "knockout",
      });
    });

    it("parses retreat/flee messages cleanly", () => {
      expect(parseDuelSystemMessage("Arathor has fled from Lunicide in a duel", "Lunicide")).toEqual({
        outcome: "win",
        opponentName: "Arathor",
        reason: "flee",
      });
      expect(parseDuelSystemMessage("Lunicide has fled from Arathor in a duel", "Lunicide")).toEqual({
        outcome: "loss",
        opponentName: "Arathor",
        reason: "flee",
      });
    });

    it("ignores third-party duels and malformed strings", () => {
      expect(parseDuelSystemMessage("Bob has defeated Alice in a duel", "Lunicide")).toBeNull();
      expect(parseDuelSystemMessage("You gained 150 experience.", "Lunicide")).toBeNull();
      expect(parseDuelSystemMessage("", "Lunicide")).toBeNull();
    });
  });

  describe("computeCorpseRunYards", () => {
    it("computes straight-line distance on matching mapId and returns 0 across maps", () => {
      expect(computeCorpseRunYards({ mapId: 1411, x: 10, y: 10 }, { mapId: 1411, x: 13, y: 14 })).toBe(125);
      expect(computeCorpseRunYards({ mapId: 1411, x: 10, y: 10 }, { mapId: 1412, x: 13, y: 14 })).toBe(0);
      expect(computeCorpseRunYards({ mapId: 1411, x: null, y: 10 }, { mapId: 1411, x: 13, y: 14 })).toBe(0);
    });
  });

  describe("rollupNemesisLedger", () => {
    it("counts deaths, ghost time, yards, and ranks top nemesis ignoring Unknown", () => {
      const result = rollupNemesisLedger([
        { eventType: "DEATH", occurredAt: "2026-12-20T10:00:00Z", level: 12, zoneName: "Westfall", payload: { killerName: "Defias Pillager" } },
        { eventType: "CORPSE_RUN", occurredAt: "2026-12-20T10:03:00Z", level: 12, zoneName: "Westfall", payload: { ghostSeconds: 180, corpseRunYards: 420 } },
        { eventType: "DEATH", occurredAt: "2026-12-20T11:00:00Z", level: 13, zoneName: "Westfall", payload: { killerName: "Defias Pillager" } },
        { eventType: "DEATH", occurredAt: "2026-12-20T12:00:00Z", level: 14, zoneName: "Redridge", payload: { killerName: "Unknown" } },
        { eventType: "CORPSE_RUN", occurredAt: "2026-12-20T12:05:00Z", level: 14, zoneName: "Redridge", payload: { ghostSeconds: 300, corpseRunYards: 610 } },
      ]);
      expect(result.totalDeaths).toBe(3);
      expect(result.totalGhostSeconds).toBe(480);
      expect(result.totalCorpseRunYards).toBe(1030);
      expect(result.longestGhostSeconds).toBe(300);
      expect(result.topNemesis?.name).toBe("Defias Pillager");
      expect(result.topNemesis?.kills).toBe(2);
    });
  });

  describe("rollupDuelStats", () => {
    it("calculates streaks, win rate, nemesis rival, and class matchups", () => {
      const stats = rollupDuelStats([
        { outcome: "win", opponentName: "Thane", opponentClass: "WARRIOR", occurredAt: "2026-12-20T01:00:00Z" },
        { outcome: "win", opponentName: "Lyra", opponentClass: "PRIEST", occurredAt: "2026-12-20T02:00:00Z" },
        { outcome: "loss", opponentName: "Vex", opponentClass: "ROGUE", occurredAt: "2026-12-20T03:00:00Z" },
        { outcome: "win", opponentName: "Thane", opponentClass: "WARRIOR", occurredAt: "2026-12-20T04:00:00Z" },
      ]);
      expect(stats.wins).toBe(3);
      expect(stats.losses).toBe(1);
      expect(stats.winRatePct).toBe(75);
      expect(stats.bestWinStreak).toBe(2);
      expect(stats.currentStreak).toBe(1);
      expect(stats.nemesisRival?.name).toBe("Vex");
      expect(stats.classMatchups[0]).toMatchObject({ classFile: "WARRIOR", wins: 2, losses: 0, winRatePct: 100 });
    });
  });

  describe("extractors", () => {
    it("extracts hearth chapters, flight paths, and skill milestones in order", () => {
      const hearth = extractHearthChapters([
        { eventType: "HEARTH_BIND_CHANGE", occurredAt: "2026-12-20T02:00:00Z", level: 10, payload: { bindLocation: "Stormwind City", previousLocation: "Goldshire" } },
        { eventType: "HEARTH_BIND_CHANGE", occurredAt: "2026-12-20T01:00:00Z", level: 1, payload: { bindLocation: "Goldshire", initial: true } },
      ]);
      expect(hearth.map((h) => h.bindLocation)).toEqual(["Goldshire", "Stormwind City"]);

      const flights = extractFlightPaths([
        { eventType: "FLIGHT_PATH", occurredAt: "2026-12-20T03:00:00Z", level: 22, payload: { startZone: "Stormwind", endZone: "Westfall", durationSeconds: 100 } },
      ]);
      expect(flights.totalFlights).toBe(1);
      expect(flights.estimatedAirMiles).toBe(4);

      const skills = extractSkillMilestones([
        { eventType: "MILESTONE_SKILL", occurredAt: "2026-12-20T04:00:00Z", level: 40, payload: { kind: "riding", name: "Apprentice Riding" } },
        { eventType: "MILESTONE_SKILL", occurredAt: "2026-12-20T05:00:00Z", level: 41, payload: { kind: "weapon_skill", skillName: "Swords", threshold: 200 } },
      ]);
      expect(skills).toHaveLength(2);
      expect(skills[0]?.label).toBe("Apprentice Riding");
      expect(skills[1]?.label).toBe("Swords 200");
    });
  });
});
