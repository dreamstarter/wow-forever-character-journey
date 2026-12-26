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
  local fn = (type(C_Container) == "table" and C_Container.GetContainerNumSlots) or GetContainerNumSlots
  if type(fn) ~= "function" then
    return 0
  end
  local ok, rawSlots = HT.SafeCall(fn, bagId)
  return math.floor(math.max(0, ok and HT.SafeNumber(rawSlots, 0) or 0))
end

local function GetBagNameSafe(bagId)
  if bagId == 0 then
    return "Backpack"
  elseif bagId == -1 then
    return "Main Bank"
  end

  local fn = (type(C_Container) == "table" and C_Container.GetBagName) or GetBagName
  if type(fn) == "function" then
    local ok, rawName = HT.SafeCall(fn, bagId)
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

  local toInvFn = (type(C_Container) == "table" and C_Container.ContainerIDToInventoryID) or ContainerIDToInventoryID
  local invSlot = nil
  if type(toInvFn) == "function" then
    local ok, rawSlot = HT.SafeCall(toInvFn, bagId)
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

  if not itemLink then
    local linkFn = (type(C_Container) == "table" and C_Container.GetContainerItemLink) or GetContainerItemLink
    if type(linkFn) == "function" then
      local ok, link = HT.SafeCall(linkFn, bagId, slotId)
      itemLink = ok and HT.SafeString(link, nil) or nil
    end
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
    local cachedName, cachedQuality = HT.GetItemInfoSafe(itemId)
    itemName = cachedName
    if quality == nil then
      quality = cachedQuality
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
    itemLevel = HT.GetItemLevelSafe(itemLink or itemId),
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

local function AppendCurrencyRecord(out, currencyId, name, qty, maxQty, iconId)
  local safeId = HT.SafeNumber(currencyId, nil)
  if not name or qty == nil or not safeId or safeId <= 0 then
    return
  end
  local safeMax = HT.SafeNumber(maxQty, nil)
  local safeIcon = HT.SafeNumber(iconId, nil)
  table.insert(out, {
    currencyId = math.floor(safeId),
    name = name,
    quantity = math.floor(math.max(0, qty)),
    maxQuantity = (safeMax and safeMax > 0) and math.floor(safeMax) or nil,
    iconFileId = (safeIcon and safeIcon > 0) and math.floor(safeIcon) or nil,
  })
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
        local currencyId = HT.SafeNumber(info.currencyID, nil)
        if (not currencyId or currencyId <= 0) and type(C_CurrencyInfo.GetCurrencyListLink) == "function" then
          local linkOk, link = HT.SafeCall(C_CurrencyInfo.GetCurrencyListLink, i)
          local safeLink = linkOk and HT.SafeString(link, nil) or nil
          if safeLink then
            currencyId = tonumber(string.match(safeLink, "currency:(%d+)"))
          end
        end
        AppendCurrencyRecord(
          currencies,
          currencyId,
          HT.SafeString(info.name, nil),
          HT.SafeNumber(info.quantity, nil),
          info.maxQuantity,
          info.iconFileID
        )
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
        local currencyId = nil
        if type(GetCurrencyListLink) == "function" then
          local linkOk, link = HT.SafeCall(GetCurrencyListLink, i)
          local safeLink = linkOk and HT.SafeString(link, nil) or nil
          if safeLink then
            currencyId = tonumber(string.match(safeLink, "currency:(%d+)"))
          end
        end
        AppendCurrencyRecord(currencies, currencyId, HT.SafeString(name, nil), HT.SafeNumber(count, nil), maximum, icon)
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

