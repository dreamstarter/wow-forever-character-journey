local addonName, HT = ...

local coreFrame = CreateFrame("Frame", "HearthAndTrailCoreFrame")
HT.coreFrame = coreFrame

--- Defensively initializes `HearthAndTrailDB` without overwriting existing keys
--- so WoW: Forever cold-start SavedVariables hiccups never wipe stored history.
function HT.EnsureDatabase()
  HearthAndTrailDB = type(HearthAndTrailDB) == "table" and HearthAndTrailDB or {}
  local hasExistingChars = type(HearthAndTrailDB.characters) == "table" and next(HearthAndTrailDB.characters) ~= nil
  if HearthAndTrailDB.schemaVersion == nil then
    -- Preserve v1 marker when upgrading legacy SavedVariables so HT.MigrateDatabase() runs.
    HearthAndTrailDB.schemaVersion = hasExistingChars and 1 or HT.SCHEMA_VERSION
  end
  HearthAndTrailDB.settings = type(HearthAndTrailDB.settings) == "table" and HearthAndTrailDB.settings or {}
  HearthAndTrailDB.characters = type(HearthAndTrailDB.characters) == "table" and HearthAndTrailDB.characters or {}

  local settings = HearthAndTrailDB.settings
  if settings.autoScreenshotOnLevelUp == nil then
    settings.autoScreenshotOnLevelUp = true
  end
  if settings.autoScreenshotOnHardcoreDeath == nil then
    settings.autoScreenshotOnHardcoreDeath = true
  end
  if settings.autoScreenshotOnBossKill == nil then
    settings.autoScreenshotOnBossKill = true
  end
  if settings.autoScreenshotOnEpicDrop == nil then
    settings.autoScreenshotOnEpicDrop = true
  end
  if settings.cleanHudScreenshot == nil then
    settings.cleanHudScreenshot = true
  end
  if settings.minLootQuality == nil then
    settings.minLootQuality = 2
  end
  if settings.suppressAutoPlayedChat == nil then
    settings.suppressAutoPlayedChat = true
  end
end

--- Returns the global addon settings table, initialized defensively.
function HT.GetSettings()
  HT.EnsureDatabase()
  return HearthAndTrailDB.settings
end

