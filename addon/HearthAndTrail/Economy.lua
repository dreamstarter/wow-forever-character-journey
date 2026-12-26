local _, HT = ...

local economyState = {
  merchantOpen = false,
  auctionOpen = false,
  mailOpen = false,
  tradeOpen = false,
  trainerOpen = false,
  lastQuestTurnInUptime = 0,
  lastRepairCostCopper = 0,
  sessionId = tostring(HT.GetTimestamp()),
}

local lastConsumableUseUptime = 0
local CONSUMABLE_USE_THROTTLE_SECONDS = 3
local QUEST_MONEY_WINDOW_SECONDS = 15
local cachedAuctionPatterns = nil

local RAID_CONSUMABLE_IDS = {
  -- Flasks
  [13510] = "flask", -- Flask of the Titans
  [13511] = "flask", -- Flask of Distilled Wisdom
  [13512] = "flask", -- Flask of Supreme Power
  [13513] = "flask", -- Flask of Chromatic Resistance
  -- Major Mana / Healing Potions
  [13444] = "potion", -- Major Mana Potion
  [13446] = "potion", -- Major Healing Potion
  -- Elixirs
  [13452] = "elixir", -- Elixir of the Mongoose
  [13454] = "elixir", -- Greater Arcane Elixir
  [21546] = "elixir", -- Elixir of Greater Firepower
  [9264] = "elixir", -- Elixir of Shadow Power
  -- Greater Protection Potions
  [13457] = "protection_potion", -- Greater Fire Protection Potion
  [13458] = "protection_potion", -- Greater Nature Protection Potion
  [13459] = "protection_potion", -- Greater Frost Protection Potion
  [13460] = "protection_potion", -- Greater Shadow Protection Potion
  [13461] = "protection_potion", -- Greater Arcane Protection Potion
  -- Utility Combat Potions
  [3387] = "utility_potion", -- Limited Invulnerability Potion
  [5634] = "utility_potion", -- Free Action Potion
  -- Buff Food
  [13928] = "food", -- Grilled Squid
  [20452] = "food", -- Smoked Desert Dumplings
  [21023] = "food", -- Dirge's Kickin' Chimaerok Chops
  -- Weapon Oils & Sharpening Stones
  [20748] = "weapon_oil", -- Brilliant Mana Oil
  [20749] = "weapon_oil", -- Brilliant Wizard Oil
  [12404] = "weapon_stone", -- Dense Sharpening Stone
}

local function BuildPatternFromFormat(globalFmt)
  local safeFmt = HT.SafeString(globalFmt, nil)
  if not safeFmt then
    return nil
  end
  local escaped = string.gsub(safeFmt, "([%(%)%.%%%+%-%*%?%[%]%^%$])", "%%%1")
  escaped = string.gsub(escaped, "%%%%s", "(.+)")
  escaped = string.gsub(escaped, "%%%%d", "(%%d+)")
  return "^" .. escaped .. "$"
end

local function FlushMoneyBeforeContextChange()
  if type(HT.FlushPendingMoney) == "function" then
    HT.SafeCall(HT.FlushPendingMoney)
  end
end

local function ReadRepairAllCostSafe()
  if type(GetRepairAllCost) ~= "function" then
    return 0
  end
  local ok, cost, canRepair = HT.SafeCall(GetRepairAllCost)
  if not ok or HT.IsSecretValue(cost) or HT.IsSecretValue(canRepair) then
    return 0
  end
  if canRepair == false then
    return 0
  end
  local n = HT.SafeNumber(cost, 0)
  return n > 0 and math.floor(n) or 0
end

local function GetSpellNameSafe(spellID)
  local id = HT.SafeNumber(spellID, nil)
  if not id or id <= 0 then
    return nil
  end
  local floored = math.floor(id)

  if type(C_Spell) == "table" and type(C_Spell.GetSpellInfo) == "function" then
    local ok, info = HT.SafeCall(C_Spell.GetSpellInfo, floored)
    if ok and type(info) == "table" and not HT.IsSecretValue(info) then
      local name = HT.SafeString(info.name, nil)
      if name then
        return name
      end
    end
  end

  if type(GetSpellInfo) == "function" then
    local ok, name = HT.SafeCall(GetSpellInfo, floored)
    if ok then
      return HT.SafeString(name, nil)
    end
  end

  return nil
