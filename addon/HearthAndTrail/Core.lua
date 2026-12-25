local addonName, HT = ...

local coreFrame = CreateFrame("Frame")
HT.coreFrame = coreFrame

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
  local level = HT.GetPlayerLevelSafe()
  local money = HT.GetPlayerMoneySafe(false)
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
  local trailCount = type(entry.breadcrumbs) == "table" and #entry.breadcrumbs or 0
  HT.Print(
    string.format(
      "Events: %d | Snapshots: %d | Trail pts: %d | Pending shots: %d | Last SV write: %s",
      #entry.events,
      #entry.snapshots,
      trailCount,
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
  HT.Print("  /ht trails [on|off] - Toggle distance-gated movement breadcrumb sampling")
  HT.Print("  /ht closecalls [on|off] - Toggle combat-exit low-HP close call logging")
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
  elseif cmd == "trails" then
    local settings = HT.GetSettings()
    local arg = string.lower(rest or "")
    if arg == "on" or arg == "true" or arg == "1" then
      settings.trackBreadcrumbs = true
    elseif arg == "off" or arg == "false" or arg == "0" then
      settings.trackBreadcrumbs = false
    else
      settings.trackBreadcrumbs = not (settings.trackBreadcrumbs ~= false)
    end
    HT.Print("Movement breadcrumb tracking: " .. (settings.trackBreadcrumbs and "ON" or "OFF"))
  elseif cmd == "closecalls" or cmd == "closecall" then
    local settings = HT.GetSettings()
    local arg = string.lower(rest or "")
    if arg == "on" or arg == "true" or arg == "1" then
      settings.trackCloseCalls = true
    elseif arg == "off" or arg == "false" or arg == "0" then
      settings.trackCloseCalls = false
    else
      settings.trackCloseCalls = not (settings.trackCloseCalls ~= false)
    end
    HT.Print("Close call tracking (<=15% HP combat exit): " .. (settings.trackCloseCalls and "ON" or "OFF"))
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

    local rawTrail = type(entry.breadcrumbs) == "table" and entry.breadcrumbs or {}
    local totalTrail = #rawTrail
    local keepTrail = {}
    local startTrail = math.max(1, totalTrail - 99)
    for i = startTrail, totalTrail do
      table.insert(keepTrail, rawTrail[i])
    end

    entry.events = keepEvents
    entry.snapshots = keepSnaps
    entry.breadcrumbs = keepTrail
    entry.nextEventSeq = math.max(HT.SafeNumber(entry.nextEventSeq, 0), totalEvents)
    entry.nextSnapshotSeq = math.max(HT.SafeNumber(entry.nextSnapshotSeq, 0), totalSnaps)
    entry.meta.lastPrunedAt = HT.GetTimestamp()

    HT.Print(
      string.format(
        "Pruned %d event(s), %d snapshot(s), and %d trail pt(s). Retained %d events, %d snapshots & %d trail pts (nextEventSeq=%d).",
        totalEvents - #keepEvents,
        totalSnaps - #keepSnaps,
        totalTrail - #keepTrail,
        #keepEvents,
        #keepSnaps,
        #keepTrail,
        entry.nextEventSeq
      )
    )
  elseif cmd == "help" then
    PrintHelp()
  else
    HT.Print("Unknown subcommand '" .. cmd .. "'. Type /hat help for commands.")
  end
end
