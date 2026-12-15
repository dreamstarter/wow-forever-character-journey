local _, HT = ...

HT.bankOpen = false
HT.lastKnownBags = nil
HT.lastKnownBank = nil

local STANDING_NAMES = {
  [1] = "Hated",
  [2] = "Hostile",
  [3] = "Unfriendly",
  [4] = "Neutral",
  [5] = "Friendly",
  [6] = "Honored",
  [7] = "Revered",
  [8] = "Exalted",
}

local SECONDARY_PROFESSION_KEYS = {
  ["first aid"] = true,
  ["cooking"] = true,
  ["fishing"] = true,
  ["archaeology"] = true,
  ["riding"] = true,
}

local function GetBagNumSlotsSafe(bagId)
  if type(C_Container) == "table" and type(C_Container.GetContainerNumSlots) == "function" then
    local ok, rawSlots = HT.SafeCall(C_Container.GetContainerNumSlots, bagId)
    return math.floor(math.max(0, ok and HT.SafeNumber(rawSlots, 0) or 0))
  end
  if type(GetContainerNumSlots) == "function" then
    local ok, rawSlots = HT.SafeCall(GetContainerNumSlots, bagId)
    return math.floor(math.max(0, ok and HT.SafeNumber(rawSlots, 0) or 0))
  end
  return 0
end

local function GetBagNameSafe(bagId)
  if bagId == 0 then
    return "Backpack"
  elseif bagId == -1 then
    return "Main Bank"
  end

  if type(C_Container) == "table" and type(C_Container.GetBagName) == "function" then
    local ok, rawName = HT.SafeCall(C_Container.GetBagName, bagId)
    local name = ok and HT.SafeString(rawName, nil) or nil
    if name then
      return name
    end
  elseif type(GetBagName) == "function" then
    local ok, rawName = HT.SafeCall(GetBagName, bagId)
    local name = ok and HT.SafeString(rawName, nil) or nil
    if name then
      return name
    end
  end

  if bagId < 0 then
    return "Bank Bag"
  end
  return string.format("Bag #%d", bagId)
end

local function GetBagItemIdSafe(bagId)
  if bagId <= 0 or type(GetInventoryItemID) ~= "function" then
    return nil
  end

  local invSlot = nil
  if type(C_Container) == "table" and type(C_Container.ContainerIDToInventoryID) == "function" then
    local ok, rawSlot = HT.SafeCall(C_Container.ContainerIDToInventoryID, bagId)
    invSlot = ok and HT.SafeNumber(rawSlot, nil) or nil
  elseif type(ContainerIDToInventoryID) == "function" then
    local ok, rawSlot = HT.SafeCall(ContainerIDToInventoryID, bagId)
    invSlot = ok and HT.SafeNumber(rawSlot, nil) or nil
  end

  if not invSlot or invSlot <= 0 then
    return nil
  end

  local ok, rawItemId = HT.SafeCall(GetInventoryItemID, "player", math.floor(invSlot))
  local itemId = ok and HT.SafeNumber(rawItemId, nil) or nil
  if itemId and itemId > 0 then
    return math.floor(itemId)
  end
  return nil
end

local function ResolveVaultItemLevel(itemLinkOrId)
  if type(C_Item) == "table" and type(C_Item.GetDetailedItemLevelInfo) == "function" then
    local ok, rawLvl = HT.SafeCall(C_Item.GetDetailedItemLevelInfo, itemLinkOrId)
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

