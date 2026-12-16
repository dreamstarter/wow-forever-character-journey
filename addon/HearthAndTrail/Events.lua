local _, HT = ...

local eventFrame = CreateFrame("Frame", "HearthAndTrailEventFrame")
HT.eventFrame = eventFrame

local lastMoney = nil
local pendingMoneyDelta = 0
local moneyTimer = nil
local gearTimer = nil
local bankTimer = nil
local lastZoneKey = nil
local lastZoneEventUptime = 0
local lastVaultRefreshUptime = 0
local turnedInQuests = {}

local function CancelTimer(timer)
  if timer and type(timer.Cancel) == "function" then
    HT.SafeCall(timer.Cancel, timer)
  end
  return nil
end

--- Requests `/played` safely without hooking or modifying Blizzard `ChatFrame` globals.
function HT.RequestTimePlayed()
  if type(RequestTimePlayed) == "function" then
    HT.SafeCall(RequestTimePlayed)
  end
end

HT.RequestTimePlayedSilent = HT.RequestTimePlayed

--- Flushes accumulated copper changes into a `MONEY_DELTA` event.
function HT.FlushPendingMoney()
  moneyTimer = CancelTimer(moneyTimer)
  local delta = pendingMoneyDelta
  pendingMoneyDelta = 0

  if delta == 0 then
    return
  end

  HT.AppendEvent("MONEY_DELTA", {
    deltaCopper = math.floor(delta),
  })
end

--- Triggers a Blizzard screenshot and records an anchor event for Phase 2 timestamp correlation.
function HT.TriggerManualScreenshot(note)
  local now = HT.GetTimestamp()
  if type(Screenshot) == "function" then
    HT.SafeCall(Screenshot)
  end

  local cleanNote = HT.SafeString(note, nil)
  return HT.AppendEvent("ZONE_CHANGE", {
    manualScreenshot = true,
    note = cleanNote,
  }, {
    ts = now,
    screenshotRequestedAt = now,
  })
end

local function OnPlayerLogin()
  local entry = HT.GetCharacterEntry()

  local moneyOk, rawMoney = HT.SafeCall(GetMoney)
  lastMoney = math.floor(math.max(0, moneyOk and HT.SafeNumber(rawMoney, 0) or 0))
  if lastMoney > 0 then
    HT.lastKnownNonZeroMoney = lastMoney
  end
  pendingMoneyDelta = 0

  local loc = HT.GetLocationInfo()
  lastZoneKey = string.format(
    "%s:%s:%s",
    tostring(loc.mapId or 0),
    tostring(loc.zone or ""),
    tostring(loc.instanceId or 0)
  )
  lastZoneEventUptime = HT.GetUptime()

  HT.AppendEvent("LOGIN", {
    addonVersion = HT.ADDON_VERSION,
    ruleset = entry.meta.ruleset,
    isHardcore = entry.meta.isHardcore,
  })

  -- Prime cached equipment immediately after login so a quick logout without gear changes
  -- never records an empty gear snapshot if client teardown clears unit inventory first.
  HT.InspectEquipment()

  if #entry.snapshots == 0 then
    HT.CaptureSnapshot("GEAR_CHANGE")
  end

  HT.RequestTimePlayedSilent()
  if type(RequestRaidInfo) == "function" then
    HT.SafeCall(RequestRaidInfo)
  end

  if type(C_Timer) == "table" and type(C_Timer.After) == "function" then
    C_Timer.After(3, function()
      if type(HT.CaptureVaultSnapshot) == "function" then
        HT.SafeCall(HT.CaptureVaultSnapshot, "LOGIN")
      end
    end)
  elseif type(HT.CaptureVaultSnapshot) == "function" then
    HT.SafeCall(HT.CaptureVaultSnapshot, "LOGIN")
  end
end

