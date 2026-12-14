local addonName, HT = ...

HT.ADDON_NAME = addonName or "HearthAndTrail"
HT.ADDON_VERSION = "0.1.0"
HT.SCHEMA_VERSION = 1

--- Safely invokes `fn` via `pcall`, returning `(ok, ...)`.
function HT.SafeCall(fn, ...)
  if type(fn) ~= "function" then
    return false, "SafeCall expected a function"
  end
  return pcall(fn, ...)
end

--- Resolves the uppercase Battle.net region code (`US`, `EU`, `KR`, `TW`).
function HT.GetRegionCode()
  local ok, portal = HT.SafeCall(GetCVar, "portal")
  if ok and type(portal) == "string" and portal ~= "" then
    local normalized = string.upper(string.sub(portal, 1, 2))
    if normalized == "US" or normalized == "EU" or normalized == "KR" or normalized == "TW" then
      return normalized
    end
  end

  if type(GetCurrentRegionName) == "function" then
    local regionOk, regionName = HT.SafeCall(GetCurrentRegionName)
    if regionOk and type(regionName) == "string" and regionName ~= "" then
      return string.upper(string.sub(regionName, 1, 2))
    end
  end

  return "US"
end

--- Extracts `{ firstName, surname, slug, key }` for realmless WoW: Forever characters.
--- Format: `{REGION}:{FirstName}-{Surname}` (falling back to `{FirstName}-Unknown` if needed).
function HT.GetCharacterIdentity()
  local region = HT.GetRegionCode()
  local rawName, rawSecond

  if type(UnitFullName) == "function" then
    local ok, first, second = HT.SafeCall(UnitFullName, "player")
    if ok then
      rawName = first
      rawSecond = second
    end
  end

  if (not rawName or rawName == "") and type(UnitName) == "function" then
    local ok, first, second = HT.SafeCall(UnitName, "player")
    if ok then
      rawName = first
      rawSecond = second
    end
  end

  rawName = type(rawName) == "string" and rawName ~= "" and rawName or "Unknown"

  local firstName, surname
  if type(rawSecond) == "string" and rawSecond ~= "" then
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

--- Builds `{REGION}:{FirstName}-{Surname}` cleanly for the active player character.
function HT.GetCharacterKey()
  return HT.GetCharacterIdentity().key
end

--- Formats integer copper into `"Xg Ys Zc"`.
function HT.FormatCopper(copper)
  local value = tonumber(copper) or 0
  if value < 0 then
    value = math.abs(value)
  end
  value = math.floor(value)

  local gold = math.floor(value / 10000)
  local silver = math.floor((value % 10000) / 100)
  local bronze = value % 100

  return string.format("%dg %ds %dc", gold, silver, bronze)
end

--- Prints a prefixed message to the default chat frame.
function HT.Print(message)
  if type(DEFAULT_CHAT_FRAME) == "table" and type(DEFAULT_CHAT_FRAME.AddMessage) == "function" then
    DEFAULT_CHAT_FRAME:AddMessage("|cffd9a441[Hearth & Trail]|r " .. tostring(message))
  elseif type(print) == "function" then
    print("[Hearth & Trail] " .. tostring(message))
  end
end
