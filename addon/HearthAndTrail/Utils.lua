local addonName, HT = ...

HT.ADDON_NAME = addonName or "HearthAndTrail"
HT.ADDON_VERSION = "0.13.0"
HT.SCHEMA_VERSION = 2

local HUGE = math.huge

--- Safely invokes `fn` via `pcall`, returning `(ok, ...)`.
function HT.SafeCall(fn, ...)
  if type(fn) ~= "function" then
    return false, "SafeCall expected a function"
  end
  return pcall(fn, ...)
end

--- Checks whether a value is flagged as a secret/restricted value in combat/UI.
function HT.IsSecretValue(val)
  if type(issecretvalue) == "function" then
    local ok, isSecret = pcall(issecretvalue, val)
    if ok and isSecret then
      return true
    end
  end
  return false
end

--- Returns a non-empty, non-secret string or `fallback`.
function HT.SafeString(val, fallback)
  if HT.IsSecretValue(val) then
    return fallback
  end
  if type(val) == "string" and val ~= "" then
    return val
  end
  return fallback
end

--- Returns a finite, non-secret number or `fallback` (rejects NaN and +/-inf).
function HT.SafeNumber(val, fallback)
  if HT.IsSecretValue(val) then
    return fallback
  end
  if type(val) ~= "number" then
    return fallback
  end
  if val ~= val or val == HUGE or val == -HUGE then
    return fallback
  end
  return val
end

--- Rounds a number to 2 decimal places (`0-100` map coordinate precision).
function HT.Round2(num)
  local safe = HT.SafeNumber(num, 0)
  return math.floor(safe * 100 + 0.5) / 100
end

--- Returns UTC epoch seconds safely.
function HT.GetTimestamp()
  local ok, ts = HT.SafeCall(time)
  return HT.SafeNumber(ok and ts or nil, 0)
end

--- Returns session uptime in seconds (`GetTime()`) safely.
function HT.GetUptime()
  local ok, uptime = HT.SafeCall(GetTime)
  return HT.SafeNumber(ok and uptime or nil, 0)
end

--- Cancels a `C_Timer` handle safely and returns `nil` for inline reassignment.
function HT.CancelTimer(timer)
  if timer and type(timer.Cancel) == "function" then
    HT.SafeCall(timer.Cancel, timer)
  end
  return nil
end

--- Builds a canonical `visitedZones` key (`"%d:%s:%d"`), or `nil` when location is empty.
function HT.BuildZoneKey(mapId, zone, instanceId)
  local m = HT.SafeNumber(mapId, 0) or 0
  local z = HT.SafeString(zone, "") or ""
  local inst = HT.SafeNumber(instanceId, 0) or 0
  if m == 0 and z == "" and inst == 0 then
    return nil
  end
  return string.format("%d:%s:%d", math.floor(m), z, math.floor(inst))
end

--- Safely reads the player's current level clamped `>= 1`, with optional numeric `override`.
function HT.GetPlayerLevelSafe(override)
  local overrideLevel = HT.SafeNumber(override, nil)
  if overrideLevel ~= nil then
    return math.floor(math.max(1, overrideLevel))
  end
  local ok, rawLevel = HT.SafeCall(UnitLevel, "player")
  local level = ok and HT.SafeNumber(rawLevel, 1) or 1
  return math.floor(math.max(1, level))
end

--- Safely reads the player's current copper, updating `HT.lastKnownNonZeroMoney` when `> 0`.
--- When `useFallback` is true and current copper is `0`, falls back to `HT.lastKnownNonZeroMoney`.
function HT.GetPlayerMoneySafe(useFallback)
  local ok, rawMoney = HT.SafeCall(GetMoney)
  local current = math.floor(math.max(0, ok and HT.SafeNumber(rawMoney, 0) or 0))
  if current > 0 then
    HT.lastKnownNonZeroMoney = current
  elseif useFallback and HT.lastKnownNonZeroMoney and HT.lastKnownNonZeroMoney > 0 then
    return HT.lastKnownNonZeroMoney
  end
  return current
end