local function OnTimePlayedMsg(totalTimePlayed, levelTimePlayed)
  local _ = levelTimePlayed

  local total = HT.SafeNumber(totalTimePlayed, nil)
  if not total or total < 0 then
    return
  end

  total = math.floor(total)
  local uptime = HT.GetUptime()
  local entry = HT.GetCharacterEntry()

  HT.runtimePlayedAnchor = {
    totalSeconds = total,
    uptimeAtSample = uptime,
  }
  entry.meta.lastPlayedSync = {
    totalSeconds = total,
    uptimeAtSample = uptime,
  }
  local prevKnown = HT.SafeNumber(entry.meta.lastKnownPlayedSeconds, 0)
  if total > prevKnown then
    entry.meta.lastKnownPlayedSeconds = total
  end
end

local function OnPlayerLevelUp(newLevel)
  local levelOk, unitLevel = HT.SafeCall(UnitLevel, "player")
  local fallbackLevel = levelOk and HT.SafeNumber(unitLevel, 1) or 1
  local level = math.floor(math.max(1, HT.SafeNumber(newLevel, fallbackLevel)))

  local now = HT.GetTimestamp()
  local settings = HT.GetSettings()
  local screenshotRequestedAt = nil

  if settings.autoScreenshotOnLevelUp ~= false and type(Screenshot) == "function" then
    HT.SafeCall(Screenshot)
    screenshotRequestedAt = now
  end

  HT.AppendEvent("LEVEL_UP", {
    previousLevel = math.max(1, level - 1),
  }, {
    ts = now,
    level = level,
    screenshotRequestedAt = screenshotRequestedAt,
  })

  HT.CaptureSnapshot("LEVEL_UP", { level = level })
  HT.RequestTimePlayedSilent()
end

local function OnZoneChangedNewArea()
  local loc = HT.GetLocationInfo()
  local nowUptime = HT.GetUptime()
  local zoneKey = string.format(
    "%s:%s:%s",
    tostring(loc.mapId or 0),
    tostring(loc.zone or ""),
    tostring(loc.instanceId or 0)
  )

  if zoneKey == lastZoneKey and (nowUptime - lastZoneEventUptime) < 15 then
    return
  end
  if not loc.zone and not loc.instanceName and (nowUptime - lastZoneEventUptime) < 2 then
    return
  end

  lastZoneKey = zoneKey
  lastZoneEventUptime = nowUptime

  local payload = {}
  if loc.instanceId ~= nil then
    payload.instanceType = loc.instanceType
    payload.difficultyId = loc.difficultyId
  end

  HT.AppendEvent("ZONE_CHANGE", payload)

  if type(HT.CaptureVaultSnapshot) == "function" and (nowUptime - lastVaultRefreshUptime) >= 60 then
    lastVaultRefreshUptime = nowUptime
    if loc.instanceId == nil and type(RequestRaidInfo) == "function" then
      HT.SafeCall(RequestRaidInfo)
    end
    HT.SafeCall(HT.CaptureVaultSnapshot, "ZONE_CHANGE")
  end
end

local function OnPlayerDead()
  local entry = HT.GetCharacterEntry()
  local isHardcore = entry.meta.isHardcore == true
  local now = HT.GetTimestamp()

  local killerName = "Unknown"
  if type(UnitExists) == "function" and type(UnitCanAttack) == "function" and type(UnitName) == "function" then
    local existsOk, hasTarget = HT.SafeCall(UnitExists, "target")
    if existsOk and not HT.IsSecretValue(hasTarget) and hasTarget then
      local attackOk, canAttack = HT.SafeCall(UnitCanAttack, "player", "target")
      if attackOk and not HT.IsSecretValue(canAttack) and canAttack then
        local nameOk, targetName = HT.SafeCall(UnitName, "target")
        local safeTargetName = nameOk and HT.SafeString(targetName, nil) or nil
        if safeTargetName then
          killerName = safeTargetName
        end
      end
    end
  end

  local settings = HT.GetSettings()
  local screenshotRequestedAt = nil
  if isHardcore and settings.autoScreenshotOnHardcoreDeath ~= false and type(Screenshot) == "function" then
    HT.SafeCall(Screenshot)
    screenshotRequestedAt = now
  end

  local payload = {
    killerName = killerName,
    isHardcore = isHardcore,
  }

  local deathEvent = HT.AppendEvent("DEATH", payload, {
    ts = now,
    screenshotRequestedAt = screenshotRequestedAt,
  })

  if isHardcore then
    HT.CaptureSnapshot("DEATH")
    HT.Print(
      string.format(
        "|cffff4444[HARDCORE FALLEN]|r Level %d in %s (slain by %s). Final moments preserved.",
        deathEvent.level,
        deathEvent.zone or "Unknown",
        killerName
      )
    )
  end