local function AppendReputationRecord(out, factionId, name, standingRaw, barMinRaw, barMaxRaw, barValRaw)
  local standingId = math.floor(math.min(8, math.max(1, HT.SafeNumber(standingRaw, 4))))
  local barMin = HT.SafeNumber(barMinRaw, 0)
  local barMax = HT.SafeNumber(barMaxRaw, 0)
  local barVal = HT.SafeNumber(barValRaw, 0)
  local fid = HT.SafeNumber(factionId, nil)
  table.insert(out, {
    factionId = (fid and fid > 0) and math.floor(fid) or nil,
    factionKey = MakeFactionKey(name, fid),
    name = name,
    standingId = standingId,
    standingName = STANDING_NAMES[standingId] or "Neutral",
    currentValue = math.floor(barVal - barMin),
    maxValue = math.floor(math.max(0, barMax - barMin)),
  })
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
          AppendReputationRecord(
            reputations,
            data.factionID,
            name,
            data.reaction,
            data.currentReactionThreshold,
            data.nextReactionThreshold,
            data.currentStanding
          )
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
          AppendReputationRecord(reputations, factionID, safeName, standingID, barMin, barMax, barValue)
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

--- Feature-detects mount, companion pet, and title collections without erroring on Classic-lite clients.
function HT.ScanCollections()
  local mountsCount = nil
  local petsCount = nil
  local titlesCount = nil
  local mounts = {}
  local pets = {}
  local titles = {}
  local MAX_MOUNTS = 300
  local MAX_PETS = 300
  local MAX_TITLES = 150

  if type(C_MountJournal) == "table" and type(C_MountJournal.GetMountIDs) == "function" and type(C_MountJournal.GetMountInfoByID) == "function" then
    local ok, ids = HT.SafeCall(C_MountJournal.GetMountIDs)
    if ok and type(ids) == "table" then
      local owned = 0
      for _, mountId in ipairs(ids) do
        local mOk, rawName, _, rawIcon, _, _, _, _, _, _, _, isCollected =
          HT.SafeCall(C_MountJournal.GetMountInfoByID, mountId)
        if mOk and not HT.IsSecretValue(isCollected) and isCollected == true then
          owned = owned + 1
          if #mounts < MAX_MOUNTS then
            local safeId = HT.SafeNumber(mountId, nil)
            local safeName = HT.SafeString(rawName, nil)
            local safeIcon = HT.SafeNumber(rawIcon, nil)
            if safeId and safeId >= 0 and safeName then
              table.insert(mounts, {
                id = math.floor(safeId),
                name = safeName,
                iconFileId = (safeIcon and safeIcon > 0) and math.floor(safeIcon) or nil,
              })
            end
          end
        end
      end
      mountsCount = owned
    end
  elseif type(GetNumCompanions) == "function" then
    local ok, rawCount = HT.SafeCall(GetNumCompanions, "MOUNT")
    local cnt = ok and HT.SafeNumber(rawCount, nil) or nil
    if cnt and cnt >= 0 then
      mountsCount = math.floor(cnt)
      if type(GetCompanionInfo) == "function" then
        for i = 1, math.min(mountsCount, MAX_MOUNTS) do
          local cOk, creatureId, creatureName, _, rawIcon = HT.SafeCall(GetCompanionInfo, "MOUNT", i)
          if cOk then
            local safeId = HT.SafeNumber(creatureId, nil)
            local safeName = HT.SafeString(creatureName, nil)
            local safeIcon = HT.SafeNumber(rawIcon, nil)
            if safeId and safeId >= 0 and safeName then
              table.insert(mounts, {
                id = math.floor(safeId),
                name = safeName,
                iconFileId = (safeIcon and safeIcon > 0) and math.floor(safeIcon) or nil,
              })
            end
          end
        end
      end
    end
  end

  if type(C_PetJournal) == "table" and type(C_PetJournal.GetNumPets) == "function" then
    local ok, numTotal, numOwned = HT.SafeCall(C_PetJournal.GetNumPets)
    local cnt = ok and HT.SafeNumber(numOwned, nil) or nil
    if cnt and cnt >= 0 then
      petsCount = math.floor(cnt)
      if type(C_PetJournal.GetPetInfoByIndex) == "function" then
        local total = math.floor(math.max(0, HT.SafeNumber(numTotal, 0)))
        local seenSpecies = {}
        for i = 1, math.min(total, 1500) do
          if #pets >= MAX_PETS then
            break
          end
          local pOk, _, speciesID, isOwned, customName, _, _, _, speciesName, icon =
            HT.SafeCall(C_PetJournal.GetPetInfoByIndex, i)
          if pOk and not HT.IsSecretValue(isOwned) and isOwned == true then
            local sid = HT.SafeNumber(speciesID, nil)
            if sid and sid > 0 then
              local flooredSid = math.floor(sid)
              if not seenSpecies[flooredSid] then
                seenSpecies[flooredSid] = true
                local safeName = HT.SafeString(customName, nil) or HT.SafeString(speciesName, nil)
                local safeIcon = HT.SafeNumber(icon, nil)
                if safeName then
                  table.insert(pets, {
                    id = flooredSid,
                    name = safeName,
                    iconFileId = (safeIcon and safeIcon > 0) and math.floor(safeIcon) or nil,
                  })
                end
              end
            end
          end
        end
      end
    end
  elseif type(GetNumCompanions) == "function" then
    local ok, rawCount = HT.SafeCall(GetNumCompanions, "CRITTER")
    local cnt = ok and HT.SafeNumber(rawCount, nil) or nil
    if cnt and cnt >= 0 then
      petsCount = math.floor(cnt)
      if type(GetCompanionInfo) == "function" then
        for i = 1, math.min(petsCount, MAX_PETS) do
          local cOk, creatureId, creatureName, _, rawIcon = HT.SafeCall(GetCompanionInfo, "CRITTER", i)
          if cOk then
            local safeId = HT.SafeNumber(creatureId, nil)
            local safeName = HT.SafeString(creatureName, nil)
            local safeIcon = HT.SafeNumber(rawIcon, nil)
            if safeId and safeId >= 0 and safeName then
              table.insert(pets, {
                id = math.floor(safeId),
                name = safeName,
                iconFileId = (safeIcon and safeIcon > 0) and math.floor(safeIcon) or nil,
              })
            end
          end
        end
      end
    end
  end

  if type(GetNumTitles) == "function" and type(IsTitleKnown) == "function" and type(GetTitleName) == "function" then
    local ok, rawNum = HT.SafeCall(GetNumTitles)
    local totalTitles = math.floor(math.max(0, ok and HT.SafeNumber(rawNum, 0) or 0))
    local ownedTitles = 0
    for titleId = 1, totalTitles do
      local kOk, isKnown = HT.SafeCall(IsTitleKnown, titleId)
      if kOk and not HT.IsSecretValue(isKnown) and isKnown == true then
        ownedTitles = ownedTitles + 1
        if #titles < MAX_TITLES then
          local nOk, rawTitle = HT.SafeCall(GetTitleName, titleId)
          local titleStr = nOk and HT.SafeString(rawTitle, nil) or nil
          if titleStr then
            local trimmed = string.gsub(titleStr, "^%s*(.-)%s*$", "%1")
            local cleanTitle = HT.SafeString(trimmed, titleStr)
            if cleanTitle then
              table.insert(titles, {
                id = titleId,
                name = cleanTitle,
              })
            end
          end
        end
      end
    end
    titlesCount = ownedTitles
  end

  if mountsCount == nil and petsCount == nil and titlesCount == nil then
    return nil
  end

  local result = {
    mountsCount = mountsCount,
    petsCount = petsCount,
    titlesCount = titlesCount,
  }
  if #mounts > 0 then result.mounts = mounts end
  if #pets > 0 then result.pets = pets end
  if #titles > 0 then result.titles = titles end

  if type(HT.SeedKnownCollections) == "function" then
    HT.SafeCall(HT.SeedKnownCollections, result)
  end

  return result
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
  local recipes = type(HT.GetFlattenedKnownRecipes) == "function" and HT.GetFlattenedKnownRecipes(entry) or {}
  local attunements = nil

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
  if #recipes == 0 and existingVault and type(existingVault.recipes) == "table" and #existingVault.recipes > 0 then
    recipes = existingVault.recipes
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

  if type(HT.ScanAttunements) == "function" then
    attunements = HT.ScanAttunements(items)
  else
    attunements = {}
  end
  if #attunements == 0 and existingVault and type(existingVault.attunements) == "table" and #existingVault.attunements > 0 then
    attunements = existingVault.attunements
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
    recipes = recipes,
    attunements = attunements,
  }

  return entry.vault
end