local function ReadContainerSlot(bagId, slotId)
  local itemId, stackCount, quality, itemLink, isBound

  if type(C_Container) == "table" and type(C_Container.GetContainerItemInfo) == "function" then
    local ok, info = HT.SafeCall(C_Container.GetContainerItemInfo, bagId, slotId)
    if ok and type(info) == "table" and not HT.IsSecretValue(info) then
      itemId = HT.SafeNumber(info.itemID, nil)
      stackCount = HT.SafeNumber(info.stackCount, 1)
      quality = HT.SafeNumber(info.quality, nil)
      itemLink = HT.SafeString(info.hyperlink, nil)
      if not HT.IsSecretValue(info.isBound) and type(info.isBound) == "boolean" then
        isBound = info.isBound
      end
    end
  elseif type(GetContainerItemInfo) == "function" then
    local ok, _, count, _, rQuality, _, _, link, _, _, rItemId, rBound =
      HT.SafeCall(GetContainerItemInfo, bagId, slotId)
    if ok then
      itemId = HT.SafeNumber(rItemId, nil)
      stackCount = HT.SafeNumber(count, 1)
      quality = HT.SafeNumber(rQuality, nil)
      itemLink = HT.SafeString(link, nil)
      if not HT.IsSecretValue(rBound) and type(rBound) == "boolean" then
        isBound = rBound
      end
    end
  end

  if not itemLink and type(C_Container) == "table" and type(C_Container.GetContainerItemLink) == "function" then
    local ok, link = HT.SafeCall(C_Container.GetContainerItemLink, bagId, slotId)
    itemLink = ok and HT.SafeString(link, nil) or nil
  elseif not itemLink and type(GetContainerItemLink) == "function" then
    local ok, link = HT.SafeCall(GetContainerItemLink, bagId, slotId)
    itemLink = ok and HT.SafeString(link, nil) or nil
  end

  local itemName = nil
  if itemLink then
    local parsed = HT.ParseItemLink(itemLink)
    if parsed then
      if not itemId or itemId <= 0 then
        itemId = parsed.itemId
      end
      itemName = HT.SafeString(parsed.itemName, nil)
      if quality == nil then
        quality = HT.SafeNumber(parsed.quality, nil)
      end
    end
  end

  if not itemId or itemId <= 0 then
    return nil
  end

  if not itemName then
    if type(C_Item) == "table" and type(C_Item.GetItemInfo) == "function" then
      local ok, cachedName, _, cachedQuality = HT.SafeCall(C_Item.GetItemInfo, itemId)
      if ok then
        itemName = HT.SafeString(cachedName, nil)
        if quality == nil then
          quality = HT.SafeNumber(cachedQuality, nil)
        end
      end
    elseif type(GetItemInfo) == "function" then
      local ok, cachedName, _, cachedQuality = HT.SafeCall(GetItemInfo, itemId)
      if ok then
        itemName = HT.SafeString(cachedName, nil)
        if quality == nil then
          quality = HT.SafeNumber(cachedQuality, nil)
        end
      end
    end
  end

  local resolvedQuality = nil
  if quality ~= nil then
    local q = math.floor(quality)
    if q >= 0 and q <= 7 then
      resolvedQuality = q
    end
  end

  return {
    itemId = math.floor(itemId),
    count = math.floor(math.max(1, stackCount or 1)),
    name = itemName,
    quality = resolvedQuality,
    itemLevel = ResolveVaultItemLevel(itemLink or itemId),
    isBound = isBound,
  }
end

local function ScanBagGroup(scope, bagIds)
  local totalSlots = 0
  local usedSlots = 0
  local containers = {}
  local items = {}

  for _, bagId in ipairs(bagIds) do
    local numSlots = GetBagNumSlotsSafe(bagId)
    if numSlots > 0 then
      local bagUsed = 0
      for slotId = 1, numSlots do
        local entry = ReadContainerSlot(bagId, slotId)
        if entry then
          bagUsed = bagUsed + 1
          usedSlots = usedSlots + 1
          table.insert(items, {
            container = scope,
            bagId = bagId,
            slotId = slotId,
            itemId = entry.itemId,
            count = entry.count,
            name = entry.name,
            quality = entry.quality,
            itemLevel = entry.itemLevel,
            isBound = entry.isBound,
          })
        end
      end

      totalSlots = totalSlots + numSlots
      table.insert(containers, {
        scope = scope,
        bagId = bagId,
        name = GetBagNameSafe(bagId),
        totalSlots = numSlots,
        usedSlots = bagUsed,
        bagItemId = GetBagItemIdSafe(bagId),
      })
    end
  end

  return {
    totalSlots = totalSlots,
    usedSlots = usedSlots,
    containers = containers,
    items = items,
  }