end

local function ClassifyConsumableName(name)
  local safe = HT.SafeString(name, nil)
  if not safe then
    return nil
  end
  local lower = string.lower(safe)
  if string.find(lower, "flask of", 1, true) then
    return "flask"
  end
  if string.find(lower, "greater ", 1, true) and string.find(lower, "protection potion", 1, true) then
    return "protection_potion"
  end
  if string.find(lower, "elixir of", 1, true) or string.find(lower, "arcane elixir", 1, true) then
    return "elixir"
  end
  if string.find(lower, "major mana", 1, true) or string.find(lower, "major healing", 1, true) then
    return "potion"
  end
  if string.find(lower, "limited invulnerability", 1, true) or string.find(lower, "free action potion", 1, true) then
    return "utility_potion"
  end
  if string.find(lower, "wizard oil", 1, true) or string.find(lower, "mana oil", 1, true) then
    return "weapon_oil"
  end
  if string.find(lower, "sharpening stone", 1, true) or string.find(lower, "weightstone", 1, true) then
    return "weapon_stone"
  end
  if string.find(lower, "grilled squid", 1, true)
    or string.find(lower, "smoked desert dumpling", 1, true)
    or string.find(lower, "chimaerok chops", 1, true)
  then
    return "food"
  end
  return nil
end

local CONSUMABLE_SUBCLASS_MAP = {
  [1] = "potion",
  [2] = "elixir",
  [3] = "flask",
  [4] = "scroll",
  [5] = "food",
  [7] = "bandage",
  [8] = "consumable_other",
}

local function ClassifyConsumableByItemClass(itemId)
  local id = HT.SafeNumber(itemId, nil)
  if not id or id <= 0 then
    return nil
  end
  local getInstant = (type(C_Item) == "table" and C_Item.GetItemInfoInstant) or GetItemInfoInstant
  if type(getInstant) ~= "function" then
    return nil
  end
  local ok, _, _, _, _, _, classID, subClassID = HT.SafeCall(getInstant, math.floor(id))
  if not ok then
    return nil
  end
  local safeClassId = HT.SafeNumber(classID, nil)
  if safeClassId ~= 0 then
    return nil
  end
  local safeSubClassId = HT.SafeNumber(subClassID, nil)
  return (safeSubClassId and CONSUMABLE_SUBCLASS_MAP[math.floor(safeSubClassId)]) or "consumable"
end

local function ClassifyConsumable(itemId, name)
  local id = HT.SafeNumber(itemId, nil)
  if id and id > 0 then
    local byId = RAID_CONSUMABLE_IDS[math.floor(id)]
    if byId then
      return byId
    end
  end
  local byName = ClassifyConsumableName(name)
  if byName then
    return byName
  end
  return ClassifyConsumableByItemClass(itemId)
end

local function GetAuctionPatterns()
  if cachedAuctionPatterns then
    return cachedAuctionPatterns
  end
  cachedAuctionPatterns = {}
  local defs = {
    { action = "sold", fmt = ERR_AUCTION_SOLD_S, fallback = "^A buyer has been found for your auction of (.+)%.$" },
    { action = "won", fmt = ERR_AUCTION_WON_S, fallback = "^You won an auction for (.+)$" },
    { action = "outbid", fmt = ERR_AUCTION_OUTBID_S, fallback = "^You have been outbid on (.+)%.$" },
  }
  for _, def in ipairs(defs) do
    local localized = BuildPatternFromFormat(def.fmt)
    if localized then
      table.insert(cachedAuctionPatterns, { action = def.action, pattern = localized })
    end
    if def.fallback then
      table.insert(cachedAuctionPatterns, { action = def.action, pattern = def.fallback })
    end
  end
  return cachedAuctionPatterns
