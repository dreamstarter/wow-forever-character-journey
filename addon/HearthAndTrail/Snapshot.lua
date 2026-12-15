local _, HT = ...

local MAX_EQUIPMENT_SLOTS = 19

local VALID_SNAPSHOT_REASONS = {
  LEVEL_UP = true,
  GEAR_CHANGE = true,
  DEATH = true,
  LOGOUT = true,
}

local function CopyEquipmentTable(src)
  if type(src) ~= "table" then
    return nil
  end
  local copy = {}
  for slotId, slotData in pairs(src) do
    if type(slotData) == "table" then
      copy[slotId] = {
        itemId = slotData.itemId,
        enchantId = slotData.enchantId,
        name = slotData.name,
        quality = slotData.quality,
        itemLevel = slotData.itemLevel,
      }
    end
  end
  return copy
end

local function ResolveEquippedItemLevel(itemLinkOrId)
  if type(C_Item) == "table" and type(C_Item.GetDetailedItemLevelInfo) == "function" then
    local ok, rawLvl = HT.SafeCall(C_Item.GetDetailedItemLevelInfo, itemLinkOrId)
    local lvl = ok and HT.SafeNumber(rawLvl, nil) or nil
    if lvl and lvl > 0 then
      return math.floor(lvl)
    end
  end

  if type(GetDetailedItemLevelInfo) == "function" then
    local ok, rawLvl = HT.SafeCall(GetDetailedItemLevelInfo, itemLinkOrId)
    local lvl = ok and HT.SafeNumber(rawLvl, nil) or nil
    if lvl and lvl > 0 then
      return math.floor(lvl)
    end
  end

  if type(C_Item) == "table" and type(C_Item.GetItemInfo) == "function" then
    local ok, _, _, _, rawLvl = HT.SafeCall(C_Item.GetItemInfo, itemLinkOrId)
    local lvl = ok and HT.SafeNumber(rawLvl, nil) or nil
    if lvl and lvl > 0 then
      return math.floor(lvl)
    end
  elseif type(GetItemInfo) == "function" then
    local ok, _, _, _, rawLvl = HT.SafeCall(GetItemInfo, itemLinkOrId)
    local lvl = ok and HT.SafeNumber(rawLvl, nil) or nil
    if lvl and lvl > 0 then
      return math.floor(lvl)
    end
  end

  return nil
end

--- Safely inspects all 19 inventory equipment slots for the player.
--- Caches the last non-empty equipment table so PLAYER_LOGOUT unit teardown never
--- overwrites a character's gear with an empty table.
function HT.InspectEquipment()
  local equipment = {}

  for slotId = 1, MAX_EQUIPMENT_SLOTS do
    local ok, rawItemId = HT.SafeCall(GetInventoryItemID, "player", slotId)
    local itemId = ok and HT.SafeNumber(rawItemId, nil) or nil
    if itemId and itemId > 0 then
      local enchantId = 0
      local itemName = nil
      local itemQuality = nil
      local itemLink = nil

      if type(GetInventoryItemLink) == "function" then
        local linkOk, rawLink = HT.SafeCall(GetInventoryItemLink, "player", slotId)
        itemLink = linkOk and HT.SafeString(rawLink, nil) or nil
        if itemLink then
          local parsed = HT.ParseItemLink(itemLink)
          if parsed then
            enchantId = HT.SafeNumber(parsed.enchantId, 0)
            itemName = HT.SafeString(parsed.itemName, nil)
            itemQuality = HT.SafeNumber(parsed.quality, nil)
          else
            local parsedEnchant = string.match(itemLink, "item:%d+:(%d+)")
            if parsedEnchant then
              enchantId = math.floor(HT.SafeNumber(tonumber(parsedEnchant), 0))
            end
          end
        end
      end

      if not itemName then
        if type(C_Item) == "table" and type(C_Item.GetItemInfo) == "function" then
          local nameOk, cachedName, _, cachedQuality = HT.SafeCall(C_Item.GetItemInfo, itemId)
          if nameOk then
            itemName = HT.SafeString(cachedName, nil)
            if itemQuality == nil then
              itemQuality = HT.SafeNumber(cachedQuality, nil)
            end
          end
        elseif type(GetItemInfo) == "function" then
          local nameOk, cachedName, _, cachedQuality = HT.SafeCall(GetItemInfo, itemId)
          if nameOk then
            itemName = HT.SafeString(cachedName, nil)
            if itemQuality == nil then
              itemQuality = HT.SafeNumber(cachedQuality, nil)
            end
          end
        end
      end

      local itemLevel = ResolveEquippedItemLevel(itemLink or itemId)

      equipment[slotId] = {
        itemId = math.floor(itemId),
        enchantId = math.floor(math.max(0, enchantId or 0)),
        name = itemName,
        quality = itemQuality,
        itemLevel = itemLevel,
      }
    end
  end

  if next(equipment) ~= nil then
    HT.lastKnownEquipment = CopyEquipmentTable(equipment)
    return equipment
  end

  if type(HT.lastKnownEquipment) == "table" and next(HT.lastKnownEquipment) ~= nil then
    return CopyEquipmentTable(HT.lastKnownEquipment)
  end

  return equipment