end

--- Scans equipped bags cleanly, falling back to `HT.lastKnownBags` on teardown.
function HT.ScanBags()
  local numBagSlots = math.floor(math.max(4, HT.SafeNumber(NUM_BAG_SLOTS, 4)))
  local bagIds = {}
  for bagId = 0, numBagSlots do
    table.insert(bagIds, bagId)
  end

  local result = ScanBagGroup("bags", bagIds)
  if result.totalSlots > 0 then
    HT.lastKnownBags = result
    return result
  end

  if type(HT.lastKnownBags) == "table" and (HT.lastKnownBags.totalSlots or 0) > 0 then
    return HT.lastKnownBags
  end

  return result
end

--- Scans Main Bank and Bank Bags ONLY while the bank frame is open; otherwise
--- returns cached `HT.lastKnownBank` or prior `existingVault` bank fields.
function HT.ScanBank(existingVault)
  if HT.bankOpen == true then
    local numBagSlots = math.floor(math.max(4, HT.SafeNumber(NUM_BAG_SLOTS, 4)))
    local numBankBags = math.floor(math.max(6, HT.SafeNumber(NUM_BANKBAGSLOTS, 7)))
    local bankIds = { -1 }
    for offset = 1, numBankBags do
      table.insert(bankIds, numBagSlots + offset)
    end

    local result = ScanBagGroup("bank", bankIds)
    if result.totalSlots > 0 then
      result.bankCapturedAt = HT.GetTimestamp()
      HT.lastKnownBank = result
      return result
    end
  end

  if type(HT.lastKnownBank) == "table" and (HT.lastKnownBank.totalSlots or 0) > 0 then
    return HT.lastKnownBank
  end

  if type(existingVault) == "table" and (HT.SafeNumber(existingVault.bankTotalSlots, 0) > 0 or HT.SafeNumber(existingVault.bankCapturedAt, 0) > 0) then
    local preservedContainers = {}
    local preservedItems = {}
    if type(existingVault.containers) == "table" then
      for _, c in ipairs(existingVault.containers) do
        if type(c) == "table" and c.scope == "bank" then
          table.insert(preservedContainers, c)
        end
      end
    end
    if type(existingVault.items) == "table" then
      for _, it in ipairs(existingVault.items) do
        if type(it) == "table" and it.container == "bank" then
          table.insert(preservedItems, it)
        end
      end
    end
    return {
      totalSlots = HT.SafeNumber(existingVault.bankTotalSlots, 0),
      usedSlots = HT.SafeNumber(existingVault.bankUsedSlots, 0),
      bankCapturedAt = HT.SafeNumber(existingVault.bankCapturedAt, nil),
      containers = preservedContainers,
      items = preservedItems,
    }
  end

  return {
    totalSlots = 0,
    usedSlots = 0,
    bankCapturedAt = nil,
    containers = {},
    items = {},
  }
end

