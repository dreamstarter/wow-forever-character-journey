local _, HT = ...

--- Defensively initializes `HearthAndTrailDB` without overwriting existing keys
--- so WoW: Forever cold-start SavedVariables hiccups never wipe stored history.
function HT.EnsureDatabase()
  HearthAndTrailDB = type(HearthAndTrailDB) == "table" and HearthAndTrailDB or {}
  local hasExistingChars = type(HearthAndTrailDB.characters) == "table" and next(HearthAndTrailDB.characters) ~= nil
  if HearthAndTrailDB.schemaVersion == nil then
    -- Preserve v1 marker when upgrading legacy SavedVariables so HT.MigrateDatabase() runs.
    HearthAndTrailDB.schemaVersion = hasExistingChars and 1 or HT.SCHEMA_VERSION
  end
  HearthAndTrailDB.settings = type(HearthAndTrailDB.settings) == "table" and HearthAndTrailDB.settings or {}
  HearthAndTrailDB.characters = type(HearthAndTrailDB.characters) == "table" and HearthAndTrailDB.characters or {}

  local settings = HearthAndTrailDB.settings
  if settings.autoScreenshotOnLevelUp == nil then
    settings.autoScreenshotOnLevelUp = true
  end
  if settings.autoScreenshotOnHardcoreDeath == nil then
    settings.autoScreenshotOnHardcoreDeath = true
  end
  if settings.autoScreenshotOnBossKill == nil then
    settings.autoScreenshotOnBossKill = true
  end
  if settings.autoScreenshotOnEpicDrop == nil then
    settings.autoScreenshotOnEpicDrop = true
  end
  if settings.cleanHudScreenshot == nil then
    settings.cleanHudScreenshot = true
  end
  if settings.minLootQuality == nil then
    settings.minLootQuality = 2
  end
  if settings.suppressAutoPlayedChat == nil then
    settings.suppressAutoPlayedChat = true
  end
  if settings.trackBreadcrumbs == nil then
    settings.trackBreadcrumbs = true
  end
  if settings.trackCloseCalls == nil then
    settings.trackCloseCalls = true
  end
  if settings.autoScreenshotOnHardcoreCloseCall == nil then
    settings.autoScreenshotOnHardcoreCloseCall = true
  end
end

--- Returns the global addon settings table, initialized defensively.
function HT.GetSettings()
  HT.EnsureDatabase()
  return HearthAndTrailDB.settings
end