--- Resolves `(itemName, quality, itemLevel)` via `C_Item.GetItemInfo` with Classic fallback.
function HT.GetItemInfoSafe(itemLinkOrId)
  local getItemInfoFn = (type(C_Item) == "table" and C_Item.GetItemInfo) or GetItemInfo
  if type(getItemInfoFn) ~= "function" then
    return nil, nil, nil
  end
  local ok, cachedName, _, cachedQuality, cachedItemLevel = HT.SafeCall(getItemInfoFn, itemLinkOrId)
  if not ok then
    return nil, nil, nil
  end
  return HT.SafeString(cachedName, nil), HT.SafeNumber(cachedQuality, nil), HT.SafeNumber(cachedItemLevel, nil)
end

--- Resolves an item's effective item level via `C_Item.GetDetailedItemLevelInfo` or `GetItemInfo`.
function HT.GetItemLevelSafe(itemLinkOrId)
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

  local _, _, cachedItemLevel = HT.GetItemInfoSafe(itemLinkOrId)
  if cachedItemLevel and cachedItemLevel > 0 then
    return math.floor(cachedItemLevel)
  end

  return nil
end

local function NormalizeRegionCode(raw)
  local safe = HT.SafeString(raw, nil)
  if not safe then
    return nil
  end
  local normalized = string.upper(string.sub(safe, 1, 2))
  if normalized == "US" or normalized == "EU" or normalized == "KR" or normalized == "TW" then
    return normalized
  end
  return nil
end

--- Resolves the uppercase Battle.net region code (`US`, `EU`, `KR`, `TW`).
function HT.GetRegionCode()
  local ok, portal = HT.SafeCall(GetCVar, "portal")
  local portalRegion = ok and NormalizeRegionCode(portal) or nil
  if portalRegion then
    return portalRegion
  end

  if type(GetCurrentRegionName) == "function" then
    local regionOk, regionName = HT.SafeCall(GetCurrentRegionName)
    local apiRegion = regionOk and NormalizeRegionCode(regionName) or nil
    if apiRegion then
      return apiRegion
    end
  end

  return "US"
end

--- Extracts `{ region, regionUpper, firstName, surname, slug, key }` for realmless WoW: Forever characters.
--- Format: `{REGION}:{FirstName}-{Surname}` (falling back to `{FirstName}-Forever` if no surname is exposed).
function HT.GetCharacterIdentity()
  local region = HT.GetRegionCode()
  local rawName, rawSecond

  if type(UnitFullName) == "function" then
    local ok, first, second = HT.SafeCall(UnitFullName, "player")
    if ok then
      rawName = HT.SafeString(first, nil)
      rawSecond = HT.SafeString(second, nil)
    end
  end

  if not rawName and type(UnitName) == "function" then
    local ok, first, second = HT.SafeCall(UnitName, "player")
    if ok then
      rawName = HT.SafeString(first, nil)
      rawSecond = HT.SafeString(second, nil)
    end
  end

  rawName = rawName or "Unknown"

  local firstName, surname
  if rawSecond then
    firstName = rawName
    surname = rawSecond
  else
    local dashFirst, dashSurname = string.match(rawName, "^([^%-]+)%-(.+)$")
    if dashFirst and dashSurname then
      firstName = dashFirst
      surname = dashSurname
    else
      local spaceFirst, spaceSurname = string.match(rawName, "^(%S+)%s+(.+)$")
      firstName = spaceFirst or rawName
      surname = spaceSurname or "Forever"
    end
  end

  local fullName = firstName .. "-" .. surname
  return {
    region = string.lower(region),
    regionUpper = region,
    firstName = firstName,
    surname = surname,
    slug = string.lower(fullName),
    key = region .. ":" .. fullName,
  }
end

--- Returns `{ inGuild, guildName, guildRank }` safely via `HT.SafeCall` + `HT.SafeString`.
function HT.GetGuildInfoSafe()
  local inGuild = nil
  if type(IsInGuild) == "function" then
    local ok, flag = HT.SafeCall(IsInGuild)
    if ok and not HT.IsSecretValue(flag) then
      inGuild = flag == true
    end
  end

  if inGuild == false then
    return { inGuild = false, guildName = nil, guildRank = nil }
  end

  if type(GetGuildInfo) == "function" then
    local ok, gName, gRankName = HT.SafeCall(GetGuildInfo, "player")
    if ok then
      local safeGuild = HT.SafeString(gName, nil)
      local safeRank = HT.SafeString(gRankName, nil)
      if safeGuild then
        return { inGuild = true, guildName = safeGuild, guildRank = safeRank }
      end
    end
  end

  return { inGuild = inGuild, guildName = nil, guildRank = nil }