--- Safely scans currencies using `C_CurrencyInfo` with Classic fallback.
function HT.ScanCurrencies()
  local currencies = {}

  if type(C_CurrencyInfo) == "table" and type(C_CurrencyInfo.GetCurrencyListSize) == "function" and type(C_CurrencyInfo.GetCurrencyListInfo) == "function" then
    local sizeOk, rawSize = HT.SafeCall(C_CurrencyInfo.GetCurrencyListSize)
    local size = math.floor(math.max(0, sizeOk and HT.SafeNumber(rawSize, 0) or 0))
    for i = 1, size do
      local ok, info = HT.SafeCall(C_CurrencyInfo.GetCurrencyListInfo, i)
      if ok and type(info) == "table" and not HT.IsSecretValue(info) and info.isHeader ~= true then
        local name = HT.SafeString(info.name, nil)
        local qty = HT.SafeNumber(info.quantity, nil)
        local currencyId = HT.SafeNumber(info.currencyID, nil)
        if (not currencyId or currencyId <= 0) and type(C_CurrencyInfo.GetCurrencyListLink) == "function" then
          local linkOk, link = HT.SafeCall(C_CurrencyInfo.GetCurrencyListLink, i)
          local safeLink = linkOk and HT.SafeString(link, nil) or nil
          if safeLink then
            currencyId = tonumber(string.match(safeLink, "currency:(%d+)"))
          end
        end
        if name and qty ~= nil and currencyId and currencyId > 0 then
          local maxQty = HT.SafeNumber(info.maxQuantity, nil)
          local iconId = HT.SafeNumber(info.iconFileID, nil)
          table.insert(currencies, {
            currencyId = math.floor(currencyId),
            name = name,
            quantity = math.floor(math.max(0, qty)),
            maxQuantity = (maxQty and maxQty > 0) and math.floor(maxQty) or nil,
            iconFileId = (iconId and iconId > 0) and math.floor(iconId) or nil,
          })
        end
      end
    end
    return currencies
  end

  if type(GetCurrencyListSize) == "function" and type(GetCurrencyListInfo) == "function" then
    local sizeOk, rawSize = HT.SafeCall(GetCurrencyListSize)
    local size = math.floor(math.max(0, sizeOk and HT.SafeNumber(rawSize, 0) or 0))
    for i = 1, size do
      local ok, name, isHeader, _, _, _, count, icon, maximum = HT.SafeCall(GetCurrencyListInfo, i)
      if ok and not HT.IsSecretValue(isHeader) and not isHeader then
        local safeName = HT.SafeString(name, nil)
        local qty = HT.SafeNumber(count, nil)
        local currencyId = nil
        if type(GetCurrencyListLink) == "function" then
          local linkOk, link = HT.SafeCall(GetCurrencyListLink, i)
          local safeLink = linkOk and HT.SafeString(link, nil) or nil
          if safeLink then
            currencyId = tonumber(string.match(safeLink, "currency:(%d+)"))
          end
        end
        if safeName and qty ~= nil and currencyId and currencyId > 0 then
          local maxQty = HT.SafeNumber(maximum, nil)
          local iconId = HT.SafeNumber(icon, nil)
          table.insert(currencies, {
            currencyId = math.floor(currencyId),
            name = safeName,
            quantity = math.floor(math.max(0, qty)),
            maxQuantity = (maxQty and maxQty > 0) and math.floor(maxQty) or nil,
            iconFileId = (iconId and iconId > 0) and math.floor(iconId) or nil,
          })
        end
      end
    end
  end

  return currencies
end

