local addonName, HT = ...

local coreFrame = CreateFrame("Frame", "HearthAndTrailCoreFrame")
HT.coreFrame = coreFrame

--- Defensively initializes `HearthAndTrailDB` without overwriting existing keys
--- so WoW: Forever cold-start SavedVariables hiccups never wipe stored history.
local function EnsureDatabaseInitialized()
  HearthAndTrailDB = HearthAndTrailDB or {}
  HearthAndTrailDB.schemaVersion = HearthAndTrailDB.schemaVersion or HT.SCHEMA_VERSION
  HearthAndTrailDB.characters = HearthAndTrailDB.characters or {}
end

--- Returns the current character's SavedVariables entry, initializing missing
--- subtables defensively without clobbering existing records.
function HT.GetCharacterEntry()
  EnsureDatabaseInitialized()
  local identity = HT.GetCharacterIdentity()
  local characters = HearthAndTrailDB.characters

  local entry = characters[identity.key]
  if type(entry) ~= "table" then
    entry = {}
    characters[identity.key] = entry
  end

  entry.meta = entry.meta or {
    region = identity.region,
    firstName = identity.firstName,
    surname = identity.surname,
    slug = identity.slug,
    classFile = select(2, UnitClass("player")) or "UNKNOWN",
    raceFile = select(2, UnitRace("player")) or "UNKNOWN",
    faction = UnitFactionGroup("player") or "Neutral",
    ruleset = "Normal",
    isHardcore = false,
  }
  entry.events = entry.events or {}
  entry.snapshots = entry.snapshots or {}

  return entry, identity.key
end

coreFrame:RegisterEvent("ADDON_LOADED")
coreFrame:SetScript("OnEvent", function(_, eventName, loadedAddon)
  if eventName == "ADDON_LOADED" and loadedAddon == addonName then
    HT.SafeCall(EnsureDatabaseInitialized)
  end
end)

SLASH_HEARTHANDTRAIL1 = "/hat"
SlashCmdList["HEARTHANDTRAIL"] = function()
  local entry, charKey = HT.GetCharacterEntry()
  local eventCount = type(entry.events) == "table" and #entry.events or 0

  HT.Print(
    string.format(
      "v%s | Character: %s | Recorded events: %d",
      HT.ADDON_VERSION,
      charKey,
      eventCount
    )
  )
end