end

--- Builds `{REGION}:{FirstName}-{Surname}` cleanly for the active player character.
function HT.GetCharacterKey()
  return HT.GetCharacterIdentity().key
end

--- Normalizes ruleset string into `(displayName, isHardcore)`. Returns `nil` if unrecognized.
function HT.NormalizeRuleset(raw)
  local str = HT.SafeString(raw, nil)
  if not str then
    return nil, false
  end

  local lower = string.lower(str)
  lower = string.gsub(lower, "^%s+", "")
  lower = string.gsub(lower, "%s+$", "")

  if lower == "hardcore" or lower == "hc" then
    return "Hardcore", true
  elseif lower == "rp-pvp" or lower == "rppvp" or lower == "rp pvp" then
    return "RP-PvP", false
  elseif lower == "pvp" then
    return "PvP", false
  elseif lower == "rp" then
    return "RP", false
  elseif lower == "normal" or lower == "pve" then
    return "Normal", false
  end

  return nil, false
end

local function ClassifyRulesetText(raw)
  local safe = HT.SafeString(raw, nil)
  if not safe then
    return nil, false
  end
  local lower = string.lower(safe)
  if string.find(lower, "hardcore", 1, true) then
    return "Hardcore", true
  elseif string.find(lower, "rp%-pvp") or string.find(lower, "rppvp", 1, true) then
    return "RP-PvP", false
  elseif string.find(lower, "pvp", 1, true) then
    return "PvP", false
  elseif string.find(lower, "rp", 1, true) then
    return "RP", false
  end
  return nil, false
end

--- Detects Forever ruleset (`ruleset`, `isHardcore`) via game rule APIs or realm/mode naming.
function HT.DetectRulesetInfo()
  if type(C_GameRules) == "table" then
    if type(C_GameRules.IsHardcoreActive) == "function" then
      local ok, isHc = HT.SafeCall(C_GameRules.IsHardcoreActive)
      if ok and not HT.IsSecretValue(isHc) and isHc == true then
        return "Hardcore", true
      end
    end

    if type(C_GameRules.GetActiveGameMode) == "function" then
      local modeOk, mode = HT.SafeCall(C_GameRules.GetActiveGameMode)
      local ruleset, isHc = ClassifyRulesetText(modeOk and mode or nil)
      if ruleset then
        return ruleset, isHc
      end
    end
  end

  if type(GetRealmName) == "function" then
    local realmOk, realmName = HT.SafeCall(GetRealmName)
    local ruleset, isHc = ClassifyRulesetText(realmOk and realmName or nil)
    if ruleset then
      return ruleset, isHc
    end
  end

  return "Normal", false
end

