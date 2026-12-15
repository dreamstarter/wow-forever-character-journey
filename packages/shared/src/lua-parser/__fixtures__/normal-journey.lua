
HearthAndTrailDB = {
	["schemaVersion"] = 1,
	["settings"] = {
		["autoScreenshotOnLevelUp"] = true,
		["autoScreenshotOnHardcoreDeath"] = true,
		["minLootQuality"] = 2,
		["suppressAutoPlayedChat"] = true,
	},
	["characters"] = {
		["US:Aldric-Stormwind"] = {
			["meta"] = {
				["region"] = "us",
				["firstName"] = "Aldric",
				["surname"] = "Stormwind",
				["slug"] = "aldric-stormwind",
				["classFile"] = "PALADIN",
				["raceFile"] = "Human",
				["faction"] = "Alliance",
				["ruleset"] = "Normal",
				["isHardcore"] = false,
				["rulesetOverride"] = false,
				["lastKnownPlayedSeconds"] = 49120,
				["lastPlayedSync"] = {
					["totalSeconds"] = 48210,
					["uptimeAtSample"] = 1240.5,
				},
			},
			["nextEventSeq"] = 108,
			["nextSnapshotSeq"] = 31,
			["events"] = {
				{
					["seq"] = 101,
					["type"] = "LOGIN",
					["ts"] = 1797280800,
					["level"] = 13,
					["played"] = 47610,
					["money"] = 14200,
					["mapId"] = 1436,
					["x"] = 52.10,
					["y"] = 51.85,
					["zone"] = "Westfall",
					["subzone"] = "Sentinel Hill",
					["payload"] = {},
				}, -- [1]
				{
					["seq"] = 102,
					["type"] = "QUEST_TURN_IN",
					["ts"] = 1797281100,
					["level"] = 13,
					["played"] = 47910,
					["money"] = 16450,
					["mapId"] = 1436,
					["x"] = 56.30,
					["y"] = 47.55,
					["zone"] = "Westfall",
					["subzone"] = "Sentinel Hill",
					["payload"] = {
						["questId"] = 109,
						["xpReward"] = 1150,
						["moneyReward"] = 2250,
					},
				}, -- [2]
				{
					["seq"] = 103,
					["type"] = "LEVEL_UP",
					["ts"] = 1797281400,
					["level"] = 14,
					["played"] = 48210,
					["money"] = 16450,
					["mapId"] = 1436,
					["x"] = 56.42,
					["y"] = 47.18,
					["zone"] = "Westfall",
					["subzone"] = "Sentinel Hill",
					["screenshotRequestedAt"] = 1797281400,
					["payload"] = {
						["previousLevel"] = 13,
					},
				}, -- [3]
				{
					["seq"] = 104,
					["type"] = "MONEY_DELTA",
					["ts"] = 1797281520,
					["level"] = 14,
					["played"] = 48330,
					["money"] = 11450,
					["mapId"] = 1436,
					["x"] = 55.90,
					["y"] = 48.10,
					["zone"] = "Westfall",
					["subzone"] = "Sentinel Hill",
					["payload"] = {
						["deltaCopper"] = -5000,
					},
				}, -- [4]
				{
					["seq"] = 105,
					["type"] = "ZONE_CHANGE",
					["ts"] = 1797281800,
					["level"] = 14,
					["played"] = 48610,
					["money"] = 11450,
					["mapId"] = 1436,
					["x"] = 42.55,
					["y"] = 71.70,
					["zone"] = "Westfall",
					["subzone"] = "Moonbrook",
					["payload"] = {},
				}, -- [5]
				{
					["seq"] = 106,
					["type"] = "ZONE_CHANGE",
					["ts"] = 1797281950,
					["level"] = 14,
					["played"] = 48760,
					["money"] = 11450,
					["zone"] = "The Deadmines",
					["subzone"] = "Goblin Foundry",
					["instanceId"] = 36,
					["instanceName"] = "The Deadmines",
					["payload"] = {
						["difficultyId"] = 1,
					},
				}, -- [6]
				{
					["seq"] = 107,
					["type"] = "LOOT",
					["ts"] = 1797282150,
					["level"] = 14,
					["played"] = 48960,
					["money"] = 12950,
					["zone"] = "The Deadmines",
					["instanceId"] = 36,
					["instanceName"] = "The Deadmines",
					["payload"] = {
						["itemId"] = 5191,
						["quality"] = 3,
						["itemLink"] = "|cff0070dd|Hitem:5191::::::::14:::::::|h[Cruel Barb]|h|r",
					},
				}, -- [7]
				{
					["seq"] = 108,
					["type"] = "LOGOUT",
					["ts"] = 1797282310,
					["level"] = 14,
					["played"] = 49120,
					["money"] = 12950,
					["mapId"] = 1436,
					["x"] = 42.50,
					["y"] = 71.90,
					["zone"] = "Westfall",
					["subzone"] = "Moonbrook",
					["payload"] = {},
				}, -- [8]
			},
			["snapshots"] = {
				{
					["seq"] = 29,
					["ts"] = 1797281402,
					["reason"] = "LEVEL_UP",
					["level"] = 14,
					["played"] = 48212,
					["money"] = 16450,
					["mapId"] = 1436,
					["x"] = 56.42,
					["y"] = 47.18,
					["zone"] = "Westfall",
					["talents"] = {
						["summary"] = "5/0/0",
						["points"] = {
							5, -- [1]
							0, -- [2]
							0, -- [3]
						},
					},
					["equipment"] = {
						[1] = {
							["itemId"] = 1280,
							["enchantId"] = 0,
						},
						[5] = {
							["itemId"] = 2376,
							["enchantId"] = 15,
						},
						[16] = {
							["itemId"] = 2042,
							["enchantId"] = 0,
						},
					},
				}, -- [1]
				{
					["seq"] = 30,
					["ts"] = 1797282310,
					["reason"] = "LOGOUT",
					["level"] = 14,
					["played"] = 49120,
					["money"] = 12950,
					["mapId"] = 1436,
					["x"] = 42.50,
					["y"] = 71.90,
					["zone"] = "Westfall",
					["talents"] = {
						["summary"] = "5/0/0",
						["points"] = { 5, 0, 0 },
					},
					["equipment"] = {
						[16] = {
							["itemId"] = 5191,
							["enchantId"] = 0,
						},
					},
				}, -- [2]
			},
		},
	},
}