--- Safely scans primary & secondary professions and skill levels.
function HT.ScanProfessions()
  local professions = {}
  local seen = {}

  if type(GetProfessions) == "function" and type(GetProfessionInfo) == "function" then
    local ok, p1, p2, arch, fish, cook, aid = HT.SafeCall(GetProfessions)
    if ok then
      local slots = {
        { idx = p1, category = "primary" },
        { idx = p2, category = "primary" },
        { idx = cook, category = "secondary" },
        { idx = fish, category = "secondary" },
        { idx = aid, category = "secondary" },
        { idx = arch, category = "secondary" },
      }
      for _, slot in ipairs(slots) do
        local profIdx = HT.SafeNumber(slot.idx, nil)
        if profIdx and profIdx > 0 then
          local infoOk, name, _, skillLevel, maxSkillLevel = HT.SafeCall(GetProfessionInfo, profIdx)
          local safeName = infoOk and HT.SafeString(name, nil) or nil
          if safeName and not seen[safeName] then
            seen[safeName] = true
            local pts = math.floor(math.max(0, HT.SafeNumber(skillLevel, 0)))
            local maxPts = math.floor(math.max(pts, HT.SafeNumber(maxSkillLevel, 0)))
            table.insert(professions, {
              name = safeName,
              category = slot.category,
              skillPoints = pts,
              maxSkillPoints = maxPts,
            })
          end
        end
      end
    end
  end

  if #professions == 0 and type(GetNumSkillLines) == "function" and type(GetSkillLineInfo) == "function" then
    local countOk, rawCount = HT.SafeCall(GetNumSkillLines)
    local count = math.floor(math.max(0, countOk and HT.SafeNumber(rawCount, 0) or 0))
    local inProfSection = false
    for i = 1, count do
      local ok, skillName, isHeader, _, skillRank, _, _, skillMaxRank = HT.SafeCall(GetSkillLineInfo, i)
      if ok then
        local safeName = HT.SafeString(skillName, nil)
        if isHeader then
          local lower = safeName and string.lower(safeName) or ""
          inProfSection = string.find(lower, "profession", 1, true) ~= nil or string.find(lower, "secondary", 1, true) ~= nil
        elseif inProfSection and safeName and not seen[safeName] then
          seen[safeName] = true
          local lower = string.lower(safeName)
          local category = SECONDARY_PROFESSION_KEYS[lower] and "secondary" or "primary"
          local pts = math.floor(math.max(0, HT.SafeNumber(skillRank, 0)))
          local maxPts = math.floor(math.max(pts, HT.SafeNumber(skillMaxRank, 0)))
          if maxPts > 1 then
            table.insert(professions, {
              name = safeName,
              category = category,
              skillPoints = pts,
              maxSkillPoints = maxPts,
            })
          end
        end
      end
    end
  end

  return professions
end

local function MakeFactionKey(name, factionId)
  local slug = string.lower(name)
  slug = string.gsub(slug, "[^%w]+", "-")
  slug = string.gsub(slug, "^%-+", "")
  slug = string.gsub(slug, "%-+$", "")
  if slug ~= "" then
    return slug
  end
  if factionId then
    return "faction-" .. tostring(factionId)
  end
  return "unknown"
end

--- Safely scans known faction standings across `C_Reputation` and Classic APIs.
function HT.ScanReputations()
  local reputations = {}

  if type(C_Reputation) == "table" and type(C_Reputation.GetNumFactions) == "function" and type(C_Reputation.GetFactionDataByIndex) == "function" then
    local numOk, rawNum = HT.SafeCall(C_Reputation.GetNumFactions)
    local count = math.floor(math.max(0, numOk and HT.SafeNumber(rawNum, 0) or 0))
    for i = 1, count do
      local ok, data = HT.SafeCall(C_Reputation.GetFactionDataByIndex, i)
      if ok and type(data) == "table" and not HT.IsSecretValue(data) then
        local name = HT.SafeString(data.name, nil)
        local isPureHeader = data.isHeader == true and data.isHeaderWithRep ~= true
        if name and not isPureHeader then
          local standingId = math.floor(math.min(8, math.max(1, HT.SafeNumber(data.reaction, 4))))
          local barMin = HT.SafeNumber(data.currentReactionThreshold, 0)
          local barMax = HT.SafeNumber(data.nextReactionThreshold, 0)
          local barVal = HT.SafeNumber(data.currentStanding, 0)
          local factionId = HT.SafeNumber(data.factionID, nil)
          table.insert(reputations, {
            factionId = (factionId and factionId > 0) and math.floor(factionId) or nil,
            factionKey = MakeFactionKey(name, factionId),
            name = name,
            standingId = standingId,
            standingName = STANDING_NAMES[standingId] or "Neutral",
            currentValue = math.floor(barVal - barMin),
            maxValue = math.floor(math.max(0, barMax - barMin)),
          })
        end
      end
    end
    return reputations
  end

  if type(GetNumFactions) == "function" and type(GetFactionInfo) == "function" then
    local numOk, rawNum = HT.SafeCall(GetNumFactions)
    local count = math.floor(math.max(0, numOk and HT.SafeNumber(rawNum, 0) or 0))
    for i = 1, count do
      local ok, name, _, standingID, barMin, barMax, barValue, _, _, isHeader, _, hasRep, _, _, factionID =
        HT.SafeCall(GetFactionInfo, i)
      if ok then
        local safeName = HT.SafeString(name, nil)
        local isPureHeader = (not HT.IsSecretValue(isHeader) and isHeader == true)
          and (HT.IsSecretValue(hasRep) or hasRep ~= true)
        if safeName and not isPureHeader then
          local standingId = math.floor(math.min(8, math.max(1, HT.SafeNumber(standingID, 4))))
          local minV = HT.SafeNumber(barMin, 0)
          local maxV = HT.SafeNumber(barMax, 0)
          local val = HT.SafeNumber(barValue, 0)
          local fid = HT.SafeNumber(factionID, nil)
          table.insert(reputations, {
            factionId = (fid and fid > 0) and math.floor(fid) or nil,
            factionKey = MakeFactionKey(safeName, fid),
            name = safeName,
            standingId = standingId,
            standingName = STANDING_NAMES[standingId] or "Neutral",
            currentValue = math.floor(val - minV),
            maxValue = math.floor(math.max(0, maxV - minV)),
          })
        end
      end
    end
  end

  return reputations
