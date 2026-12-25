import { describe, expect, it } from "vitest";
import { mergeEncounterAttempts, mergeGuildRaidNights, type MergeMemberInput } from "./merge-engine";

const MEMBERS: MergeMemberInput[] = [
  { id: "c1", firstName: "Aldric", surname: "Light", classFile: "PALADIN", isHardcore: false, sharePath: "/c/us/aldric-light" },
  { id: "c2", firstName: "Lyra", surname: "Star", classFile: "PRIEST", isHardcore: false, sharePath: "/c/us/lyra-star" },
  { id: "c3", firstName: "Thane", surname: "Iron", classFile: "WARRIOR", isHardcore: true, sharePath: "/c/us/thane-iron" },
  { id: "c4", firstName: "Vex", surname: "Shade", classFile: "ROGUE", isHardcore: false, sharePath: "/c/us/vex-shade" },
];

describe("mergeGuildRaidNights", () => {
  it("merges 3 guildmates' Ragnaros kills within ±120s and pools all screenshots into 1 encounter", () => {
    const t0 = 1797000000;
    const result = mergeGuildRaidNights({
      guildKey: "us:alliance:hearthfire-keepers",
      members: MEMBERS,
      events: [
        {
          id: "e1",
          characterId: "c1",
          eventType: "BOSS_KILL",
          occurredAt: new Date(t0 * 1000),
          level: 60,
          zoneName: "Burning Steppes",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 672, encounterName: "Ragnaros", firstKill: true, party: [{ name: "Lyra", class: "PRIEST" }, { name: "Thane", class: "WARRIOR" }] },
        },
        {
          id: "e2",
          characterId: "c2",
          eventType: "BOSS_KILL",
          occurredAt: new Date((t0 + 45) * 1000),
          level: 60,
          zoneName: "Burning Steppes",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 672, encounterName: "Ragnaros", party: [{ name: "Aldric", class: "PALADIN" }] },
        },
        {
          id: "e3",
          characterId: "c3",
          eventType: "BOSS_KILL",
          occurredAt: new Date((t0 + 110) * 1000),
          level: 60,
          zoneName: "Burning Steppes",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 672, encounterName: "Ragnaros", party: [{ name: "Aldric", class: "PALADIN" }] },
        },
        {
          id: "d1",
          characterId: "c1",
          eventType: "RARE_DROP",
          occurredAt: new Date((t0 + 120) * 1000),
          level: 60,
          zoneName: "Burning Steppes",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { itemId: 17182, itemName: "Eye of Sulfuras", quality: 5 },
        },
      ],
      screenshots: [
        { id: "s1", characterId: "c1", eventId: "e1", capturedAt: new Date(t0 * 1000), caption: null, signedUrl: "https://example.com/1.webp" },
        { id: "s2", characterId: "c2", eventId: "e2", capturedAt: new Date((t0 + 45) * 1000), caption: null, signedUrl: "https://example.com/2.webp" },
        { id: "s3", characterId: "c3", eventId: "e3", capturedAt: new Date((t0 + 110) * 1000), caption: null, signedUrl: "https://example.com/3.webp" },
      ],
    });

    expect(result.totalBossKills).toBe(1);
    expect(result.totalPooledPhotos).toBe(3);
    expect(result.albums).toHaveLength(1);
    const enc = result.albums[0]!.encounters[0]!;
    expect(enc.bossName).toBe("Ragnaros");
    expect(enc.isFirstKill).toBe(true);
    expect(enc.perspectives).toHaveLength(3);
    expect(enc.photos).toHaveLength(3);
    expect(result.albums[0]!.notableDrops[0]?.itemName).toBe("Eye of Sulfuras");
  });

  it("keeps simultaneous split-run groups with disjoint party[] rosters separate", () => {
    const t0 = 1797100000;
    const result = mergeGuildRaidNights({
      guildKey: "us:alliance:split-guild",
      members: MEMBERS,
      events: [
        {
          id: "g1",
          characterId: "c1",
          eventType: "BOSS_KILL",
          occurredAt: new Date(t0 * 1000),
          level: 19,
          zoneName: "Westfall",
          instanceId: 36,
          instanceName: "The Deadmines",
          payload: { encounterId: 639, encounterName: "Edwin VanCleef", party: [{ name: "Lyra", class: "PRIEST" }] },
        },
        {
          id: "g2",
          characterId: "c3",
          eventType: "BOSS_KILL",
          occurredAt: new Date((t0 + 20) * 1000),
          level: 20,
          zoneName: "Westfall",
          instanceId: 36,
          instanceName: "The Deadmines",
          payload: { encounterId: 639, encounterName: "Edwin VanCleef", party: [{ name: "Vex", class: "ROGUE" }] },
        },
      ],
      screenshots: [],
    });

    expect(result.totalBossKills).toBe(2);
    expect(result.albums[0]!.encounters).toHaveLength(2);
  });

  it("merges legacy logs without party[] on matching bossKey + instanceId + ±120s", () => {
    const t0 = 1797200000;
    const result = mergeGuildRaidNights({
      guildKey: "us:alliance:legacy",
      members: MEMBERS,
      events: [
        {
          id: "l1",
          characterId: "c1",
          eventType: "BOSS_KILL",
          occurredAt: new Date(t0 * 1000),
          level: 60,
          zoneName: "Burning Steppes",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 663, encounterName: "Lucifron" },
        },
        {
          id: "l2",
          characterId: "c2",
          eventType: "BOSS_KILL",
          occurredAt: new Date((t0 + 60) * 1000),
          level: 60,
          zoneName: "Burning Steppes",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 663, encounterName: "Lucifron" },
        },
      ],
      screenshots: [],
    });

    expect(result.totalBossKills).toBe(1);
    expect(result.albums[0]!.encounters[0]!.perspectives).toHaveLength(2);
  });

  it("splits raid nights >4h apart into distinct albums and tracks Hardcore deaths", () => {
    const day1 = 1797300000;
    const day2 = day1 + 24 * 3600;
    const result = mergeGuildRaidNights({
      guildKey: "us:alliance:hc-guild",
      members: MEMBERS,
      events: [
        {
          id: "b1",
          characterId: "c1",
          eventType: "BOSS_KILL",
          occurredAt: new Date(day1 * 1000),
          level: 60,
          zoneName: "Burning Steppes",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 664, encounterName: "Magmadar" },
        },
        {
          id: "hc-death",
          characterId: "c3",
          eventType: "DEATH",
          occurredAt: new Date((day1 + 300) * 1000),
          level: 60,
          zoneName: "Molten Core",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { killerName: "Baron Geddon" },
        },
        {
          id: "b2",
          characterId: "c1",
          eventType: "BOSS_KILL",
          occurredAt: new Date(day2 * 1000),
          level: 60,
          zoneName: "Dustwallow Marsh",
          instanceId: 249,
          instanceName: "Onyxia's Lair",
          payload: { encounterId: 1084, encounterName: "Onyxia" },
        },
      ],
      screenshots: [],
    });

    expect(result.albums).toHaveLength(2);
    // Newest first
    expect(result.albums[0]!.instanceName).toBe("Onyxia's Lair");
    expect(result.albums[1]!.deaths).toHaveLength(1);
    expect(result.albums[1]!.deaths[0]!.isHardcore).toBe(true);
    expect(result.albums[1]!.deaths[0]!.killerName).toBe("Baron Geddon");
  });

  it("produces identical merged results regardless of out-of-order upload sequence", () => {
    const t0 = 1797400000;
    const baseEvents = [
      {
        id: "oo-1",
        characterId: "c1",
        eventType: "BOSS_KILL",
        occurredAt: new Date(t0 * 1000),
        level: 60,
        zoneName: "Burning Steppes",
        instanceId: 409,
        instanceName: "Molten Core",
        payload: { encounterId: 670, encounterName: "Golemagg the Incinerator", party: [{ name: "Lyra", class: "PRIEST" }, { name: "Thane", class: "WARRIOR" }] },
      },
      {
        id: "oo-2",
        characterId: "c2",
        eventType: "BOSS_KILL",
        occurredAt: new Date((t0 + 40) * 1000),
        level: 60,
        zoneName: "Burning Steppes",
        instanceId: 409,
        instanceName: "Molten Core",
        payload: { encounterId: 670, encounterName: "Golemagg the Incinerator", party: [{ name: "Aldric", class: "PALADIN" }, { name: "Thane", class: "WARRIOR" }] },
      },
      {
        id: "oo-3",
        characterId: "c3",
        eventType: "BOSS_KILL",
        occurredAt: new Date((t0 + 100) * 1000),
        level: 60,
        zoneName: "Burning Steppes",
        instanceId: 409,
        instanceName: "Molten Core",
        payload: { encounterId: 670, encounterName: "Golemagg the Incinerator", firstKill: true, party: [{ name: "Aldric", class: "PALADIN" }, { name: "Lyra", class: "PRIEST" }] },
      },
    ];
    const baseShots = [
      { id: "os-1", characterId: "c1", eventId: "oo-1", capturedAt: new Date(t0 * 1000), caption: null, signedUrl: "https://example.com/os1.webp" },
      { id: "os-2", characterId: "c2", eventId: "oo-2", capturedAt: new Date((t0 + 40) * 1000), caption: null, signedUrl: "https://example.com/os2.webp" },
      { id: "os-3", characterId: "c3", eventId: "oo-3", capturedAt: new Date((t0 + 100) * 1000), caption: null, signedUrl: "https://example.com/os3.webp" },
    ];

    const chronological = mergeGuildRaidNights({
      guildKey: "us:alliance:order-test",
      members: MEMBERS,
      events: baseEvents,
      screenshots: baseShots,
    });
    const reversed = mergeGuildRaidNights({
      guildKey: "us:alliance:order-test",
      members: MEMBERS,
      events: [baseEvents[2]!, baseEvents[0]!, baseEvents[1]!],
      screenshots: [baseShots[2]!, baseShots[1]!, baseShots[0]!],
    });

    expect(reversed.totalBossKills).toBe(1);
    expect(reversed.totalPooledPhotos).toBe(3);
    expect(reversed.albums[0]!.encounters[0]).toEqual(chronological.albums[0]!.encounters[0]);
  });

  it("enforces exact ±120s window boundary and prevents chaining drift", () => {
    const t0 = 1797500000;
    const boundary = mergeGuildRaidNights({
      guildKey: "us:alliance:boundary",
      members: MEMBERS,
      events: [
        {
          id: "bnd-1",
          characterId: "c1",
          eventType: "BOSS_KILL",
          occurredAt: new Date(t0 * 1000),
          level: 60,
          zoneName: "Molten Core",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 668, encounterName: "Baron Geddon", party: [{ name: "Lyra", class: "PRIEST" }] },
        },
        {
          id: "bnd-120",
          characterId: "c2",
          eventType: "BOSS_KILL",
          occurredAt: new Date((t0 + 120) * 1000),
          level: 60,
          zoneName: "Molten Core",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 668, encounterName: "Baron Geddon", party: [{ name: "Aldric", class: "PALADIN" }] },
        },
        {
          id: "bnd-121",
          characterId: "c3",
          eventType: "BOSS_KILL",
          occurredAt: new Date((t0 + 121) * 1000),
          level: 60,
          zoneName: "Molten Core",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 668, encounterName: "Baron Geddon", party: [{ name: "Aldric", class: "PALADIN" }] },
        },
      ],
      screenshots: [],
    });

    expect(boundary.totalBossKills).toBe(2);
    expect(boundary.albums[0]!.encounters[0]!.perspectives).toHaveLength(2);
    expect(boundary.albums[0]!.encounters[1]!.perspectives).toHaveLength(1);

    const drift = mergeGuildRaidNights({
      guildKey: "us:alliance:drift",
      members: MEMBERS,
      events: [
        {
          id: "dr-0",
          characterId: "c1",
          eventType: "BOSS_KILL",
          occurredAt: new Date(t0 * 1000),
          level: 60,
          zoneName: "Molten Core",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 669, encounterName: "Sulfuron Harbinger", party: [{ name: "Lyra", class: "PRIEST" }] },
        },
        {
          id: "dr-100",
          characterId: "c2",
          eventType: "BOSS_KILL",
          occurredAt: new Date((t0 + 100) * 1000),
          level: 60,
          zoneName: "Molten Core",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 669, encounterName: "Sulfuron Harbinger", party: [{ name: "Aldric", class: "PALADIN" }, { name: "Thane", class: "WARRIOR" }] },
        },
        {
          id: "dr-200",
          characterId: "c3",
          eventType: "BOSS_KILL",
          occurredAt: new Date((t0 + 200) * 1000),
          level: 60,
          zoneName: "Molten Core",
          instanceId: 409,
          instanceName: "Molten Core",
          payload: { encounterId: 669, encounterName: "Sulfuron Harbinger", party: [{ name: "Lyra", class: "PRIEST" }] },
        },
      ],
      screenshots: [],
    });

    expect(drift.totalBossKills).toBe(2);
    expect(drift.albums[0]!.encounters[0]!.perspectives.map((p) => p.characterId)).toEqual(["c1", "c2"]);
    expect(drift.albums[0]!.encounters[1]!.perspectives.map((p) => p.characterId)).toEqual(["c3"]);
  });

  it("matches hyphenated UnitName party entries against member first names", () => {
    const t0 = 1797600000;
    const result = mergeGuildRaidNights({
      guildKey: "us:alliance:hyphen",
      members: MEMBERS,
      events: [
        {
          id: "hy-1",
          characterId: "c1",
          eventType: "BOSS_KILL",
          occurredAt: new Date(t0 * 1000),
          level: 60,
          zoneName: "Dustwallow Marsh",
          instanceId: 249,
          instanceName: "Onyxia's Lair",
          payload: { encounterId: 1084, encounterName: "Onyxia", party: [{ name: "Lyra-Star", class: "PRIEST" }] },
        },
        {
          id: "hy-2",
          characterId: "c2",
          eventType: "BOSS_KILL",
          occurredAt: new Date((t0 + 15) * 1000),
          level: 60,
          zoneName: "Dustwallow Marsh",
          instanceId: 249,
          instanceName: "Onyxia's Lair",
          payload: { encounterId: 1084, encounterName: "Onyxia", party: [{ name: "Aldric-Light", class: "PALADIN" }] },
        },
      ],
      screenshots: [],
    });

    expect(result.totalBossKills).toBe(1);
    expect(result.albums[0]!.encounters[0]!.perspectives).toHaveLength(2);
  });
});