end

local function OnQuestTurnedIn(questID, xpReward, moneyReward)
  local questId = HT.SafeNumber(questID, nil)
  if not questId or questId <= 0 then
    return
  end
  questId = math.floor(questId)

  if turnedInQuests[questId] then
    return
  end

  local xp = math.floor(math.max(0, HT.SafeNumber(xpReward, 0)))
  local money = math.floor(math.max(0, HT.SafeNumber(moneyReward, 0)))
  if xp == 0 and money == 0 then
    return
  end

  local questTitle = nil
  if type(C_QuestLog) == "table" and type(C_QuestLog.GetTitleForQuestID) == "function" then
    local titleOk, rawTitle = HT.SafeCall(C_QuestLog.GetTitleForQuestID, questId)
    questTitle = titleOk and HT.SafeString(rawTitle, nil) or nil
  end
  if not questTitle and type(QuestUtils_GetQuestName) == "function" then
    local titleOk, rawTitle = HT.SafeCall(QuestUtils_GetQuestName, questId)
    questTitle = titleOk and HT.SafeString(rawTitle, nil) or nil
  end

  turnedInQuests[questId] = true
  HT.AppendEvent("QUEST_TURN_IN", {
    questId = questId,
    questTitle = questTitle,
    xpReward = xp,
    moneyReward = money,
  })
end

local function OnChatMsgLoot(text)
  local safeText = HT.SafeString(text, nil)
  if not safeText or not HT.IsOwnLootMessage(safeText) then
    return
  end

  local parsed = HT.ParseItemLink(safeText)
  if not parsed then
    return
  end

  local settings = HT.GetSettings()
  local minQuality = HT.SafeNumber(settings.minLootQuality, 2)
  if parsed.quality < minQuality then
    return
  end

  HT.AppendEvent("LOOT", {
    itemId = parsed.itemId,
    quality = parsed.quality,
    itemName = parsed.itemName,
    itemLink = parsed.itemLink,
  })
end

local function OnPlayerMoney()
  local moneyOk, rawMoney = HT.SafeCall(GetMoney)
  local currentMoney = math.floor(math.max(0, moneyOk and HT.SafeNumber(rawMoney, 0) or 0))
  if currentMoney > 0 then
    HT.lastKnownNonZeroMoney = currentMoney
  end

  if lastMoney == nil then
    lastMoney = currentMoney
    return
  end

  local delta = currentMoney - lastMoney
  lastMoney = currentMoney
  if delta == 0 then
    return
  end

  pendingMoneyDelta = pendingMoneyDelta + delta

  if math.abs(pendingMoneyDelta) >= 10000 or type(C_Timer) ~= "table" or type(C_Timer.NewTimer) ~= "function" then
    HT.FlushPendingMoney()
    return
  end

  moneyTimer = CancelTimer(moneyTimer)
  moneyTimer = C_Timer.NewTimer(10, function()
    HT.FlushPendingMoney()
  end)
end

local function OnPlayerEquipmentChanged(equipmentSlot, hasCurrent)
  local _ = equipmentSlot, hasCurrent
  gearTimer = CancelTimer(gearTimer)

  if type(C_Timer) == "table" and type(C_Timer.NewTimer) == "function" then
    gearTimer = C_Timer.NewTimer(30, function()
      gearTimer = nil
      HT.CaptureSnapshot("GEAR_CHANGE")
    end)
  else
    HT.CaptureSnapshot("GEAR_CHANGE")
  end
end

