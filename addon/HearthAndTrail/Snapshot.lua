local _, HT = ...

local MAX_EQUIPMENT_SLOTS = 19

local VALID_SNAPSHOT_REASONS = {
  LEVEL_UP = true,
  GEAR_CHANGE = true,
  DEATH = true,
  LOGOUT = true,
}

--- Safely inspects all 19 inventory equipment slots for the player.
--- Returns a map `{ [slotId] = { itemId = number, enchantId = number } }`.
function HT.InspectEquipment()
  local equipment = {}

  for slotId = 1, MAX_EQUIPMENT_SLOTS do
    local ok, rawItemId = HT.SafeCall(GetInventoryItemID, "player", slotId)
    local itemId = ok and HT.SafeNumber(rawItemId, nil) or nil
    if itemId and itemId > 0 then
      local enchantId = 0
      if type(GetInventoryItemLink) == "function" then
        local linkOk, rawLink = HT.SafeCall(GetInventoryItemLink, "player", slotId)
        local itemLink = linkOk and HT.SafeString(rawLink, nil) or nil
        if itemLink then
          local parsedEnchant = string.match(itemLink, "item:%d+:(%d+)")
          if parsedEnchant then
            enchantId = math.floor(HT.SafeNumber(tonumber(parsedEnchant), 0))
          end
        end
      end

      equipment[slotId] = {
        itemId = math.floor(itemId),
        enchantId = enchantId,
      }
    end
  end

  return equipment
end

--- Safely inspects Classic/Forever talent tree allocations.
--- Returns `{ summary = "X/Y/Z", points = { X, Y, Z } }` or `nil` if unavailable.
function HT.InspectTalents()
  if type(GetNumTalentTabs) ~= "function" or type(GetTalentTabInfo) ~= "function" then
    return nil
  end

  local tabsOk, rawNumTabs = HT.SafeCall(GetNumTalentTabs)
  local numTabs = tabsOk and HT.SafeNumber(rawNumTabs, 0) or 0
  if numTabs <= 0 then
    return nil
  end

  local points = {}
  local strParts = {}

  for tabIndex = 1, math.floor(numTabs) do
    local ok, r1, r2, r3, r4, r5 = HT.SafeCall(GetTalentTabInfo, tabIndex)
    if ok then
      -- Classic 3-return signature: (name, texture, pointsSpent)
      -- Extended 5-return signature: (id, name, description, icon, pointsSpent)
      local pts = HT.SafeNumber(r5, nil)
      if pts == nil then
        pts = HT.SafeNumber(r3, nil)
      end
      if pts == nil then
        pts = HT.SafeNumber(r4, nil)
      end
      local _ = r1, r2
      local normalizedPts = math.floor(math.max(0, pts or 0))
      table.insert(points, normalizedPts)
      table.insert(strParts, tostring(normalizedPts))
    end
  end

  if #points == 0 then
    return nil
  end

  return {
    summary = table.concat(strParts, "/"),
    points = points,
  }
end

--- Captures a full character snapshot for `reason`: `LEVEL_UP | GEAR_CHANGE | DEATH | LOGOUT`,
--- appends it to `entry.snapshots`, and returns the recorded snapshot table.
function HT.CaptureSnapshot(reason, overrides)
  local normalizedReason = VALID_SNAPSHOT_REASONS[reason] and reason or "LOGOUT"
  local entry = HT.GetCharacterEntry()

  local levelOk, rawLevel = HT.SafeCall(UnitLevel, "player")
  local detectedLevel = levelOk and HT.SafeNumber(rawLevel, nil) or nil
  local overrideLevel = overrides and HT.SafeNumber(overrides.level, nil) or nil
  local level = math.floor(math.max(1, overrideLevel or detectedLevel or 1))

  local moneyOk, rawMoney = HT.SafeCall(GetMoney)
  local detectedMoney = math.floor(math.max(0, moneyOk and HT.SafeNumber(rawMoney, 0) or 0))
  if detectedMoney > 0 then
    HT.lastKnownNonZeroMoney = detectedMoney
  end
  local overrideMoney = overrides and HT.SafeNumber(overrides.money, nil) or nil
  local money = math.floor(math.max(0, overrideMoney or detectedMoney))

  local loc = HT.GetLocationInfo()
  local played = HT.GetInterpolatedPlayedSeconds(entry)
  local talents = HT.InspectTalents()
  local equipment = HT.InspectEquipment()

  local snapshot = {
    seq = HT.NextSnapshotSeq(entry),
    ts = HT.GetTimestamp(),
    reason = normalizedReason,
    level = level,
    played = played,
    money = money,
    mapId = loc.mapId,
    x = loc.x,
    y = loc.y,
    zone = loc.zone,
    instanceId = loc.instanceId,
    instanceName = loc.instanceName,
    talents = talents,
    equipment = equipment,
  }

  table.insert(entry.snapshots, snapshot)
  return snapshot
end