end

--- Inspects active specialization and spent talent points using Patch 12.0 Forever APIs
--- with fallback to legacy Classic `GetNumTalentTabs` / `GetTalentTabInfo`.
function HT.InspectTalents()
  -- 1. Legacy Classic talent tab fallback if present and populated
  if type(GetNumTalentTabs) == "function" and type(GetTalentTabInfo) == "function" then
    local tabsOk, rawNumTabs = HT.SafeCall(GetNumTalentTabs)
    local numTabs = tabsOk and HT.SafeNumber(rawNumTabs, 0) or 0
    if numTabs > 0 then
      local points = {}
      local strParts = {}
      for tabIndex = 1, math.floor(numTabs) do
        local ok, r1, r2, r3, r4, r5 = HT.SafeCall(GetTalentTabInfo, tabIndex)
        if ok then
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

      if #points > 0 then
        return {
          summary = table.concat(strParts, "/"),
          points = points,
        }
      end
    end
  end

  -- 2. Modern Patch 12.0 (WoW: Forever 1.60.1) Specialization + Trait Tree APIs
  local specId = nil
  local specName = nil

  local getSpecFn = (type(C_SpecializationInfo) == "table" and C_SpecializationInfo.GetSpecialization) or GetSpecialization
  local getSpecInfoFn = (type(C_SpecializationInfo) == "table" and C_SpecializationInfo.GetSpecializationInfo) or GetSpecializationInfo

  if type(getSpecFn) == "function" and type(getSpecInfoFn) == "function" then
    local specOk, rawSpecIdx = HT.SafeCall(getSpecFn)
    local specIdx = specOk and HT.SafeNumber(rawSpecIdx, nil) or nil
    if specIdx and specIdx > 0 then
      local infoOk, rawSpecId, rawSpecName = HT.SafeCall(getSpecInfoFn, math.floor(specIdx))
      if infoOk then
        local resolvedId = HT.SafeNumber(rawSpecId, nil)
        if resolvedId and resolvedId > 0 then
          specId = math.floor(resolvedId)
        end
        specName = HT.SafeString(rawSpecName, nil)
      end
    end
  end

  local totalTraitPoints = 0
  if
    type(C_ClassTalents) == "table"
    and type(C_ClassTalents.GetActiveConfigID) == "function"
    and type(C_Traits) == "table"
    and type(C_Traits.GetConfigInfo) == "function"
    and type(C_Traits.GetTreeNodes) == "function"
    and type(C_Traits.GetNodeInfo) == "function"
  then
    local cfgOk, configId = HT.SafeCall(C_ClassTalents.GetActiveConfigID)
    local validCfgId = cfgOk and HT.SafeNumber(configId, nil) or nil
    if validCfgId and validCfgId > 0 then
      local infoOk, configInfo = HT.SafeCall(C_Traits.GetConfigInfo, validCfgId)
      if infoOk and type(configInfo) == "table" and type(configInfo.treeIDs) == "table" then
        for _, treeId in ipairs(configInfo.treeIDs) do
          local nodesOk, nodeIds = HT.SafeCall(C_Traits.GetTreeNodes, treeId)
          if nodesOk and type(nodeIds) == "table" then
            for _, nodeId in ipairs(nodeIds) do
              local nodeOk, nodeInfo = HT.SafeCall(C_Traits.GetNodeInfo, validCfgId, nodeId)
              if nodeOk and type(nodeInfo) == "table" then
                local ranks = HT.SafeNumber(nodeInfo.ranksPurchased, nil)
                  or HT.SafeNumber(nodeInfo.activeRank, nil)
                  or 0
                if ranks > 0 then
                  totalTraitPoints = totalTraitPoints + math.floor(ranks)
                end
              end
            end
          end
        end
      end
    end
  end

  if not specName and totalTraitPoints == 0 then
    return nil
  end

  local summary = specName or string.format("%d pts", totalTraitPoints)
  if specName and totalTraitPoints > 0 then
    summary = string.format("%s (%d pts)", specName, totalTraitPoints)
  end

  return {
    summary = summary,
    specName = specName,
    specId = specId,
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