--- Captures current zone, subzone, `uiMapID`, `(x, y)` in `0-100` space, and `GetInstanceInfo()` fallback.
function HT.GetLocationInfo()
  local info = {}

  if type(GetRealZoneText) == "function" then
    local ok, text = HT.SafeCall(GetRealZoneText)
    info.zone = ok and HT.SafeString(text, nil) or nil
  end
  if not info.zone and type(GetZoneText) == "function" then
    local ok, text = HT.SafeCall(GetZoneText)
    info.zone = ok and HT.SafeString(text, nil) or nil
  end

  if type(GetSubZoneText) == "function" then
    local ok, text = HT.SafeCall(GetSubZoneText)
    info.subzone = ok and HT.SafeString(text, nil) or nil
  end

  local inInstance = false
  if type(IsInInstance) == "function" then
    local ok, instFlag, instType = HT.SafeCall(IsInInstance)
    if ok and not HT.IsSecretValue(instFlag) and instFlag then
      inInstance = true
      local safeType = HT.SafeString(instType, nil)
      if safeType == "none" then
        inInstance = false
      end
    end
  end

  if inInstance and type(GetInstanceInfo) == "function" then
    local ok, name, instanceType, difficultyID, _, _, _, _, instanceID = HT.SafeCall(GetInstanceInfo)
    if ok then
      info.instanceName = HT.SafeString(name, nil)
      info.instanceType = HT.SafeString(instanceType, nil)
      info.difficultyId = HT.SafeNumber(difficultyID, nil)
      local safeInstId = HT.SafeNumber(instanceID, nil)
      if safeInstId and safeInstId >= 0 then
        info.instanceId = math.floor(safeInstId)
      end
      if not info.zone and info.instanceName then
        info.zone = info.instanceName
      end
    end
  end

  if type(C_Map) == "table" and type(C_Map.GetBestMapForUnit) == "function" then
    local mapOk, rawMapId = HT.SafeCall(C_Map.GetBestMapForUnit, "player")
    local mapId = mapOk and HT.SafeNumber(rawMapId, nil) or nil
    if mapId and mapId >= 0 then
      info.mapId = math.floor(mapId)
      if type(C_Map.GetPlayerMapPosition) == "function" then
        local posOk, pos = HT.SafeCall(C_Map.GetPlayerMapPosition, info.mapId, "player")
        if posOk and type(pos) == "table" and not HT.IsSecretValue(pos) then
          local px = HT.SafeNumber(pos.x, nil)
          local py = HT.SafeNumber(pos.y, nil)
          if (px == nil or py == nil) and type(pos.GetXY) == "function" then
            local xyOk, gx, gy = HT.SafeCall(pos.GetXY, pos)
            if xyOk then
              px = HT.SafeNumber(gx, nil)
              py = HT.SafeNumber(gy, nil)
            end
          end
          if px and py and px >= 0 and px <= 1 and py >= 0 and py <= 1 then
            info.x = HT.Round2(px * 100)
            info.y = HT.Round2(py * 100)
          end
        end
      end
    end
  end

  return info
end

local ITEM_COLOR_QUALITY = {
  ["9d9d9d"] = 0,
  ["ffffff"] = 1,
  ["1eff00"] = 2,
  ["0070dd"] = 3,
  ["a335ee"] = 4,
  ["ff8000"] = 5,
  ["e6cc80"] = 6,
  ["00ccff"] = 7,
}

--- Parses a WoW item hyperlink string and resolves quality from item cache or link color hex.
function HT.ParseItemLink(text)
  local safeText = HT.SafeString(text, nil)
  if not safeText then
    return nil
  end

  local colorHex, rawItemId, rawEnchantId, itemName = string.match(
    safeText,
    "|c%x%x(%x%x%x%x%x%x)|Hitem:(%d+):(%d*)[^|]*|h%[([^%]]+)%]|h|r"
  )

  local namedQuality = nil
  if not rawItemId then
    local iqDigit, nId, nEnch, nName = string.match(
      safeText,
      "|cnIQ(%d):|Hitem:(%d+):(%d*)[^|]*|h%[([^%]]+)%]|h|r"
    )
    if nId then
      namedQuality = tonumber(iqDigit)
      rawItemId = nId
      rawEnchantId = nEnch
      itemName = nName
    end
  end

  if not rawItemId then
    local gId, gEnch, gName = string.match(
      safeText,
      "|Hitem:(%d+):(%d*)[^|]*|h%[([^%]]+)%]|h"
    )
    if gId then
      rawItemId = gId
      rawEnchantId = gEnch
      itemName = gName
    end
  end

  if not rawItemId then
    local fallbackId = string.match(safeText, "item:(%d+)")
    if not fallbackId then
      return nil
    end
    rawItemId = fallbackId
  end

  local itemId = tonumber(rawItemId)
  if not itemId or itemId <= 0 then
    return nil
  end

  local enchantId = tonumber(rawEnchantId) or 0
  local fullLink = string.match(safeText, "(|c[^|]+|Hitem:[^|]+|h%[[^%]]+%]|h|r)")
    or string.match(safeText, "(|Hitem:[^|]+|h%[[^%]]+%]|h)")
    or safeText
  local quality = namedQuality

  local cachedName, cachedQuality = HT.GetItemInfoSafe(itemId)
  if cachedQuality ~= nil then
    quality = cachedQuality
  end
  if not itemName then
    itemName = cachedName
  end

  if quality == nil and colorHex then
    quality = ITEM_COLOR_QUALITY[string.lower(colorHex)]
  end

  return {
    itemId = math.floor(itemId),
    enchantId = math.floor(enchantId),
    itemName = HT.SafeString(itemName, nil),
    quality = HT.SafeNumber(quality, 1),
    itemLink = fullLink,
  }