local function OnBankFrameOpened()
  HT.bankOpen = true
  bankTimer = CancelTimer(bankTimer)
  if type(HT.CaptureVaultSnapshot) == "function" then
    HT.SafeCall(HT.CaptureVaultSnapshot, "BANK_OPEN")
  end
end

local function OnPlayerBankSlotsChanged()
  if HT.bankOpen ~= true then
    return
  end
  bankTimer = CancelTimer(bankTimer)
  if type(C_Timer) == "table" and type(C_Timer.NewTimer) == "function" then
    bankTimer = C_Timer.NewTimer(2, function()
      bankTimer = nil
      if HT.bankOpen == true and type(HT.CaptureVaultSnapshot) == "function" then
        HT.SafeCall(HT.CaptureVaultSnapshot, "BANK_UPDATE")
      end
    end)
  elseif type(HT.CaptureVaultSnapshot) == "function" then
    HT.SafeCall(HT.CaptureVaultSnapshot, "BANK_UPDATE")
  end
end

local function OnBankFrameClosed()
  bankTimer = CancelTimer(bankTimer)
  if type(HT.CaptureVaultSnapshot) == "function" then
    HT.SafeCall(HT.CaptureVaultSnapshot, "BANK_CLOSE")
  end
  HT.bankOpen = false
end

local function OnPlayerLogout()
  gearTimer = CancelTimer(gearTimer)
  bankTimer = CancelTimer(bankTimer)
  HT.FlushPendingMoney()

  local entry = HT.GetCharacterEntry()
  local now = HT.GetTimestamp()
  if type(HearthAndTrailDB) == "table" and now and now > 0 then
    HearthAndTrailDB.lastSavedAt = now
    entry.meta.lastSavedAt = now
  end

  local moneyOk, rawMoney = HT.SafeCall(GetMoney)
  local logoutMoney = math.floor(math.max(0, moneyOk and HT.SafeNumber(rawMoney, 0) or 0))
  if logoutMoney == 0 and HT.lastKnownNonZeroMoney and HT.lastKnownNonZeroMoney > 0 then
    logoutMoney = HT.lastKnownNonZeroMoney
  end

  HT.AppendEvent("LOGOUT", {
    sessionSeconds = math.floor(HT.GetUptime()),
  }, {
    money = logoutMoney,
  })
  HT.CaptureSnapshot("LOGOUT", { money = logoutMoney })
  if type(HT.CaptureVaultSnapshot) == "function" then
    HT.SafeCall(HT.CaptureVaultSnapshot, "LOGOUT")
  end
end

local function OnPlayerGuildUpdate(unit)
  if unit and unit ~= "player" then
    return
  end
  HT.GetCharacterEntry()
end

local eventHandlers = {
  PLAYER_LOGIN = OnPlayerLogin,
  TIME_PLAYED_MSG = OnTimePlayedMsg,
  PLAYER_LEVEL_UP = OnPlayerLevelUp,
  ZONE_CHANGED_NEW_AREA = OnZoneChangedNewArea,
  PLAYER_DEAD = OnPlayerDead,
  QUEST_TURNED_IN = OnQuestTurnedIn,
  CHAT_MSG_LOOT = OnChatMsgLoot,
  PLAYER_MONEY = OnPlayerMoney,
  PLAYER_EQUIPMENT_CHANGED = OnPlayerEquipmentChanged,
  PLAYER_GUILD_UPDATE = OnPlayerGuildUpdate,
  BANKFRAME_OPENED = OnBankFrameOpened,
  PLAYERBANKSLOTS_CHANGED = OnPlayerBankSlotsChanged,
  BANKFRAME_CLOSED = OnBankFrameClosed,
  PLAYER_LOGOUT = OnPlayerLogout,
}

for eventName in pairs(eventHandlers) do
  HT.SafeCall(eventFrame.RegisterEvent, eventFrame, eventName)
end

eventFrame:SetScript("OnEvent", function(_, eventName, ...)
  local handler = eventHandlers[eventName]
  if handler then
    HT.SafeCall(handler, ...)
  end
end)