--- Returns the current character's SavedVariables entry, initializing missing
--- subtables defensively without clobbering existing records.
function HT.GetCharacterEntry()
  HT.EnsureDatabase()
  local identity = HT.GetCharacterIdentity()
  local characters = HearthAndTrailDB.characters

  local entry = characters[identity.key]
  if type(entry) ~= "table" then
    entry = {}
    characters[identity.key] = entry
  end

  local detectedRuleset, detectedHc = HT.DetectRulesetInfo()
  local classOk, _, classFile = HT.SafeCall(UnitClass, "player")
  local raceOk, _, raceFile = HT.SafeCall(UnitRace, "player")
  local factionOk, faction = HT.SafeCall(UnitFactionGroup, "player")
  local guildInfo = type(HT.GetGuildInfoSafe) == "function" and HT.GetGuildInfoSafe() or nil

  if type(entry.meta) ~= "table" then
    entry.meta = {}
  end

  local meta = entry.meta
  meta.schemaVersion = HT.SCHEMA_VERSION
  meta.addonVersion = HT.ADDON_VERSION
  meta.region = identity.region
  meta.firstName = identity.firstName
  meta.surname = identity.surname
  meta.slug = identity.slug
  meta.name = identity.firstName .. "-" .. identity.surname
  meta.classFile = (classOk and HT.SafeString(classFile, nil)) or HT.SafeString(meta.classFile, "UNKNOWN")
  meta.class = meta.classFile
  meta.raceFile = (raceOk and HT.SafeString(raceFile, nil)) or HT.SafeString(meta.raceFile, "UNKNOWN")
  meta.race = meta.raceFile
  meta.faction = (factionOk and HT.SafeString(faction, nil)) or HT.SafeString(meta.faction, "Neutral")

  if type(guildInfo) == "table" then
    if guildInfo.guildName then
      meta.guildName = guildInfo.guildName
      meta.guild = guildInfo.guildName
      meta.guildRank = guildInfo.guildRank
    elseif guildInfo.inGuild == false then
      meta.guildName = nil
      meta.guild = nil
      meta.guildRank = nil
    end
  end

  if meta.rulesetOverride ~= true then
    local normalizedRuleset, normalizedHc = HT.NormalizeRuleset(detectedRuleset)
    meta.ruleset = normalizedRuleset or HT.SafeString(meta.ruleset, "Normal")
    if detectedHc ~= nil then
      meta.isHardcore = detectedHc
    elseif meta.isHardcore == nil then
      meta.isHardcore = false
    end
  else
    meta.ruleset = HT.SafeString(meta.ruleset, "Normal")
    meta.isHardcore = meta.isHardcore == true
  end

  if type(HT.GetRealmLabel) == "function" then
    meta.realm = HT.GetRealmLabel(identity.regionUpper, meta.ruleset)
  else
    meta.realm = HT.SafeString(meta.realm, identity.regionUpper .. "-" .. meta.ruleset)
  end

  entry.events = type(entry.events) == "table" and entry.events or {}
  entry.snapshots = type(entry.snapshots) == "table" and entry.snapshots or {}
  entry.visitedZones = type(entry.visitedZones) == "table" and entry.visitedZones or {}
  entry.killedBosses = type(entry.killedBosses) == "table" and entry.killedBosses or {}
  entry.nextEventSeq = HT.SafeNumber(entry.nextEventSeq, #entry.events)
  entry.nextSnapshotSeq = HT.SafeNumber(entry.nextSnapshotSeq, #entry.snapshots)

  return entry, identity.key
end

--- Returns monotonically increasing interpolated `/played` seconds if anchored in this session,
--- falling back to `lastKnownPlayedSeconds` / `lastPlayedSync.totalSeconds`.
function HT.GetInterpolatedPlayedSeconds(entry)
  local meta = entry.meta or {}
  local lastKnown = HT.SafeNumber(meta.lastKnownPlayedSeconds, nil)
  if lastKnown == nil and type(meta.lastPlayedSync) == "table" then
    lastKnown = HT.SafeNumber(meta.lastPlayedSync.totalSeconds, nil)
  end

  local computed = lastKnown
  if type(HT.runtimePlayedAnchor) == "table" then
    local anchorTotal = HT.SafeNumber(HT.runtimePlayedAnchor.totalSeconds, nil)
    local anchorUptime = HT.SafeNumber(HT.runtimePlayedAnchor.uptimeAtSample, nil)
    if anchorTotal and anchorUptime then
      local elapsed = math.max(0, HT.GetUptime() - anchorUptime)
      computed = math.floor(anchorTotal + elapsed)
    end
  end

  if computed == nil then
    return nil
  end

  if lastKnown and computed < lastKnown then
    computed = math.floor(lastKnown)
  else
    computed = math.floor(computed)
  end

  if lastKnown == nil or computed > lastKnown then
    meta.lastKnownPlayedSeconds = computed
  end

  return computed
end

--- Allocates a strictly monotonic sequence ID for `entry.events`.
function HT.NextEventSeq(entry)
  local currentMax = math.max(HT.SafeNumber(entry.nextEventSeq, 0), #entry.events)
  local nextSeq = math.floor(currentMax) + 1
  entry.nextEventSeq = nextSeq
  return nextSeq
end

--- Allocates a strictly monotonic sequence ID for `entry.snapshots`.
function HT.NextSnapshotSeq(entry)
  local currentMax = math.max(HT.SafeNumber(entry.nextSnapshotSeq, 0), #entry.snapshots)
  local nextSeq = math.floor(currentMax) + 1
  entry.nextSnapshotSeq = nextSeq
  return nextSeq
end

--- Builds a canonical journey event, appends it to `entry.events`, and returns it.
function HT.AppendEvent(eventType, payload, overrides)
  local entry = HT.GetCharacterEntry()
  local opt = type(overrides) == "table" and overrides or {}

  local levelOk, rawLevel = HT.SafeCall(UnitLevel, "player")
  local detectedLevel = levelOk and HT.SafeNumber(rawLevel, 1) or 1
  local level = math.floor(math.max(1, HT.SafeNumber(opt.level, detectedLevel)))

  local moneyOk, rawMoney = HT.SafeCall(GetMoney)
  local money = math.floor(math.max(0, HT.SafeNumber(opt.money, moneyOk and HT.SafeNumber(rawMoney, 0) or 0)))

  local loc = HT.GetLocationInfo()
  local played = opt.played ~= nil and HT.SafeNumber(opt.played, nil) or HT.GetInterpolatedPlayedSeconds(entry)
  if played ~= nil then
    played = math.floor(math.max(0, played))
  end

  local seq = HT.NextEventSeq(entry)
  local targetId = HT.SafeNumber(opt.targetId, nil)
  local itemId = HT.SafeNumber(opt.itemId, nil)
  local party = (type(opt.party) == "table" and #opt.party > 0) and opt.party or nil

  local eventRecord = {
    id = seq,
    seq = seq,
    type = eventType,
    ts = HT.SafeNumber(opt.ts, HT.GetTimestamp()),
    level = level,
    played = played,
    money = money,
    mapId = loc.mapId,
    x = loc.x,
    y = loc.y,
    zone = loc.zone,
    subzone = loc.subzone,
    instanceId = loc.instanceId,
    instanceName = loc.instanceName,
    targetId = targetId and math.floor(targetId) or nil,
    itemId = itemId and math.floor(itemId) or nil,
    note = HT.SafeString(opt.note, nil),
    party = party,
    screenshotRequestedAt = HT.SafeNumber(opt.screenshotRequestedAt, nil),
    screenshotHint = HT.SafeString(opt.screenshotHint, nil),
    payload = type(payload) == "table" and payload or {},
  }

  table.insert(entry.events, eventRecord)
  return eventRecord
end

coreFrame:RegisterEvent("ADDON_LOADED")
coreFrame:SetScript("OnEvent", function(_, eventName, loadedAddon)
  if eventName == "ADDON_LOADED" and loadedAddon == addonName then
    HT.coldStartDetected = (
      type(HearthAndTrailDB) ~= "table"
      or type(HearthAndTrailDB.characters) ~= "table"
      or next(HearthAndTrailDB.characters) == nil
    )
    HT.SafeCall(HT.EnsureDatabase)
    if type(HT.MigrateDatabase) == "function" then
      HT.SafeCall(HT.MigrateDatabase)
    end
  end
end)

local LOOT_QUALITY_NAMES = {
  [0] = "Poor",
  [1] = "Common",
  [2] = "Uncommon+",
  [3] = "Rare+",
  [4] = "Epic+",
  [5] = "Legendary",
}

local function PrintStatus()
  local entry, charKey = HT.GetCharacterEntry()
  local settings = HT.GetSettings()
  local levelOk, rawLevel = HT.SafeCall(UnitLevel, "player")
  local level = math.floor(math.max(1, levelOk and HT.SafeNumber(rawLevel, 1) or 1))
  local moneyOk, rawMoney = HT.SafeCall(GetMoney)
  local money = math.floor(math.max(0, moneyOk and HT.SafeNumber(rawMoney, 0) or 0))
  local played = HT.GetInterpolatedPlayedSeconds(entry)
  local rulesetTag = entry.meta.isHardcore and "|cffff4444[HARDCORE]|r" or ("[" .. tostring(entry.meta.ruleset) .. "]")

  local pendingShots = 0
  for _, ev in ipairs(entry.events) do
    if type(ev) == "table" and HT.SafeNumber(ev.screenshotRequestedAt, nil) ~= nil then
      pendingShots = pendingShots + 1
    end
  end

  local lastSavedEpoch = HT.SafeNumber(
    entry.meta.lastSavedAt or (type(HearthAndTrailDB) == "table" and HearthAndTrailDB.lastSavedAt or nil),
    nil
  )
  if not lastSavedEpoch then
    for i = #entry.events, 1, -1 do
      local ev = entry.events[i]
      if type(ev) == "table" and ev.type == "LOGOUT" then
        local logoutTs = HT.SafeNumber(ev.ts, nil)
        if logoutTs and logoutTs > 0 then
          lastSavedEpoch = logoutTs
          break
        end
      end
    end
  end
  local lastWriteText = (lastSavedEpoch and HT.FormatTimestamp(lastSavedEpoch)) or "awaiting first /reload or logout"

  local lastPrunedEpoch = HT.SafeNumber(entry.meta.lastPrunedAt, nil)
  local cloudSyncText
  if not lastSavedEpoch then
    cloudSyncText = "awaiting first /reload or logout"
  elseif lastPrunedEpoch then
    cloudSyncText = "synced & pruned " .. (HT.FormatTimestamp(lastPrunedEpoch) or tostring(lastPrunedEpoch))
  else
    cloudSyncText = "ready on disk — check /sync or Watcher"
  end

  local guildTag = HT.SafeString(entry.meta.guildName, nil)
  local guildSuffix = guildTag and string.format(" <%s>", guildTag) or ""

  HT.Print(
    string.format(
      "v%s | %s %s (Lv %d)%s | Gold: %s | /played: %s",
      HT.ADDON_VERSION,
      charKey,
      rulesetTag,
      level,
      guildSuffix,
      HT.FormatCopper(money),
      played and HT.FormatDuration(played) or "syncing..."
    )
  )
  HT.Print(
    string.format(
      "Events: %d | Snapshots: %d | Pending shots: %d | Last SV write: %s",
      #entry.events,
      #entry.snapshots,
      pendingShots,
      lastWriteText
    )
  )
  HT.Print(
    string.format(
      "Autoshot: %s | Loot: %s | Cloud sync: %s",
      settings.autoScreenshotOnLevelUp ~= false and "ON" or "OFF",
      LOOT_QUALITY_NAMES[settings.minLootQuality] or tostring(settings.minLootQuality),
      cloudSyncText
    )
  )

  if HT.coldStartDetected and level > 1 and #entry.events <= 2 then
    HT.Print(
      string.format(
        "|cffffcc00WARN:|r Fresh/empty SavedVariables detected on Lv %d — verify cloud history or local .bak backups before pruning.",
        level
      )
    )
  elseif #entry.events >= 2000 or #entry.snapshots >= 400 then
    HT.Print(
      string.format(
        "|cffffcc00WARN:|r Large local buffer (%d events / %d snapshots) — sync first, then run /hat prune-synced confirm.",
        #entry.events,
        #entry.snapshots
      )
    )
  end

  if type(entry.vault) == "table" then
    local v = entry.vault
    local bankStatus = (v.bankTotalSlots and v.bankTotalSlots > 0)
      and string.format("%d/%d", v.bankUsedSlots or 0, v.bankTotalSlots)
      or "visit bank"
    HT.Print(
      string.format(
        "Vault: Bags %d/%d | Bank %s | Currencies %d | Profs %d | Lockouts %d",
        v.bagsUsedSlots or 0,
        v.bagsTotalSlots or 0,
        bankStatus,
        type(v.currencies) == "table" and #v.currencies or 0,
        type(v.professions) == "table" and #v.professions or 0,
        type(v.lockouts) == "table" and #v.lockouts or 0
      )
    )
  end

  HT.Print("Help: /ht export • /hat help • /hat vault • /hat screenshot [note]")
end

local function PrintHelp()
  HT.Print("Commands (/hat or /ht):")
  HT.Print("  /ht status - Show character & tracking status")
  HT.Print("  /ht export - Open compressed Chronicle export box (Ctrl+C)")
  HT.Print("  /ht vault - Scan bags, cached bank, currencies, professions, reps & lockouts")
  HT.Print("  /ht screenshot [note] - Capture clean screenshot & timeline marker")
  HT.Print("  /ht autoshot [on|off|clean|boss|epic] - Toggle auto-screenshots & clean HUD")
  HT.Print("  /ht loot [2|3|4|uncommon|rare|epic] - Set minimum loot quality")
  HT.Print("  /ht ruleset [normal|pvp|rp|rp-pvp|hardcore] - Override ruleset")
  HT.Print("  /ht snapshot - Capture immediate gear & talent snapshot")
  HT.Print("  /ht prune-synced [confirm] - Keep latest 25 events & 5 snapshots after syncing")
end

SLASH_HEARTHANDTRAIL1 = "/hat"
SLASH_HEARTHANDTRAIL2 = "/ht"
SlashCmdList["HEARTHANDTRAIL"] = function(msg)
  local trimmed = string.gsub(tostring(msg or ""), "^%s+", "")
  trimmed = string.gsub(trimmed, "%s+$", "")
  local cmd, rest = string.match(trimmed, "^(%S+)%s*(.-)$")
  cmd = cmd and string.lower(cmd) or "status"

  if cmd == "" or cmd == "status" then
    PrintStatus()
  elseif cmd == "export" then
    if type(HT.ShowExportFrame) == "function" then
      HT.ShowExportFrame()
    else
      HT.Print("Export UI is not loaded.")
    end
  elseif cmd == "screenshot" or cmd == "shot" then
    local ev = HT.TriggerManualScreenshot(rest ~= "" and rest or nil)
    HT.Print(string.format("Screenshot captured (event #%d).", ev.seq))
  elseif cmd == "autoshot" then
    local settings = HT.GetSettings()
    local arg = string.lower(rest or "")
    if arg == "on" or arg == "true" or arg == "1" then
      settings.autoScreenshotOnLevelUp = true
      HT.Print("Auto-screenshot on level-up: ON")
    elseif arg == "off" or arg == "false" or arg == "0" then
      settings.autoScreenshotOnLevelUp = false
      HT.Print("Auto-screenshot on level-up: OFF")
    elseif arg == "clean" then
      settings.cleanHudScreenshot = not (settings.cleanHudScreenshot ~= false)
      HT.Print("Clean HUD auto-screenshot (hides UI out of combat): " .. (settings.cleanHudScreenshot and "ON" or "OFF"))
    elseif arg == "boss" then
      settings.autoScreenshotOnBossKill = not (settings.autoScreenshotOnBossKill ~= false)
      HT.Print("Auto-screenshot on boss kill: " .. (settings.autoScreenshotOnBossKill and "ON" or "OFF"))
    elseif arg == "epic" then
      settings.autoScreenshotOnEpicDrop = not (settings.autoScreenshotOnEpicDrop ~= false)
      HT.Print("Auto-screenshot on epic+ drop: " .. (settings.autoScreenshotOnEpicDrop and "ON" or "OFF"))
    else
      settings.autoScreenshotOnLevelUp = not (settings.autoScreenshotOnLevelUp ~= false)
      HT.Print("Auto-screenshot on level-up: " .. (settings.autoScreenshotOnLevelUp and "ON" or "OFF"))
    end
  elseif cmd == "loot" then
    local settings = HT.GetSettings()
    local arg = string.lower(rest or "")
    local map = {
      ["0"] = 0, poor = 0,
      ["1"] = 1, common = 1,
      ["2"] = 2, uncommon = 2, green = 2,
      ["3"] = 3, rare = 3, blue = 3,
      ["4"] = 4, epic = 4, purple = 4,
      ["5"] = 5, legendary = 5,
    }
    if map[arg] ~= nil then
      settings.minLootQuality = map[arg]
      HT.Print("Minimum loot filter set to: " .. (LOOT_QUALITY_NAMES[map[arg]] or tostring(map[arg])))
    else
      HT.Print("Current loot filter: " .. (LOOT_QUALITY_NAMES[settings.minLootQuality] or tostring(settings.minLootQuality)) .. " (use: 2|3|4|uncommon|rare|epic)")
    end
  elseif cmd == "ruleset" then
    local entry = HT.GetCharacterEntry()
    if not rest or rest == "" then
      HT.Print(string.format("Current ruleset: %s (Hardcore=%s)", tostring(entry.meta.ruleset), tostring(entry.meta.isHardcore)))
      return
    end
    local normalized, isHc = HT.NormalizeRuleset(rest)
    if normalized then
      entry.meta.ruleset = normalized
      entry.meta.isHardcore = isHc
      entry.meta.rulesetOverride = true
      HT.Print(string.format("Ruleset overridden to %s (Hardcore=%s).", normalized, tostring(isHc)))
    else
      HT.Print("Unknown ruleset. Use: normal, pvp, rp, rp-pvp, or hardcore")
    end
  elseif cmd == "snapshot" then
    local snap = HT.CaptureSnapshot("GEAR_CHANGE")
    local count = 0
    for _ in pairs(snap.equipment) do
      count = count + 1
    end
    HT.Print(string.format("Captured snapshot #%d (%d equipped slots).", snap.seq, count))
  elseif cmd == "vault" then
    if type(HT.CaptureVaultSnapshot) == "function" then
      local v = HT.CaptureVaultSnapshot("MANUAL")
      local bankText = (v.bankTotalSlots and v.bankTotalSlots > 0)
        and string.format("%d/%d", v.bankUsedSlots or 0, v.bankTotalSlots)
        or "visit bank to cache"
      HT.Print(
        string.format(
          "Vault captured — Bags: %d/%d | Bank: %s | Items: %d | Currencies: %d | Profs: %d | Reps: %d | Lockouts: %d",
          v.bagsUsedSlots or 0,
          v.bagsTotalSlots or 0,
          bankText,
          type(v.items) == "table" and #v.items or 0,
          type(v.currencies) == "table" and #v.currencies or 0,
          type(v.professions) == "table" and #v.professions or 0,
          type(v.reputations) == "table" and #v.reputations or 0,
          type(v.lockouts) == "table" and #v.lockouts or 0
        )
      )
    else
      HT.Print("Vault scanner is not loaded.")
    end
  elseif cmd == "prune-synced" or cmd == "prune" then
    local entry = HT.GetCharacterEntry()
    local totalEvents = #entry.events
    local totalSnaps = #entry.snapshots
    local arg = string.lower(rest or "")
    if arg ~= "confirm" then
      HT.Print(
        string.format(
          "Current local buffer: %d events, %d snapshots. Sync first, then run '/hat prune-synced confirm' to retain only the latest 25 events & 5 snapshots (preserving monotonic sequence IDs).",
          totalEvents,
          totalSnaps
        )
      )
      return
    end

    local keepEvents = {}
    local startEv = math.max(1, totalEvents - 24)
    for i = startEv, totalEvents do
      table.insert(keepEvents, entry.events[i])
    end

    local keepSnaps = {}
    local startSnap = math.max(1, totalSnaps - 4)
    for i = startSnap, totalSnaps do
      table.insert(keepSnaps, entry.snapshots[i])
    end

    entry.events = keepEvents
    entry.snapshots = keepSnaps
    entry.nextEventSeq = math.max(HT.SafeNumber(entry.nextEventSeq, 0), totalEvents)
    entry.nextSnapshotSeq = math.max(HT.SafeNumber(entry.nextSnapshotSeq, 0), totalSnaps)
    entry.meta.lastPrunedAt = HT.GetTimestamp()

    HT.Print(
      string.format(
        "Pruned %d event(s) and %d snapshot(s). Retained %d events & %d snapshots (nextEventSeq=%d).",
        totalEvents - #keepEvents,
        totalSnaps - #keepSnaps,
        #keepEvents,
        #keepSnaps,
        entry.nextEventSeq
      )
    )
  elseif cmd == "help" then
    PrintHelp()
  else
    HT.Print("Unknown subcommand '" .. cmd .. "'. Type /hat help for commands.")
  end
end