describe("mergeEncounterAttempts (Wave 4B progression)", () => {
  it("deduplicates wipes and kills uploaded out of order by 5 guildmates into accurate pull counts", () => {
    const t0 = 1797700000;
    const allMembers: MergeMemberInput[] = [
      ...MEMBERS,
      { id: "c5", firstName: "Sora", surname: "Dawn", classFile: "MAGE", isHardcore: false, sharePath: "/c/us/sora-dawn" },
    ];
    const sharedParty = [
      { name: "Aldric", class: "PALADIN" },
      { name: "Lyra", class: "PRIEST" },
      { name: "Thane", class: "WARRIOR" },
      { name: "Vex", class: "ROGUE" },
      { name: "Sora", class: "MAGE" },
    ];

    const res = mergeEncounterAttempts({
      members: allMembers,
      attempts: [
        // Uploaded completely out of order!
        { id: "k2", characterId: "c5", encounterId: 1084, encounterName: "Onyxia", instanceId: 249, instanceName: "Onyxia's Lair", success: true, durationSeconds: 222, pullIndex: 3, occurredAt: new Date((t0 + 915) * 1000), party: sharedParty },
        { id: "w2b", characterId: "c4", encounterId: 1084, encounterName: "Onyxia", instanceId: 249, instanceName: "Onyxia's Lair", success: false, durationSeconds: 240, pullIndex: 2, occurredAt: new Date((t0 + 430) * 1000), party: sharedParty },
        { id: "w1a", characterId: "c1", encounterId: 1084, encounterName: "Onyxia", instanceId: 249, instanceName: "Onyxia's Lair", success: false, durationSeconds: 180, pullIndex: 1, occurredAt: new Date(t0 * 1000), party: sharedParty },
        { id: "w1b", characterId: "c2", encounterId: 1084, encounterName: "Onyxia", instanceId: 249, instanceName: "Onyxia's Lair", success: false, durationSeconds: 182, pullIndex: 1, occurredAt: new Date((t0 + 18) * 1000), party: sharedParty },
        { id: "k1", characterId: "c3", encounterId: 1084, encounterName: "Onyxia", instanceId: 249, instanceName: "Onyxia's Lair", success: true, durationSeconds: 220, pullIndex: 3, occurredAt: new Date((t0 + 900) * 1000), party: sharedParty },
        { id: "w2a", characterId: "c1", encounterId: 1084, encounterName: "Onyxia", instanceId: 249, instanceName: "Onyxia's Lair", success: false, durationSeconds: 238, pullIndex: 2, occurredAt: new Date((t0 + 420) * 1000), party: sharedParty },
      ],
    });

    expect(res.totalAttempts).toBe(3);
    expect(res.totalWipes).toBe(2);
    expect(res.bosses).toHaveLength(1);
    const ony = res.bosses[0]!;
    expect(ony.totalPulls).toBe(3);
    expect(ony.wipeCount).toBe(2);
    expect(ony.killCount).toBe(1);
    expect(ony.pullsBeforeFirstKill).toBe(2);
    expect(ony.fastestKillSeconds).toBe(220);
    expect(ony.longestWipeSeconds).toBe(238);
  });
});