end

local cachedOwnLootPatterns = nil

local function BuildPatternFromGlobal(globalFmt)
  local safeFmt = HT.SafeString(globalFmt, nil)
  if not safeFmt then
    return nil
  end
  local escaped = string.gsub(safeFmt, "([%(%)%.%%%+%-%*%?%[%]%^%$])", "%%%1")
  escaped = string.gsub(escaped, "%%%%s", "(.+)")
  escaped = string.gsub(escaped, "%%%%d", "(%%d+)")
  return "^" .. escaped .. "$"
end

--- Checks whether a `CHAT_MSG_LOOT` message describes loot received by the local player.
function HT.IsOwnLootMessage(text)
  local safeText = HT.SafeString(text, nil)
  if not safeText then
    return false
  end

  if not cachedOwnLootPatterns then
    cachedOwnLootPatterns = {}
    local globalsToCheck = {
      LOOT_ITEM_SELF,
      LOOT_ITEM_SELF_MULTIPLE,
      LOOT_ITEM_PUSHED_SELF,
      LOOT_ITEM_PUSHED_SELF_MULTIPLE,
    }
    for _, fmt in ipairs(globalsToCheck) do
      local pat = BuildPatternFromGlobal(fmt)
      if pat then
        table.insert(cachedOwnLootPatterns, pat)
      end
    end
  end

  for _, pat in ipairs(cachedOwnLootPatterns) do
    if string.match(safeText, pat) then
      return true
    end
  end

  if string.match(safeText, "^You receive loot:") or string.match(safeText, "^You receive item:") then
    return true
  end

  return false
end

--- Formats integer copper into `"Xg Ys Zc"`.
function HT.FormatCopper(copper)
  local value = HT.SafeNumber(tonumber(copper), 0)
  if value < 0 then
    value = math.abs(value)
  end
  value = math.floor(value)

  local gold = math.floor(value / 10000)
  local silver = math.floor((value % 10000) / 100)
  local bronze = value % 100

  return string.format("%dg %ds %dc", gold, silver, bronze)
end

--- Formats a duration in seconds into `"Xh Ym"` or `"Ym Zs"`.
function HT.FormatDuration(seconds)
  local total = math.floor(math.max(0, HT.SafeNumber(seconds, 0)))
  local hours = math.floor(total / 3600)
  local minutes = math.floor((total % 3600) / 60)
  local secs = total % 60
  if hours > 0 then
    return string.format("%dh %dm", hours, minutes)
  end
  return string.format("%dm %ds", minutes, secs)
end

--- Formats a UTC epoch timestamp into `"YYYY-MM-DD HH:MM"` safely.
function HT.FormatTimestamp(ts)
  local epoch = HT.SafeNumber(ts, nil)
  if not epoch or epoch <= 0 then
    return nil
  end
  epoch = math.floor(epoch)
  if type(date) == "function" then
    local ok, formatted = HT.SafeCall(date, "%Y-%m-%d %H:%M", epoch)
    local safe = ok and HT.SafeString(formatted, nil) or nil
    if safe then
      return safe
    end
  end
  return tostring(epoch)
end

--- Returns a human-readable realm/ruleset label for Schema v2 metadata.
--- Uses `GetRealmName()` when meaningful; falls back to `{REGION}-{Ruleset}` on realmless Forever clients.
function HT.GetRealmLabel(regionUpper, ruleset)
  local region = HT.SafeString(regionUpper, nil) or HT.GetRegionCode()
  if type(GetRealmName) == "function" then
    local ok, rawRealm = HT.SafeCall(GetRealmName)
    local safeRealm = ok and HT.SafeString(rawRealm, nil) or nil
    if safeRealm then
      local trimmed = string.gsub(safeRealm, "^%s+", "")
      trimmed = string.gsub(trimmed, "%s+$", "")
      if trimmed ~= "" then
        return trimmed
      end
    end
  end
  local safeRuleset = HT.SafeString(ruleset, "Normal") or "Normal"
  return string.upper(region) .. "-" .. safeRuleset