end

--- Safely captures active dungeon/raid lockouts with reset timestamps rounded to minutes.
function HT.ScanLockouts()
  local lockouts = {}
  if type(GetNumSavedInstances) ~= "function" or type(GetSavedInstanceInfo) ~= "function" then
    return lockouts
  end

  local now = HT.GetTimestamp()
  if now <= 0 then
    return lockouts
  end

  local numOk, rawNum = HT.SafeCall(GetNumSavedInstances)
  local count = math.floor(math.max(0, numOk and HT.SafeNumber(rawNum, 0) or 0))

  for i = 1, count do
    local ok, name, id, reset, _, locked, extended, _, _, _, difficultyName, numEncounters, encounterProgress =
      HT.SafeCall(GetSavedInstanceInfo, i)
    if ok then
      local safeName = HT.SafeString(name, nil)
      local resetSeconds = HT.SafeNumber(reset, 0)
      local isLocked = not HT.IsSecretValue(locked) and locked == true
      local isExtended = not HT.IsSecretValue(extended) and extended == true
      if safeName and resetSeconds > 0 and (isLocked or isExtended) then
        -- Round resetAt to nearest 60s so duplicate scans coalesce onto the exact reset window.
        local resetAt = math.floor((now + resetSeconds + 30) / 60) * 60
        local lockoutId = HT.SafeNumber(id, nil)
        local progress = HT.SafeNumber(encounterProgress, nil)
        local totalEnc = HT.SafeNumber(numEncounters, nil)
        table.insert(lockouts, {
          instanceName = safeName,
          difficultyName = HT.SafeString(difficultyName, "Normal") or "Normal",
          lockoutId = (lockoutId and lockoutId >= 0) and math.floor(lockoutId) or nil,
          resetAt = resetAt,
          locked = isLocked,
          extended = isExtended,
          encounterProgress = (progress and progress >= 0) and math.floor(progress) or nil,
          totalEncounters = (totalEnc and totalEnc >= 0) and math.floor(totalEnc) or nil,
        })
      end
    end
  end

  return lockouts
end