--- Returns the current character's SavedVariables entry, initializing missing
--- subtables defensively without clobbering existing records.
function HT.GetCharacterEntry()
  HT.EnsureDatabase()
  local identity = HT.GetCharacterIdentity()
  local characters = HearthAndTrailDB.characters

  local entry = characters[identity.key]
  if type(entry) ~= "table" then
    entry = {}
    characters[identity.key] = entry
  end

  local detectedRuleset, detectedHc = HT.DetectRulesetInfo()
  local classOk, _, classFile = HT.SafeCall(UnitClass, "player")
  local raceOk, _, raceFile = HT.SafeCall(UnitRace, "player")
  local factionOk, faction = HT.SafeCall(UnitFactionGroup, "player")
  local guildInfo = type(HT.GetGuildInfoSafe) == "function" and HT.GetGuildInfoSafe() or nil

  if type(entry.meta) ~= "table" then
    entry.meta = {}
  end

  local meta = entry.meta
  meta.schemaVersion = HT.SCHEMA_VERSION
  meta.addonVersion = HT.ADDON_VERSION
  meta.region = identity.region
  meta.firstName = identity.firstName
  meta.surname = identity.surname
  meta.slug = identity.slug
  meta.name = identity.firstName .. "-" .. identity.surname
  meta.classFile = (classOk and HT.SafeString(classFile, nil)) or HT.SafeString(meta.classFile, "UNKNOWN")
  meta.class = meta.classFile
  meta.raceFile = (raceOk and HT.SafeString(raceFile, nil)) or HT.SafeString(meta.raceFile, "UNKNOWN")
  meta.race = meta.raceFile
  meta.faction = (factionOk and HT.SafeString(faction, nil)) or HT.SafeString(meta.faction, "Neutral")

  if type(guildInfo) == "table" then
    if guildInfo.guildName then
      meta.guildName = guildInfo.guildName
      meta.guild = guildInfo.guildName
      meta.guildRank = guildInfo.guildRank
    elseif guildInfo.inGuild == false then
      meta.guildName = nil
      meta.guild = nil
      meta.guildRank = nil
    end
  end

  if meta.rulesetOverride ~= true then
    local normalizedRuleset, normalizedHc = HT.NormalizeRuleset(detectedRuleset)
    meta.ruleset = normalizedRuleset or HT.SafeString(meta.ruleset, "Normal")
    if detectedHc ~= nil then
      meta.isHardcore = detectedHc
    elseif meta.isHardcore == nil then
      meta.isHardcore = false
    end
  else
    meta.ruleset = HT.SafeString(meta.ruleset, "Normal")
    meta.isHardcore = meta.isHardcore == true
  end

  if type(HT.GetRealmLabel) == "function" then
    meta.realm = HT.GetRealmLabel(identity.regionUpper, meta.ruleset)
  else
    meta.realm = HT.SafeString(meta.realm, identity.regionUpper .. "-" .. meta.ruleset)
  end

  entry.events = type(entry.events) == "table" and entry.events or {}
  entry.snapshots = type(entry.snapshots) == "table" and entry.snapshots or {}
  entry.breadcrumbs = type(entry.breadcrumbs) == "table" and entry.breadcrumbs or {}
  entry.knownRecipes = type(entry.knownRecipes) == "table" and entry.knownRecipes or {}
  entry.repStandings = type(entry.repStandings) == "table" and entry.repStandings or {}
  entry.nemesis = type(entry.nemesis) == "table" and entry.nemesis or {}
  entry.recordedMilestones = type(entry.recordedMilestones) == "table" and entry.recordedMilestones or {}
  entry.skillMilestones = type(entry.skillMilestones) == "table" and entry.skillMilestones or {}
  entry.knownCollections = type(entry.knownCollections) == "table" and entry.knownCollections or {}
  entry.visitedZones = type(entry.visitedZones) == "table" and entry.visitedZones or {}
  entry.killedBosses = type(entry.killedBosses) == "table" and entry.killedBosses or {}
  entry.nextEventSeq = HT.SafeNumber(entry.nextEventSeq, #entry.events)
  entry.nextSnapshotSeq = HT.SafeNumber(entry.nextSnapshotSeq, #entry.snapshots)

  return entry, identity.key
end

--- Returns monotonically increasing interpolated `/played` seconds if anchored in this session,
--- falling back to `lastKnownPlayedSeconds` / `lastPlayedSync.totalSeconds`.
function HT.GetInterpolatedPlayedSeconds(entry)
  local meta = entry.meta or {}
  local lastKnown = HT.SafeNumber(meta.lastKnownPlayedSeconds, nil)
  if lastKnown == nil and type(meta.lastPlayedSync) == "table" then
    lastKnown = HT.SafeNumber(meta.lastPlayedSync.totalSeconds, nil)
  end

  local computed = lastKnown
  if type(HT.runtimePlayedAnchor) == "table" then
    local anchorTotal = HT.SafeNumber(HT.runtimePlayedAnchor.totalSeconds, nil)
    local anchorUptime = HT.SafeNumber(HT.runtimePlayedAnchor.uptimeAtSample, nil)
    if anchorTotal and anchorUptime then
      local elapsed = math.max(0, HT.GetUptime() - anchorUptime)
      computed = math.floor(anchorTotal + elapsed)
    end
  end

  if computed == nil then
    return nil
  end

  if lastKnown and computed < lastKnown then
    computed = math.floor(lastKnown)
  else
    computed = math.floor(computed)
  end

  if lastKnown == nil or computed > lastKnown then
    meta.lastKnownPlayedSeconds = computed
  end

  return computed
end

--- Allocates a strictly monotonic sequence ID for `entry.events`.
function HT.NextEventSeq(entry)
  local currentMax = math.max(HT.SafeNumber(entry.nextEventSeq, 0), #entry.events)
  local nextSeq = math.floor(currentMax) + 1
  entry.nextEventSeq = nextSeq
  return nextSeq
end

--- Allocates a strictly monotonic sequence ID for `entry.snapshots`.
function HT.NextSnapshotSeq(entry)
  local currentMax = math.max(HT.SafeNumber(entry.nextSnapshotSeq, 0), #entry.snapshots)
  local nextSeq = math.floor(currentMax) + 1
  entry.nextSnapshotSeq = nextSeq
  return nextSeq
end

--- Builds a canonical journey event, appends it to `entry.events`, and returns it.
function HT.AppendEvent(eventType, payload, overrides)
  local entry = HT.GetCharacterEntry()
  local opt = type(overrides) == "table" and overrides or {}

  local level = HT.GetPlayerLevelSafe(opt.level)
  local money = math.floor(math.max(0, HT.SafeNumber(opt.money, HT.GetPlayerMoneySafe(false))))

  local loc = HT.GetLocationInfo()
  local played = opt.played ~= nil and HT.SafeNumber(opt.played, nil) or HT.GetInterpolatedPlayedSeconds(entry)
  if played ~= nil then
    played = math.floor(math.max(0, played))
  end

  local seq = HT.NextEventSeq(entry)
  local targetId = HT.SafeNumber(opt.targetId, nil)
  local itemId = HT.SafeNumber(opt.itemId, nil)
  local party = (type(opt.party) == "table" and #opt.party > 0) and opt.party or nil

  local eventRecord = {
    id = seq,
    seq = seq,
    type = eventType,
    ts = HT.SafeNumber(opt.ts, HT.GetTimestamp()),
    level = level,
    played = played,
    money = money,
    mapId = loc.mapId,
    x = loc.x,
    y = loc.y,
    zone = loc.zone,
    subzone = loc.subzone,
    instanceId = loc.instanceId,
    instanceName = loc.instanceName,
    targetId = targetId and math.floor(targetId) or nil,
    itemId = itemId and math.floor(itemId) or nil,
    note = HT.SafeString(opt.note, nil),
    party = party,
    screenshotRequestedAt = HT.SafeNumber(opt.screenshotRequestedAt, nil),
    screenshotHint = HT.SafeString(opt.screenshotHint, nil),
    payload = type(payload) == "table" and payload or {},
  }

  table.insert(entry.events, eventRecord)
  return eventRecord
end