end

--- Extracts a numeric creature/NPC/vehicle ID from a WoW GUID safely.
function HT.ExtractNpcIdFromGuid(guid)
  local safeGuid = HT.SafeString(guid, nil)
  if not safeGuid then
    return nil
  end
  if type(strsplit) == "function" then
    local unitType, _, _, _, _, npcIdStr = strsplit("-", safeGuid)
    if unitType == "Creature" or unitType == "Vehicle" or unitType == "Pet" then
      local num = tonumber(npcIdStr)
      if num and num > 0 then
        return math.floor(num)
      end
    end
  else
    local unitType, npcIdStr = string.match(safeGuid, "^(%a+)%-%d+%-%d+%-%d+%-%d+%-(%d+)")
    if unitType == "Creature" or unitType == "Vehicle" or unitType == "Pet" then
      local num = tonumber(npcIdStr)
      if num and num > 0 then
        return math.floor(num)
      end
    end
  end
  return nil
end

--- Safely scans current party or raid roster (excluding duplicates of the local player).
--- Returns an array of `{ name, class, guild }` (max 40 entries), or `nil` if solo.
function HT.ScanPartyRoster()
  local inRaid = false
  local inGroup = false
  local memberCount = 0

  if type(IsInRaid) == "function" then
    local ok, flag = HT.SafeCall(IsInRaid)
    if ok and not HT.IsSecretValue(flag) and flag == true then
      inRaid = true
    end
  end

  if type(IsInGroup) == "function" then
    local ok, flag = HT.SafeCall(IsInGroup)
    if ok and not HT.IsSecretValue(flag) and flag == true then
      inGroup = true
    end
  end

  if not inRaid and not inGroup then
    return nil
  end

  if type(GetNumGroupMembers) == "function" then
    local ok, rawCount = HT.SafeCall(GetNumGroupMembers)
    memberCount = math.floor(math.max(0, ok and HT.SafeNumber(rawCount, 0) or 0))
  end

  if memberCount <= 0 then
    return nil
  end

  local playerName = nil
  if type(UnitName) == "function" then
    local ok, pName = HT.SafeCall(UnitName, "player")
    playerName = ok and HT.SafeString(pName, nil) or nil
  end

  local prefix = inRaid and "raid" or "party"
  local maxUnits = inRaid and math.min(40, memberCount) or math.min(4, memberCount)
  local party = {}
  local seen = {}

  for i = 1, maxUnits do
    local unit = prefix .. tostring(i)
    local exists = false
    if type(UnitExists) == "function" then
      local ok, flag = HT.SafeCall(UnitExists, unit)
      if ok and not HT.IsSecretValue(flag) and flag == true then
        exists = true
      end
    end

    if exists then
      local nameOk, uName = HT.SafeCall(UnitName, unit)
      local safeName = nameOk and HT.SafeString(uName, nil) or nil
      if safeName and safeName ~= playerName and not seen[safeName] then
        seen[safeName] = true

        local classFile = nil
        if type(UnitClass) == "function" then
          local cOk, _, rawClassFile = HT.SafeCall(UnitClass, unit)
          classFile = cOk and HT.SafeString(rawClassFile, nil) or nil
        end

        local guildName = nil
        if type(GetGuildInfo) == "function" then
          local gOk, rawGuild = HT.SafeCall(GetGuildInfo, unit)
          guildName = gOk and HT.SafeString(rawGuild, nil) or nil
        end

        local member = { name = safeName }
        if classFile then
          member.class = classFile
        end
        if guildName then
          member.guild = guildName
        end
        table.insert(party, member)
      end
    end
  end

  if #party == 0 then
    return nil
  end

  return party
end

local JSON_ESCAPE_MAP = {
  ['"'] = '\\"',
  ["\\"] = "\\\\",
  ["\b"] = "\\b",
  ["\f"] = "\\f",
  ["\n"] = "\\n",
  ["\r"] = "\\r",
  ["\t"] = "\\t",
}