end

--- Merchant UI context handlers.
function HT.RefreshRepairCost()
  if economyState.merchantOpen then
    economyState.lastRepairCostCopper = ReadRepairAllCostSafe()
  end
end

function HT.OnMerchantShow()
  FlushMoneyBeforeContextChange()
  economyState.merchantOpen = true
  economyState.lastRepairCostCopper = ReadRepairAllCostSafe()
end

function HT.OnMerchantClosed()
  FlushMoneyBeforeContextChange()
  economyState.merchantOpen = false
  economyState.lastRepairCostCopper = 0
end

--- Auction House UI context handlers (strictly passive; zero AH scanning or queries).
function HT.OnAuctionShow()
  FlushMoneyBeforeContextChange()
  economyState.auctionOpen = true
end

function HT.OnAuctionClosed()
  FlushMoneyBeforeContextChange()
  economyState.auctionOpen = false
end

--- Mail UI context handlers.
function HT.OnMailShow()
  FlushMoneyBeforeContextChange()
  economyState.mailOpen = true
end

function HT.OnMailClosed()
  FlushMoneyBeforeContextChange()
  economyState.mailOpen = false
end

--- Trade UI context handlers.
function HT.OnTradeShow()
  FlushMoneyBeforeContextChange()
  economyState.tradeOpen = true
end

function HT.OnTradeClosed()
  FlushMoneyBeforeContextChange()
  economyState.tradeOpen = false
end

--- Trainer UI context handlers.
function HT.OnTrainerShow()
  FlushMoneyBeforeContextChange()
  economyState.trainerOpen = true
end

function HT.OnTrainerClosed()
  FlushMoneyBeforeContextChange()
  economyState.trainerOpen = false
end

--- Marks the uptime of a quest reward turn-in for money attribution.
function HT.NoteQuestReward()
  economyState.lastQuestTurnInUptime = HT.GetUptime()
end

--- Classifies a copper delta using active frame context priority.
function HT.ResolveMoneyContext(deltaCopper)
  local delta = HT.SafeNumber(deltaCopper, 0) or 0
  local sessionId = economyState.sessionId

  if economyState.auctionOpen then
    return {
      category = delta >= 0 and "auction_sale" or "auction_buy",
      subCategory = delta >= 0 and "ah_payout" or "ah_spend",
      sessionId = sessionId,
    }
  end

  if economyState.merchantOpen then
    if delta < 0 and economyState.lastRepairCostCopper > 0 then
      local absDelta = math.abs(delta)
      local cachedRepair = economyState.lastRepairCostCopper
      local currentRepair = ReadRepairAllCostSafe()
      local repairDelta = cachedRepair - currentRepair
      local tolerance = math.max(5, math.floor(cachedRepair * 0.05))
      local isRepair = (absDelta == cachedRepair)
        or (math.abs(absDelta - cachedRepair) <= tolerance)
        or (repairDelta > 0 and repairDelta >= (absDelta * 0.8))

      if isRepair then
        economyState.lastRepairCostCopper = (currentRepair < cachedRepair) and currentRepair or 0
        return {
          category = "repair",
          subCategory = "gear_repair",
          sessionId = sessionId,
        }
      end
      economyState.lastRepairCostCopper = currentRepair
    end
    return {
      category = "vendor",
      subCategory = delta >= 0 and "vendor_sale" or "vendor_buy",
      sessionId = sessionId,
    }
  end

  if economyState.mailOpen then
    return {
      category = "mail",
      subCategory = delta >= 0 and "mail_income" or "mail_postage_or_cod",
      sessionId = sessionId,
    }
  end

  if economyState.tradeOpen then
    return {
      category = "trade",
      subCategory = delta >= 0 and "trade_in" or "trade_out",
      sessionId = sessionId,
    }
  end

  if economyState.trainerOpen then
    return {
      category = "trainer",
      subCategory = "skill_training",
      sessionId = sessionId,
    }
  end

  if delta > 0
    and economyState.lastQuestTurnInUptime > 0
    and (HT.GetUptime() - economyState.lastQuestTurnInUptime) <= QUEST_MONEY_WINDOW_SECONDS
  then
    return {
      category = "quest",
      subCategory = "quest_reward",
      sessionId = sessionId,
    }
  end

  return {
    category = delta >= 0 and "loot" or "other",
    subCategory = delta >= 0 and "world_loot" or "misc_sink",
    sessionId = sessionId,
  }