--- Feature-detects mount and companion pet counts without erroring on Classic-lite clients.
function HT.ScanCollections()
  local mountsCount = nil
  local petsCount = nil

  if type(C_MountJournal) == "table" and type(C_MountJournal.GetMountIDs) == "function" and type(C_MountJournal.GetMountInfoByID) == "function" then
    local ok, ids = HT.SafeCall(C_MountJournal.GetMountIDs)
    if ok and type(ids) == "table" then
      local owned = 0
      for _, mountId in ipairs(ids) do
        local mOk, _, _, _, _, _, _, _, _, _, _, isCollected =
          HT.SafeCall(C_MountJournal.GetMountInfoByID, mountId)
        if mOk and not HT.IsSecretValue(isCollected) and isCollected == true then
          owned = owned + 1
        end
      end
      mountsCount = owned
    end
  elseif type(GetNumCompanions) == "function" then
    local ok, rawCount = HT.SafeCall(GetNumCompanions, "MOUNT")
    local cnt = ok and HT.SafeNumber(rawCount, nil) or nil
    if cnt and cnt >= 0 then
      mountsCount = math.floor(cnt)
    end
  end

  if type(C_PetJournal) == "table" and type(C_PetJournal.GetNumPets) == "function" then
    local ok, _, numOwned = HT.SafeCall(C_PetJournal.GetNumPets)
    local cnt = ok and HT.SafeNumber(numOwned, nil) or nil
    if cnt and cnt >= 0 then
      petsCount = math.floor(cnt)
    end
  elseif type(GetNumCompanions) == "function" then
    local ok, rawCount = HT.SafeCall(GetNumCompanions, "CRITTER")
    local cnt = ok and HT.SafeNumber(rawCount, nil) or nil
    if cnt and cnt >= 0 then
      petsCount = math.floor(cnt)
    end
  end

  if mountsCount == nil and petsCount == nil then
    return nil
  end

  return {
    mountsCount = mountsCount,
    petsCount = petsCount,
  }
end

--- Captures full owner-only Account Vault state onto `entry.vault` while preserving
--- previously cached bank data when the bank frame is closed or unit data is tearing down.
function HT.CaptureVaultSnapshot(reason)
  local entry = HT.GetCharacterEntry()
  local existingVault = type(entry.vault) == "table" and entry.vault or nil

  local bags = HT.ScanBags()
  local bank = HT.ScanBank(existingVault)
  local currencies = HT.ScanCurrencies()
  local professions = HT.ScanProfessions()
  local reputations = HT.ScanReputations()
  local lockouts = HT.ScanLockouts()
  local collections = HT.ScanCollections()

  -- Preserve prior professions/reputations/currencies if logout teardown returns empty tables
  if #professions == 0 and existingVault and type(existingVault.professions) == "table" and #existingVault.professions > 0 then
    professions = existingVault.professions
  end
  if #reputations == 0 and existingVault and type(existingVault.reputations) == "table" and #existingVault.reputations > 0 then
    reputations = existingVault.reputations
  end
  if #currencies == 0 and existingVault and type(existingVault.currencies) == "table" and #existingVault.currencies > 0 then
    currencies = existingVault.currencies
  end

  local containers = {}
  for _, c in ipairs(bags.containers) do
    table.insert(containers, c)
  end
  for _, c in ipairs(bank.containers) do
    table.insert(containers, c)
  end

  local items = {}
  for _, it in ipairs(bags.items) do
    table.insert(items, it)
  end
  for _, it in ipairs(bank.items) do
    table.insert(items, it)
  end

  local now = HT.GetTimestamp()
  if type(HearthAndTrailDB) == "table" and now > 0 then
    HearthAndTrailDB.lastSavedAt = now
    entry.meta.lastSavedAt = now
  end

  entry.vault = {
    schemaVersion = 1,
    capturedAt = now,
    reason = HT.SafeString(reason, "AUTO") or "AUTO",
    bagsTotalSlots = bags.totalSlots,
    bagsUsedSlots = bags.usedSlots,
    bankTotalSlots = bank.totalSlots,
    bankUsedSlots = bank.usedSlots,
    bankCapturedAt = bank.bankCapturedAt,
    containers = containers,
    items = items,
    currencies = currencies,
    professions = professions,
    reputations = reputations,
    lockouts = lockouts,
    collections = collections,
  }

  return entry.vault
end