local function EscapeJsonString(str)
  return '"' .. string.gsub(str, '[%c"\\]', function(ch)
    local mapped = JSON_ESCAPE_MAP[ch]
    if mapped then
      return mapped
    end
    return string.format("\\u%04x", string.byte(ch))
  end) .. '"'
end

local function IsJsonArray(tbl)
  local count = 0
  local maxIdx = 0
  for k in pairs(tbl) do
    if type(k) ~= "number" or k < 1 or math.floor(k) ~= k then
      return false, 0
    end
    count = count + 1
    if k > maxIdx then
      maxIdx = k
    end
  end
  if maxIdx == 0 then
    return true, 0
  end
  return count == maxIdx, maxIdx
end

local function EncodeJsonValue(val, depth)
  if depth > 32 or HT.IsSecretValue(val) then
    return "null"
  end

  local t = type(val)
  if t == "nil" then
    return "null"
  elseif t == "boolean" then
    return val and "true" or "false"
  elseif t == "number" then
    local safeNum = HT.SafeNumber(val, nil)
    if not safeNum then
      return "null"
    end
    if math.floor(safeNum) == safeNum and math.abs(safeNum) < 1e15 then
      return string.format("%.0f", safeNum)
    end
    return tostring(safeNum)
  elseif t == "string" then
    return EscapeJsonString(val)
  elseif t == "table" then
    local isArr, arrLen = IsJsonArray(val)
    if isArr then
      if arrLen == 0 then
        return "[]"
      end
      local parts = {}
      for i = 1, arrLen do
        parts[i] = EncodeJsonValue(val[i], depth + 1)
      end
      return "[" .. table.concat(parts, ",") .. "]"
    end

    local keys = {}
    for k, v in pairs(val) do
      local vt = type(v)
      if type(k) == "string" and (vt == "string" or vt == "number" or vt == "boolean" or vt == "table") and not HT.IsSecretValue(v) then
        table.insert(keys, k)
      end
    end
    table.sort(keys)

    if #keys == 0 then
      return "{}"
    end

    local parts = {}
    for i = 1, #keys do
      local k = keys[i]
      parts[i] = EscapeJsonString(k) .. ":" .. EncodeJsonValue(val[k], depth + 1)
    end
    return "{" .. table.concat(parts, ",") .. "}"
  end

  return "null"
end

--- Lightweight deterministic pure-Lua JSON serializer (safe for WoW Lua 5.1).
function HT.EncodeJson(value)
  return EncodeJsonValue(value, 0)
end

local B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
local B64_MAP = {}
for i = 1, #B64_CHARS do
  B64_MAP[i - 1] = string.sub(B64_CHARS, i, i)
end

--- Pure-Lua RFC 4648 Base64 encoder using integer arithmetic (Lua 5.1 safe, no bit lib required).
function HT.Base64Encode(bytes)
  if type(bytes) ~= "string" or #bytes == 0 then
    return ""
  end

  local len = #bytes
  local out = {}
  local outIdx = 0

  for i = 1, len, 3 do
    local b1 = string.byte(bytes, i) or 0
    local b2 = string.byte(bytes, i + 1)
    local b3 = string.byte(bytes, i + 2)

    local n = b1 * 65536 + (b2 or 0) * 256 + (b3 or 0)

    local c1 = math.floor(n / 262144) % 64
    local c2 = math.floor(n / 4096) % 64
    local c3 = math.floor(n / 64) % 64
    local c4 = n % 64

    outIdx = outIdx + 1
    out[outIdx] = B64_MAP[c1]
    outIdx = outIdx + 1
    out[outIdx] = B64_MAP[c2]
    outIdx = outIdx + 1
    out[outIdx] = b2 ~= nil and B64_MAP[c3] or "="
    outIdx = outIdx + 1
    out[outIdx] = b3 ~= nil and B64_MAP[c4] or "="
  end

  return table.concat(out)
end

--- Prints a prefixed message to the default chat frame.
function HT.Print(message)
  if type(DEFAULT_CHAT_FRAME) == "table" and type(DEFAULT_CHAT_FRAME.AddMessage) == "function" then
    DEFAULT_CHAT_FRAME:AddMessage("|cffd9a441[Hearth & Trail]|r " .. tostring(message))
  elseif type(print) == "function" then
    print("[Hearth & Trail] " .. tostring(message))
  end
end
