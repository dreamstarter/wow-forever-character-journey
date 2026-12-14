local _, HT = ...

local eventFrame = CreateFrame("Frame", "HearthAndTrailEventFrame")
HT.eventFrame = eventFrame

local function OnPlayerLogin()
  -- Phase 1: Capture initial character metadata, ruleset, session uptime anchor,
  -- and call RequestTimePlayed().
end

local function OnTimePlayedMsg(totalTimePlayed, levelTimePlayed)
  -- Phase 1: Store calibration anchor `{ totalSeconds, uptimeAtSample = GetTime() }`
  -- so `/played` interpolation stays monotonic across sessions.
  local _ = totalTimePlayed, levelTimePlayed
end

local function OnPlayerLevelUp(newLevel)
  -- Phase 1: Record LEVEL_UP event, call RequestTimePlayed(), and capture LEVEL_UP snapshot.
  local _ = newLevel
end

local function OnZoneChangedNewArea()
  -- Phase 1: Record ZONE_CHANGE with 15s cooldown / GetInstanceInfo() fallback in instances.
end

local function OnPlayerDead()
  -- Phase 1: Capture death coordinates/zone and safe killer attribution (`pcall` /
  -- `issecretvalue` guard falling back to `"Unknown"`).
  -- For Hardcore characters (`isHardcore == true`), immediately capture a `DEATH`
  -- snapshot via `HT.CaptureSnapshot("DEATH")` and trigger `Screenshot()`.
end

local function OnQuestTurnedIn(questID, xpReward, moneyReward)
  -- Phase 1: Record QUEST_TURN_IN event.
  local _ = questID, xpReward, moneyReward
end

local function OnChatMsgLoot(text)
  -- Phase 1: Parse player loot item link (`item:(%d+)`) for Uncommon+ drops.
  local _ = text
end

local function OnPlayerMoney()
  -- Phase 1: Record MONEY_DELTA (debounced 10s or immediate if |delta| >= 10000 copper).
end

local function OnPlayerEquipmentChanged(equipmentSlot, hasCurrent)
  -- Phase 1: Debounce 30s and invoke `HT.CaptureSnapshot("GEAR_CHANGE")`.
  local _ = equipmentSlot, hasCurrent
end

local function OnPlayerLogout()
  -- Phase 1: Record final `LOGOUT` snapshot and session end marker.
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