end

--- Passively logs Auction House money flows observed while the AH frame is open.
function HT.RecordAuctionMoneyFlow(deltaCopper)
  local delta = HT.SafeNumber(deltaCopper, 0) or 0
  if delta == 0 then
    return nil
  end
  local action = delta >= 0 and "payout" or "buyout"
  local amountCopper = math.floor(math.abs(delta))
  return HT.AppendEvent("AH_TRANSACTION", {
    action = action,
    amountCopper = amountCopper,
    sessionId = economyState.sessionId,
  }, {
    note = string.format("AH %s", action),
  })
end

--- Passively parses localized/English AH outcome system messages.
function HT.OnEconomySystemMessage(msg)
  local safeMsg = HT.SafeString(msg, nil)
  if not safeMsg then
    return nil
  end

  local patterns = GetAuctionPatterns()
  for _, entry in ipairs(patterns) do
    local matchedItem = string.match(safeMsg, entry.pattern)
    if matchedItem then
      local trimmedItem = string.gsub(matchedItem, "%.+$", "")
      local cleanItem = HT.SafeString(trimmedItem, matchedItem)
      return HT.AppendEvent("AH_TRANSACTION", {
        action = entry.action,
        itemName = cleanItem,
        sessionId = economyState.sessionId,
      }, {
        note = string.format("AH %s: %s", entry.action, cleanItem),
      })
    end
  end

  return nil
end

--- Records consumable acquisitions while Vendor, AH, or Mail frame is open.
function HT.TryLogConsumablePurchase(parsedItem)
  if not economyState.merchantOpen and not economyState.auctionOpen and not economyState.mailOpen then
    return nil
  end
  if type(parsedItem) ~= "table" then
    return nil
  end

  local category = ClassifyConsumable(parsedItem.itemId, parsedItem.itemName)
  if not category then
    return nil
  end

  local source = economyState.auctionOpen and "auction_buy" or (economyState.mailOpen and "mail_ah" or "vendor_buy")
  return HT.AppendEvent("CONSUMABLE_SPEND", {
    source = source,
    category = category,
    itemId = HT.SafeNumber(parsedItem.itemId, nil) and math.floor(parsedItem.itemId) or nil,
    itemName = HT.SafeString(parsedItem.itemName, nil),
    sessionId = economyState.sessionId,
  }, {
    itemId = HT.SafeNumber(parsedItem.itemId, nil) and math.floor(parsedItem.itemId) or nil,
    note = parsedItem.itemName or category,
  })
end

--- Passively records raid/dungeon consumable usage from player spellcasts inside instances.
function HT.OnPlayerSpellcastSucceeded(unitTarget, _, spellID)
  if unitTarget ~= "player" then
    return nil
  end

  local nowUptime = HT.GetUptime()
  if lastConsumableUseUptime > 0 and (nowUptime - lastConsumableUseUptime) < CONSUMABLE_USE_THROTTLE_SECONDS then
    return nil
  end

  local loc = HT.GetLocationInfo()
  if not loc or loc.instanceId == nil then
    return nil
  end

  local spellName = GetSpellNameSafe(spellID)
  local category = ClassifyConsumableName(spellName)
  if not category then
    return nil
  end

  lastConsumableUseUptime = nowUptime
  return HT.AppendEvent("CONSUMABLE_SPEND", {
    source = "use",
    category = category,
    spellId = HT.SafeNumber(spellID, nil) and math.floor(spellID) or nil,
    itemName = spellName,
    instanceId = loc.instanceId,
    instanceName = loc.instanceName,
    sessionId = economyState.sessionId,
  }, {
    note = spellName or category,
  })
end
