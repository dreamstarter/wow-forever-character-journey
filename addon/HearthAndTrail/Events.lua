local _, HT = ...

local eventFrame = CreateFrame("Frame", "HearthAndTrailEventFrame")
HT.eventFrame = eventFrame

local lastMoney = nil
local pendingMoneyDelta = 0
local moneyTimer = nil
local gearTimer = nil
local lastZoneKey = nil
local lastZoneEventUptime = 0
local turnedInQuests = {}
local lastAttacker = nil

local pendingAutoTimePlayed = false
local autoTimePlayedExpiresAt = 0
local chatTimePlayedHooked = false

local function CancelTimer(timer)
  if timer and type(timer.Cancel) == "function" then
    HT.SafeCall(timer.Cancel, timer)
  end
  return nil
end

local function InstallTimePlayedSuppressionHook()
  if chatTimePlayedHooked then
    return
  end
  if type(ChatFrame_DisplayTimePlayed) == "function" then
    local originalDisplay = ChatFrame_DisplayTimePlayed
    ChatFrame_DisplayTimePlayed = function(...)
      if pendingAutoTimePlayed and HT.GetUptime() <= autoTimePlayedExpiresAt then
        pendingAutoTimePlayed = false
        return
      end
      return originalDisplay(...)
    end
    chatTimePlayedHooked = true
  end
end

--- Requests `/played` silently when `suppressAutoPlayedChat` is enabled.
function HT.RequestTimePlayedSilent()
  local settings = HT.GetSettings()
  if settings.suppressAutoPlayedChat ~= false then
    InstallTimePlayedSuppressionHook()
    pendingAutoTimePlayed = true
    autoTimePlayedExpiresAt = HT.GetUptime() + 5
  end
  if type(RequestTimePlayed) == "function" then
    HT.SafeCall(RequestTimePlayed)
  end
end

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

local function OnCombatLogEventUnfiltered()
  if type(CombatLogGetCurrentEventInfo) ~= "function" then
    return
  end

  local ok, _, subevent, _, _, sourceName, _, _, destGUID, _, _, _, arg12, arg13 =
    HT.SafeCall(CombatLogGetCurrentEventInfo)
  if not ok then
    return
  end

  local safeSub = HT.SafeString(subevent, nil)
  local safeDest = HT.SafeString(destGUID, nil)
  if not safeSub or not safeDest then
    return
  end

  local guidOk, rawPlayerGuid = HT.SafeCall(UnitGUID, "player")
  local playerGuid = guidOk and HT.SafeString(rawPlayerGuid, nil) or nil
  if not playerGuid or safeDest ~= playerGuid then
    return
  end

  if string.sub(safeSub, -7) ~= "_DAMAGE" then
    return
  end

  local killer = HT.SafeString(sourceName, nil)
  local spellName = nil

  if safeSub == "ENVIRONMENTAL_DAMAGE" then
    killer = HT.SafeString(arg12, "Environment")
  elseif safeSub ~= "SWING_DAMAGE" then
    spellName = HT.SafeString(arg13, nil)
  end

  if killer then
    lastAttacker = {
      name = killer,
      spellName = spellName,
      uptime = HT.GetUptime(),
    }
  end
end

local function OnPlayerLogin()
  local entry = HT.GetCharacterEntry()

  local moneyOk, rawMoney = HT.SafeCall(GetMoney)
  lastMoney = math.floor(math.max(0, moneyOk and HT.SafeNumber(rawMoney, 0) or 0))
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

  if #entry.snapshots == 0 then
    HT.CaptureSnapshot("GEAR_CHANGE")
  end

  HT.RequestTimePlayedSilent()
end

local function OnTimePlayedMsg(totalTimePlayed, levelTimePlayed)
  pendingAutoTimePlayed = false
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
end

local function OnPlayerDead()
  local entry = HT.GetCharacterEntry()
  local isHardcore = entry.meta.isHardcore == true
  local now = HT.GetTimestamp()
  local nowUptime = HT.GetUptime()

  local killerName = "Unknown"
  local killerSpell = nil

  if lastAttacker and (nowUptime - HT.SafeNumber(lastAttacker.uptime, 0)) <= 15 then
    local safeKiller = HT.SafeString(lastAttacker.name, nil)
    if safeKiller then
      killerName = safeKiller
      killerSpell = HT.SafeString(lastAttacker.spellName, nil)
    end
  end
  lastAttacker = nil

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
  if killerSpell then
    payload.killerSpell = killerSpell
  end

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

  turnedInQuests[questId] = true
  HT.AppendEvent("QUEST_TURN_IN", {
    questId = questId,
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

local function OnPlayerLogout()
  gearTimer = CancelTimer(gearTimer)
  HT.FlushPendingMoney()

  HT.AppendEvent("LOGOUT", {
    sessionSeconds = math.floor(HT.GetUptime()),
  })
  HT.CaptureSnapshot("LOGOUT")
end

local eventHandlers = {
  COMBAT_LOG_EVENT_UNFILTERED = OnCombatLogEventUnfiltered,
  PLAYER_LOGIN = OnPlayerLogin,
  TIME_PLAYED_MSG = OnTimePlayedMsg,
  PLAYER_LEVEL_UP = OnPlayerLevelUp,
  ZONE_CHANGED_NEW_AREA = OnZoneChangedNewArea,
  PLAYER_DEAD = OnPlayerDead,
  QUEST_TURNED_IN = OnQuestTurnedIn,
  CHAT_MSG_LOOT = OnChatMsgLoot,
  PLAYER_MONEY = OnPlayerMoney,
  PLAYER_EQUIPMENT_CHANGED = OnPlayerEquipmentChanged,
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
