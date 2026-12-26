import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildHashedSyncBatches,
  computeVaultSnapshotHash,
} from "../index";
import {
  LuaParseError,
  extractAccountVaultBatches,
  extractSyncBatches,
  normalizeHearthAndTrailDb,
  parseHearthAndTrailLua,
  parseLuaSavedVariables,
} from "./index";

function loadFixture(name: string): string {
  return readFileSync(resolve(__dirname, "__fixtures__", name), "utf-8");
}

describe("lua-parser fixtures", () => {
  it("parses normal-journey.lua end-to-end and generates deterministic hashed batches", () => {
    const source = loadFixture("normal-journey.lua");
    const parsed = parseHearthAndTrailLua(source);

    expect(parsed.status).toBe("ok");
    expect(parsed.warnings).toEqual([]);
    expect(parsed.db.settings).toEqual({
      autoScreenshotOnLevelUp: true,
      autoScreenshotOnHardcoreDeath: true,
      minLootQuality: 2,
      suppressAutoPlayedChat: true,
    });

    const aldric = parsed.db.characters["US:Aldric-Stormwind"];
    expect(aldric).toBeDefined();
    expect(aldric?.events).toHaveLength(8);
    expect(aldric?.events[3]?.payload).toEqual({ deltaCopper: -5000 });
    expect(aldric?.events[5]?.instanceId).toBe(36);
    expect(aldric?.events[5]?.instanceName).toBe("The Deadmines");
    expect(aldric?.snapshots).toHaveLength(2);
    expect(aldric?.snapshots[0]?.equipment["16"]).toEqual({
      itemId: 2042,
      enchantId: 0,
    });

    const batches = extractSyncBatches(parsed.db, "browser_fsa");
    expect(batches).toHaveLength(1);
    expect(batches[0]?.events).toHaveLength(8);

    const hashedA = buildHashedSyncBatches(parsed.db, "browser_fsa");
    const hashedB = buildHashedSyncBatches(
      parseHearthAndTrailLua(source).db,
      "browser_fsa",
    );
    expect(hashedA).toEqual(hashedB);
    expect(hashedA[0]?.events[0]?.eventHash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashedA[0]?.snapshots[0]?.snapshotHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("parses hardcore-fallen.lua and preserves 1-based equipment slot IDs 1..19", () => {
    const source = loadFixture("hardcore-fallen.lua");
    const parsed = parseHearthAndTrailLua(source);

    expect(parsed.status).toBe("ok");

    const kaelen = parsed.db.characters["US:Kaelen-Duskwood"];
    expect(kaelen?.meta.isHardcore).toBe(true);
    expect(kaelen?.events[0]?.type).toBe("DEATH");
    expect(kaelen?.events[0]?.screenshotRequestedAt).toBe(1797300100);
    expect(kaelen?.events[0]?.payload).toEqual({
      killerName: "Defias Pillager",
    });

    const deathSnap = kaelen?.snapshots[0];
    expect(deathSnap?.reason).toBe("DEATH");
    expect(Object.keys(deathSnap?.equipment ?? {})).toHaveLength(19);
    expect(deathSnap?.equipment["0"]).toBeUndefined();
    expect(deathSnap?.equipment["1"]).toEqual({ itemId: 1001, enchantId: 0 });
    expect(deathSnap?.equipment["19"]).toEqual({ itemId: 1019, enchantId: 0 });

    const bram = parsed.db.characters["EU:Bram-Ironforge"];
    expect(bram?.events[0]?.payload).toEqual({ killerName: "Unknown" });
    expect(bram?.snapshots).toEqual([]);
  });
});

describe("cold-start & empty SavedVariables handling", () => {
  it("handles empty string, nil DB, empty table, and empty characters safely", () => {
    expect(parseHearthAndTrailLua("").status).toBe("empty_or_cold_start");
    expect(
      parseHearthAndTrailLua("HearthAndTrailDB = nil").status,
    ).toBe("empty_or_cold_start");
    expect(parseHearthAndTrailLua("HearthAndTrailDB = {}").status).toBe(
      "empty_or_cold_start",
    );
    expect(
      parseHearthAndTrailLua(
        "HearthAndTrailDB = { schemaVersion = 1, characters = {} }",
      ).status,
    ).toBe("empty_or_cold_start");

    const nilNorm = normalizeHearthAndTrailDb(null);
    expect(nilNorm.status).toBe("empty_or_cold_start");
    expect(nilNorm.warnings[0]).toMatch(/cold-start/i);
  });

  it("coerces empty events/snapshots/equipment/payload tables and warns when all characters are empty", () => {
    const lua = `
      HearthAndTrailDB = {
        schemaVersion = 1,
        characters = {
          ["US:Empty-Hero"] = {
            meta = {
              region = "us",
              firstName = "Empty",
              surname = "Hero",
              slug = "empty-hero",
              classFile = "ROGUE",
              raceFile = "Human",
              faction = "Alliance",
              ruleset = "Normal",
              isHardcore = false,
            },
            events = {},
            snapshots = {},
          },
        },
      }
    `;

    const parsed = parseHearthAndTrailLua(lua);
    expect(parsed.status).toBe("ok");
    expect(parsed.warnings).toHaveLength(1);
    expect(parsed.db.characters["US:Empty-Hero"]?.events).toEqual([]);
    expect(parsed.db.characters["US:Empty-Hero"]?.snapshots).toEqual([]);

    const legacyLua = `
      HearthAndTrailDB = {
        schemaVersion = 1,
        characters = {
          ["US:Legacy-Hero"] = {
            meta = {
              region = "us",
              firstName = "Legacy",
              surname = "Hero",
              slug = "legacy-hero",
              classFile = "PRIEST",
              raceFile = "Human",
              faction = "Alliance",
              ruleset = "Normal",
              isHardcore = false,
            },
            events = {
              {
                seq = 1,
                type = "ZONE_CHANGE",
                ts = 1797280000,
                level = 10,
                instance = { id = 36, name = "The Deadmines", difficultyId = 1 },
                payload = {},
              },
            },
            snapshots = {
              {
                seq = 1,
                ts = 1797280000,
                reason = "LOGOUT",
                level = 10,
                equipment = {},
              },
            },
          },
        },
      }
    `;

    const legacyParsed = parseHearthAndTrailLua(legacyLua);
    const ev = legacyParsed.db.characters["US:Legacy-Hero"]?.events[0];
    expect(ev?.instanceId).toBe(36);
    expect(ev?.instanceName).toBe("The Deadmines");
    expect(ev?.payload).toEqual({ difficultyId: 1 });
    expect(
      legacyParsed.db.characters["US:Legacy-Hero"]?.snapshots[0]?.equipment,
    ).toEqual({});
  });
});

describe("Lua syntax edge cases and error reporting", () => {
  it("supports BOM, comments, long strings, escapes, numbers, semicolons, mixed tables, and nil omission", () => {
    const source = [
      "\uFEFF-- leading comment",
      "--[[ block comment with ]] ignored = 999",
      "--[=[ long block comment with [[nested]] ]=]",
      "TestTable = {",
      '  utf8Bytes = "Caf\\195\\169";',
      '  hexEscape = "\\x41\\x42";',
      '  unicodeEscape = "\\u{2694}";',
      '  quoted = "line1\\nline2\\"\\\\\\\'";',
      "  lineCont = 'hello\\\nworld';",
      "  skipWs = 'a\\z   \n   b';",
      "  longStr = [=[",
      "first line",
      "second [[line]]]=];",
      "  negInt = -42;",
      "  floatVal = .5;",
      "  sciVal = 1.5e-2;",
      "  hexVal = 0x1F;",
      "  omitted = nil;",
      '  "firstPos";',
      '  [2] = "secondPos";',
      "  nested = { 10, 20, 30 };",
      "}",
    ].join("\n");

    const globals = parseLuaSavedVariables(source);
    const tbl = globals.TestTable as Record<string, unknown>;

    expect(tbl.utf8Bytes).toBe("Café");
    expect(tbl.hexEscape).toBe("AB");
    expect(tbl.unicodeEscape).toBe("⚔");
    expect(tbl.quoted).toBe("line1\nline2\"\\'");
    expect(tbl.lineCont).toBe("hello\nworld");
    expect(tbl.skipWs).toBe("ab");
    expect(tbl.longStr).toBe("first line\nsecond [[line]]");
    expect(tbl.negInt).toBe(-42);
    expect(tbl.floatVal).toBe(0.5);
    expect(tbl.sciVal).toBe(0.015);
    expect(tbl.hexVal).toBe(31);
    expect("omitted" in tbl).toBe(false);
    expect(tbl["1"]).toBe("firstPos");
    expect(tbl["2"]).toBe("secondPos");
    expect(tbl.nested).toEqual([10, 20, 30]);
  });

  it("chunks large batches respecting SyncBatch max sizes", () => {
    const events = Array.from({ length: 505 }, (_, i) => ({
      seq: i + 1,
      type: "MONEY_DELTA" as const,
      ts: 1797280000 + i,
      level: 10,
      payload: { deltaCopper: 100 },
    }));

    const batches = extractSyncBatches(
      {
        schemaVersion: 1,
        characters: {
          "US:Bulk-Hero": {
            meta: {
              region: "us",
              firstName: "Bulk",
              surname: "Hero",
              slug: "bulk-hero",
              classFile: "HUNTER",
              raceFile: "NightElf",
              faction: "Alliance",
              ruleset: "Normal",
              isHardcore: false,
            },
            events,
            snapshots: [],
          },
        },
      },
      "node_watcher",
    );

    expect(batches).toHaveLength(2);
    expect(batches[0]?.events).toHaveLength(500);
    expect(batches[1]?.events).toHaveLength(5);
  });

  it("throws LuaParseError with accurate line/column on malformed Lua and excessive nesting", () => {
    const malformed = "HearthAndTrailDB = {\n  bad = 'unterminated\n}";
    let caught: unknown;
    try {
      parseLuaSavedVariables(malformed);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(LuaParseError);
    expect((caught as LuaParseError).line).toBe(2);
    expect((caught as LuaParseError).column).toBe(9);

    const deep = `Deep = ${"{".repeat(65)} 1 ${"}".repeat(65)}`;
    expect(() => parseLuaSavedVariables(deep)).toThrow(LuaParseError);
  });

  it("preserves v0.3.0 item metadata, Forever spec talents, and quest titles", () => {
    const v3Lua = `
      HearthAndTrailDB = {
        schemaVersion = 1,
        characters = {
          ["US:Lunicide-Moonweaver"] = {
            meta = {
              region = "us",
              firstName = "Lunicide",
              surname = "Moonweaver",
              slug = "lunicide-moonweaver",
              classFile = "PALADIN",
              raceFile = "Scourge",
              faction = "Horde",
              ruleset = "Normal",
              isHardcore = false,
            },
            events = {
              {
                seq = 1,
                type = "QUEST_TURN_IN",
                ts = 1797300000,
                level = 52,
                payload = {
                  questId = 7721,
                  questTitle = "Fuel for the Zapping",
                  xpReward = 4400,
                  moneyReward = 7000,
                },
              },
            },
            snapshots = {
              {
                seq = 1,
                ts = 1797300000,
                reason = "GEAR_CHANGE",
                level = 52,
                talents = {
                  summary = "Retribution (43 pts)",
                  specName = "Retribution",
                  specId = 70,
                },
                equipment = {
                  {
                    itemId = 250543,
                    enchantId = 0,
                    name = "Crusader's Crown",
                    quality = 3,
                    itemLevel = 54,
                  },
                },
              },
            },
          },
        },
      }
    `;

    const parsed = parseHearthAndTrailLua(v3Lua);
    const char = parsed.db.characters["US:Lunicide-Moonweaver"];
    expect(char?.events[0]?.payload.questTitle).toBe("Fuel for the Zapping");
    expect(char?.snapshots[0]?.talents?.specName).toBe("Retribution");
    expect(char?.snapshots[0]?.talents?.specId).toBe(70);
    expect(char?.snapshots[0]?.equipment["1"]).toEqual({
      itemId: 250543,
      enchantId: 0,
      name: "Crusader's Crown",
      quality: 3,
      itemLevel: 54,
    });
  });

  it("preserves v0.3.1 lastSavedAt and lastPrunedAt SavedVariables timestamps", () => {
    const v31Lua = `
      HearthAndTrailDB = {
        schemaVersion = 1,
        lastSavedAt = 1797400000,
        characters = {
          ["US:Lunicide-Moonweaver"] = {
            meta = {
              region = "us",
              firstName = "Lunicide",
              surname = "Moonweaver",
              slug = "lunicide-moonweaver",
              classFile = "PALADIN",
              raceFile = "Scourge",
              faction = "Horde",
              ruleset = "Normal",
              isHardcore = false,
              lastSavedAt = 1797400000,
              lastPrunedAt = 1797395000,
            },
            events = {},
            snapshots = {},
          },
        },
      }
    `;

    const parsed = parseHearthAndTrailLua(v31Lua);
    expect(parsed.status).toBe("ok");
    expect(parsed.db.lastSavedAt).toBe(1797400000);
    const meta = parsed.db.characters["US:Lunicide-Moonweaver"]?.meta;
    expect(meta?.lastSavedAt).toBe(1797400000);
    expect(meta?.lastPrunedAt).toBe(1797395000);
  });

  it("parses v0.4.0 Account Vault telemetry, coerces empty Lua subtables, and hashes deterministically", () => {
    const v4Lua = `
      HearthAndTrailDB = {
        schemaVersion = 1,
        lastSavedAt = 1797500000,
        characters = {
          ["US:Lunicide-Moonweaver"] = {
            meta = {
              region = "us",
              firstName = "Lunicide",
              surname = "Moonweaver",
              slug = "lunicide-moonweaver",
              classFile = "PALADIN",
              raceFile = "Scourge",
              faction = "Horde",
              ruleset = "Normal",
              isHardcore = false,
            },
            events = {},
            snapshots = {},
            vault = {
              schemaVersion = 1,
              capturedAt = 1797500000,
              reason = "BANK_CLOSE",
              bagsTotalSlots = 64,
              bagsUsedSlots = 2,
              bankTotalSlots = 24,
              bankUsedSlots = 1,
              bankCapturedAt = 1797499900,
              containers = {
                { scope = "bags", bagId = 0, name = "Backpack", totalSlots = 16, usedSlots = 2 },
                { scope = "bank", bagId = -1, name = "Main Bank", totalSlots = 24, usedSlots = 1 },
              },
              items = {
                { container = "bags", bagId = 0, slotId = 1, itemId = 6948, count = 1, name = "Hearthstone", quality = 1, isBound = true },
                { container = "bank", bagId = -1, slotId = 1, itemId = 13446, count = 5, name = "Major Healing Potion", quality = 1 },
              },
              currencies = {
                { currencyId = 1901, name = "Honor Points", quantity = 3150, maxQuantity = 75000 },
              },
              professions = {
                { name = "Blacksmithing", category = "primary", skillPoints = 290, maxSkillPoints = 300, tierName = "Artisan" },
              },
              reputations = {},
              lockouts = {
                { instanceName = "Molten Core", instanceId = 409, difficultyName = "40 Player", resetAt = 1797700000, locked = true, extended = false, encounterProgress = 4, totalEncounters = 10 },
              },
              collections = {
                mountsCount = 3,
                petsCount = 7,
              },
            },
          },
        },
      }
    `;

    const parsed = parseHearthAndTrailLua(v4Lua);
    expect(parsed.status).toBe("ok");

    const vaultBatches = extractAccountVaultBatches(parsed.db, "browser_fsa");
    expect(vaultBatches).toHaveLength(1);
    const v = vaultBatches[0]!.vault;
    expect(v.bagsTotalSlots).toBe(64);
    expect(v.bankTotalSlots).toBe(24);
    expect(v.containers).toHaveLength(2);
    expect(v.items).toHaveLength(2);
    expect(v.currencies[0]?.name).toBe("Honor Points");
    expect(v.professions[0]?.skillPoints).toBe(290);
    expect(v.reputations).toEqual([]);
    expect(v.lockouts[0]?.instanceName).toBe("Molten Core");
    expect(v.collections).toEqual({ mountsCount: 3, petsCount: 7 });

    // Reordered items/containers & different capturedAt produce the exact same snapshotHash
    const hash1 = computeVaultSnapshotHash({
      characterKey: "US:Lunicide-Moonweaver",
      bagsTotalSlots: v.bagsTotalSlots,
      bagsUsedSlots: v.bagsUsedSlots,
      bankTotalSlots: v.bankTotalSlots,
      bankUsedSlots: v.bankUsedSlots,
      bankCapturedAt: v.bankCapturedAt,
      containers: v.containers,
      items: v.items,
      collections: v.collections,
    });
    const hash2 = computeVaultSnapshotHash({
      characterKey: "US:Lunicide-Moonweaver",
      bagsTotalSlots: v.bagsTotalSlots,
      bagsUsedSlots: v.bagsUsedSlots,
      bankTotalSlots: v.bankTotalSlots,
      bankUsedSlots: v.bankUsedSlots,
      bankCapturedAt: v.bankCapturedAt,
      containers: [...v.containers].reverse(),
      items: [...v.items].reverse(),
      collections: v.collections,
    });
    expect(hash1).toBe(hash2);
    expect(hash1).toMatch(/^[a-f0-9]{64}$/);
  });

  it("parses v0.4.1 guildName and guildRank metadata safely", () => {
    const guildLua = `
      HearthAndTrailDB = {
        schemaVersion = 1,
        characters = {
          ["US:Lunicide-Moonweaver"] = {
            meta = {
              region = "us",
              firstName = "Lunicide",
              surname = "Moonweaver",
              slug = "lunicide-moonweaver",
              classFile = "PALADIN",
              raceFile = "Scourge",
              faction = "Horde",
              guildName = "Hearthfire Keepers",
              guildRank = "Officer",
              ruleset = "Normal",
              isHardcore = false,
            },
            events = {},
            snapshots = {},
          },
        },
      }
    `;

    const parsed = parseHearthAndTrailLua(guildLua);
    expect(parsed.status).toBe("ok");
    const entry = parsed.db?.characters["US:Lunicide-Moonweaver"];
    expect(entry?.meta.guildName).toBe("Hearthfire Keepers");
    expect(entry?.meta.guildRank).toBe("Officer");
  });

  it("parses Schema v2 BOSS_KILL party tagging, RARE_DROP, ZONE_FIRST, and ignores addon bookkeeping tables", () => {
    const v2Lua = `
      HearthAndTrailDB = {
        schemaVersion = 2,
        settings = {
          autoScreenshotOnLevelUp = true,
          autoScreenshotOnHardcoreDeath = true,
          autoScreenshotOnBossKill = true,
          autoScreenshotOnEpicDrop = true,
          cleanHudScreenshot = true,
          minLootQuality = 2,
          suppressAutoPlayedChat = true,
        },
        characters = {
          ["US:Aldric-Stormwind"] = {
            meta = {
              schemaVersion = 2,
              addonVersion = "0.5.0",
              region = "us",
              realm = "US-Normal",
              name = "Aldric-Stormwind",
              firstName = "Aldric",
              surname = "Stormwind",
              slug = "aldric-stormwind",
              class = "PALADIN",
              race = "Human",
              faction = "Alliance",
              guild = "Hearthfire Keepers",
              ruleset = "Normal",
              isHardcore = false,
            },
            visitedZones = {
              ["1436:Westfall:0"] = 1797600000,
            },
            killedBosses = {
              ["639"] = 1797600500,
            },
            events = {
              {
                id = 1,
                seq = 1,
                type = "ZONE_FIRST",
                ts = 1797600000,
                lvl = 15,
                mapID = 1436,
                x = 56.5,
                y = 47.2,
                zone = "Westfall",
                note = "Westfall",
                payload = { firstVisit = true },
              },
              {
                id = 2,
                seq = 2,
                type = "BOSS_KILL",
                ts = 1797600500,
                level = 19,
                mapId = 1436,
                x = 42.6,
                y = 71.7,
                instanceId = 36,
                instanceName = "The Deadmines",
                targetID = 639,
                note = "Edwin VanCleef",
                party = {
                  { name = "Lyra", class = "PRIEST", guild = "Hearthfire Keepers" },
                  { name = "Thane", class = "WARRIOR" },
                },
                screenshotRequestedAt = 1797600500,
                screenshotHint = "WoWScrnShot_122426_120000.jpg",
                payload = { encounterId = 639, firstKill = true },
              },
              {
                id = 3,
                seq = 3,
                type = "RARE_DROP",
                ts = 1797600510,
                level = 19,
                itemID = 5191,
                note = "Cruel Barb",
                payload = { itemId = 5191, quality = 3, itemName = "Cruel Barb" },
              },
            },
            snapshots = {},
          },
        },
      }
    `;

    const parsed = parseHearthAndTrailLua(v2Lua);
    expect(parsed.status).toBe("ok");
    expect(parsed.db.schemaVersion).toBe(2);
    const char = parsed.db.characters["US:Aldric-Stormwind"];
    expect(char?.meta.realm).toBe("US-Normal");
    expect(char?.meta.classFile).toBe("PALADIN");
    expect(char?.meta.guildName).toBe("Hearthfire Keepers");
    expect(char?.events[0]?.type).toBe("ZONE_FIRST");
    expect(char?.events[0]?.level).toBe(15);
    expect(char?.events[0]?.mapId).toBe(1436);
    expect(char?.events[1]?.type).toBe("BOSS_KILL");
    expect(char?.events[1]?.targetId).toBe(639);
    expect(char?.events[1]?.party).toHaveLength(2);
    expect(char?.events[1]?.screenshotHint).toBe("WoWScrnShot_122426_120000.jpg");
    expect(char?.events[2]?.type).toBe("RARE_DROP");
    expect(char?.events[2]?.itemId).toBe(5191);
  });

  it("parses compact Wave 4A breadcrumbs tuples and CLOSE_CALL events while preserving legacy v2 compatibility", () => {
    const wave4aLua = `
      HearthAndTrailDB = {
        schemaVersion = 2,
        settings = {
          trackBreadcrumbs = true,
          trackCloseCalls = true,
          autoScreenshotOnHardcoreCloseCall = true,
        },
        characters = {
          ["US:Vex-Ironheart"] = {
            meta = {
              region = "us",
              firstName = "Vex",
              surname = "Ironheart",
              slug = "vex-ironheart",
              classFile = "WARRIOR",
              raceFile = "Human",
              faction = "Alliance",
              ruleset = "Hardcore",
              isHardcore = true,
            },
            events = {
              {
                id = 1,
                seq = 1,
                type = "CLOSE_CALL",
                ts = 1797600800,
                level = 24,
                mapId = 1433,
                x = 41.2,
                y = 66.5,
                zone = "Redridge Mountains",
                targetId = 446,
                note = "Survived at 7.4% HP vs Blackrock Champion",
                payload = {
                  hp = 48,
                  maxHp = 648,
                  hpPct = 7.41,
                  targetName = "Blackrock Champion",
                  isHardcore = true,
                },
              },
            },
            snapshots = {},
            breadcrumbs = {
              { 1429, 42.1, 65.3, 1797600100, 10 },
              { 1429, 48.5, 67.8, 1797600145, 10 },
              { mapId = 1433, x = 41.2, y = 66.5, ts = 1797600790, level = 24 },
            },
          },
        },
      }
    `;

    const parsed = parseHearthAndTrailLua(wave4aLua);
    expect(parsed.status).toBe("ok");
    const char = parsed.db.characters["US:Vex-Ironheart"];
    expect(char?.events[0]?.type).toBe("CLOSE_CALL");
    expect(char?.breadcrumbs).toEqual([
      { mapId: 1429, x: 42.1, y: 65.3, ts: 1797600100, level: 10 },
      { mapId: 1429, x: 48.5, y: 67.8, ts: 1797600145, level: 10 },
      { mapId: 1433, x: 41.2, y: 66.5, ts: 1797600790, level: 24 },
    ]);

    const batches = extractSyncBatches(parsed.db, "node_watcher");
    expect(batches).toHaveLength(1);
    expect(batches[0]?.breadcrumbs).toHaveLength(3);
  });

  it("parses Wave 4B raid wipes, splits, masterworks, rep rank-ups, recipes, and attunements", () => {
    const wave4bLua = `
      HearthAndTrailDB = {
        schemaVersion = 2,
        characters = {
          ["US:Kael-Forge"] = {
            meta = {
              region = "us",
              firstName = "Kael",
              surname = "Forge",
              slug = "kael-forge",
              classFile = "PALADIN",
              raceFile = "Dwarf",
              faction = "Alliance",
              ruleset = "Normal",
              isHardcore = false,
            },
            knownRecipes = {
              Enchanting = { { recipeId = 20034, name = "Enchant Weapon - Crusader" } },
            },
            repStandings = {
              ["argent-dawn"] = 6,
            },
            events = {
              {
                id = 1,
                seq = 1,
                type = "BOSS_WIPE",
                ts = 1797601000,
                level = 60,
                instanceId = 249,
                instanceName = "Onyxia's Lair",
                payload = { encounterId = 1084, encounterName = "Onyxia", durationSeconds = 195, pullIndex = 1 },
              },
              {
                id = 2,
                seq = 2,
                type = "INSTANCE_SPLIT",
                ts = 1797602400,
                level = 60,
                instanceId = 249,
                instanceName = "Onyxia's Lair",
                payload = { durationSeconds = 1400, deathCount = 1, bossCount = 1, deathless = false },
              },
              {
                id = 3,
                seq = 3,
                type = "CRAFT_MASTERWORK",
                ts = 1797603000,
                level = 60,
                itemID = 12640,
                payload = { itemId = 12640, itemName = "Lionheart Helm", quality = 4 },
              },
              {
                id = 4,
                seq = 4,
                type = "REPUTATION_RANK_UP",
                ts = 1797603600,
                level = 60,
                payload = { factionKey = "argent-dawn", factionName = "Argent Dawn", previousStandingId = 5, standingId = 6, standingName = "Honored" },
              },
            },
            snapshots = {},
            vault = {
              schemaVersion = 1,
              capturedAt = 1797603700,
              recipes = {
                { recipeId = 20034, itemId = 16252, name = "Enchant Weapon - Crusader", profession = "Enchanting", quality = 3 },
              },
              attunements = {
                { key = "onyxia", label = "Onyxia's Lair", completed = true, source = "item" },
                { key = "molten_core", label = "Molten Core", completed = false },
              },
            },
          },
        },
      }
    `;

    const parsed = parseHearthAndTrailLua(wave4bLua);
    expect(parsed.status).toBe("ok");
    const char = parsed.db.characters["US:Kael-Forge"];
    expect(char?.events.map((e) => e.type)).toEqual([
      "BOSS_WIPE",
      "INSTANCE_SPLIT",
      "CRAFT_MASTERWORK",
      "REPUTATION_RANK_UP",
    ]);
    expect(char?.vault?.recipes).toHaveLength(1);
    expect(char?.vault?.recipes?.[0]?.name).toBe("Enchant Weapon - Crusader");
    expect(char?.vault?.attunements).toHaveLength(2);
    expect(char?.vault?.attunements?.[0]?.completed).toBe(true);
  });

  it("parses Wave 4C categorized MONEY_DELTA, AH_TRANSACTION, and CONSUMABLE_SPEND events", () => {
    const wave4cLua = `
      HearthAndTrailDB = {
        schemaVersion = 2,
        characters = {
          ["US:Luna-Goldhand"] = {
            meta = {
              region = "us",
              firstName = "Luna",
              surname = "Goldhand",
              slug = "luna-goldhand",
              classFile = "ROGUE",
              raceFile = "Human",
              faction = "Alliance",
              ruleset = "Normal",
              isHardcore = false,
            },
            events = {
              {
                id = 1,
                seq = 1,
                type = "MONEY_DELTA",
                ts = 1797610000,
                level = 60,
                zone = "Ironforge",
                payload = {
                  deltaCopper = -185000,
                  category = "repair",
                  subCategory = "gear_repair",
                  sessionId = "1797609900",
                },
              },
              {
                id = 2,
                seq = 2,
                type = "AH_TRANSACTION",
                ts = 1797610060,
                level = 60,
                zone = "Ironforge",
                payload = {
                  action = "sold",
                  itemName = "Flask of Supreme Power",
                  sessionId = "1797609900",
                },
              },
              {
                id = 3,
                seq = 3,
                type = "AH_TRANSACTION",
                ts = 1797610090,
                level = 60,
                zone = "Ironforge",
                payload = {
                  action = "payout",
                  amountCopper = 950000,
                  sessionId = "1797609900",
                },
              },
              {
                id = 4,
                seq = 4,
                type = "CONSUMABLE_SPEND",
                ts = 1797610200,
                level = 60,
                instanceId = 409,
                instanceName = "Molten Core",
                payload = {
                  source = "use",
                  category = "flask",
                  spellId = 17628,
                  itemName = "Flask of Supreme Power",
                  instanceId = 409,
                  instanceName = "Molten Core",
                },
              },
            },
            snapshots = {},
          },
        },
      }
    `;

    const parsed = parseHearthAndTrailLua(wave4cLua);
    expect(parsed.status).toBe("ok");
    const char = parsed.db.characters["US:Luna-Goldhand"];
    expect(char?.events.map((e) => e.type)).toEqual([
      "MONEY_DELTA",
      "AH_TRANSACTION",
      "AH_TRANSACTION",
      "CONSUMABLE_SPEND",
    ]);
    expect(char?.events[0]?.payload.category).toBe("repair");
    expect(char?.events[1]?.payload.action).toBe("sold");
    expect(char?.events[2]?.payload.amountCopper).toBe(950000);
    expect(char?.events[3]?.payload.category).toBe("flask");
  });

  it("parses Wave 4D chronicle extra events, vault collections arrays, and strips addon-only bookkeeping", () => {
    const wave4dLua = `
      HearthAndTrailDB = {
        schemaVersion = 2,
        characters = {
          ["US:Lunicide-Moonweaver"] = {
            meta = {
              schemaVersion = 2,
              addonVersion = "0.13.0",
              region = "us",
              firstName = "Lunicide",
              surname = "Moonweaver",
              slug = "lunicide-moonweaver",
              classFile = "PALADIN",
              raceFile = "Scourge",
              faction = "Horde",
              ruleset = "Normal",
              isHardcore = false,
            },
            lastBindLocation = "Gadgetzan",
            nemesis = { ["Defias Pillager"] = { count = 2, lastAt = 1797610000 } },
            recordedMilestones = { ["spell:blink"] = 1797610000 },
            skillMilestones = { _seeded = true, swords = 200 },
            knownCollections = { _seeded = true, mounts = { ["1"] = true } },
            events = {
              { id = 1, seq = 1, type = "HEARTH_BIND_CHANGE", ts = 1797610000, level = 44, payload = { bindLocation = "Gadgetzan" } },
              { id = 2, seq = 2, type = "FLIGHT_PATH", ts = 1797610100, level = 44, payload = { startZone = "Orgrimmar", endZone = "Gadgetzan", durationSeconds = 210 } },
              { id = 3, seq = 3, type = "MILESTONE_SKILL", ts = 1797610200, level = 44, payload = { kind = "weapon_skill", skillName = "Swords", threshold = 200 } },
              { id = 4, seq = 4, type = "CORPSE_RUN", ts = 1797610300, level = 44, payload = { ghostSeconds = 95, corpseRunYards = 310 } },
              { id = 5, seq = 5, type = "DUEL_RESULT", ts = 1797610400, level = 44, payload = { outcome = "win", opponentName = "Thane", opponentClass = "WARRIOR", reason = "knockout" } },
              { id = 6, seq = 6, type = "COLLECTION_EARNED", ts = 1797610500, level = 44, payload = { kind = "mount", collectionId = 71, name = "Summon Warhorse" } },
            },
            snapshots = {},
            vault = {
              schemaVersion = 1,
              capturedAt = 1797610600,
              collections = {
                mountsCount = 1,
                petsCount = 1,
                titlesCount = 1,
                mounts = { { id = 71, name = "Summon Warhorse" } },
                pets = { { id = 42, name = "Black Tabby" } },
                titles = { { id = 5, name = "Private %s" } },
              },
            },
          },
        },
      }
    `;

    const parsed = parseHearthAndTrailLua(wave4dLua);
    expect(parsed.status).toBe("ok");
    const char = parsed.db.characters["US:Lunicide-Moonweaver"];
    expect(char?.events.map((e) => e.type)).toEqual([
      "HEARTH_BIND_CHANGE",
      "FLIGHT_PATH",
      "MILESTONE_SKILL",
      "CORPSE_RUN",
      "DUEL_RESULT",
      "COLLECTION_EARNED",
    ]);
    expect(char?.vault?.collections?.titlesCount).toBe(1);
    expect(char?.vault?.collections?.mounts?.[0]?.name).toBe("Summon Warhorse");
    expect(char?.vault?.collections?.pets?.[0]?.name).toBe("Black Tabby");
    expect(char?.vault?.collections?.titles?.[0]?.name).toBe("Private %s");
  });
});
