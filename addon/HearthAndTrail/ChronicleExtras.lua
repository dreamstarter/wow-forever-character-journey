local _, HT = ...

local taxiState = {
  onTaxi = false,
  startAt = nil,
  startMapId = nil,
  startX = nil,
  startY = nil,
  startZone = nil,
  ticker = nil,
}

local deathState = nil
local pendingDuel = nil
local cachedDuelPatterns = nil

local MAX_NEMESIS_ENTRIES = 50
local WEAPON_SKILL_THRESHOLDS = { 100, 200, 300 }
local DUEL_PENDING_TTL_SECONDS = 300

local RIDING_SPELLS = {
  ["apprentice riding"] = true,
  ["journeyman riding"] = true,
  ["expert riding"] = true,
  ["artisan riding"] = true,
  ["master riding"] = true,
  ["riding"] = true,
  ["summon warhorse"] = true,
  ["summon charger"] = true,
  ["summon felsteed"] = true,
  ["summon dreadsteed"] = true,
  ["travel form"] = true,
  ["aquatic form"] = true,
  ["cat form"] = true,
  ["bear form"] = true,
  ["dire bear form"] = true,
  ["moonkin form"] = true,
  ["ghost wolf"] = true,
}

local ICONIC_CLASS_SPELLS = {
  ["blink"] = true,
  ["polymorph"] = true,
  ["pyroblast"] = true,
  ["ice block"] = true,
  ["vanish"] = true,
  ["sprint"] = true,
  ["cheap shot"] = true,
  ["kidney shot"] = true,
  ["adrenaline rush"] = true,
  ["blade flurry"] = true,
  ["feign death"] = true,
  ["tame beast"] = true,
  ["aimed shot"] = true,
  ["bestial wrath"] = true,
  ["berserker stance"] = true,
  ["defensive stance"] = true,
  ["whirlwind"] = true,
  ["mortal strike"] = true,
  ["bloodthirst"] = true,
  ["shield slam"] = true,
  ["recklessness"] = true,
  ["divine shield"] = true,
  ["blessing of kings"] = true,
  ["lay on hands"] = true,
  ["redemption"] = true,
  ["resurrection"] = true,
  ["shadowform"] = true,
  ["power word: shield"] = true,
  ["psychic scream"] = true,
  ["mind control"] = true,
  ["fear"] = true,
  ["summon voidwalker"] = true,
  ["summon succubus"] = true,
  ["summon felhunter"] = true,
  ["summon infernal"] = true,
  ["summon doomguard"] = true,
  ["death coil"] = true,
  ["chain lightning"] = true,
  ["windfury totem"] = true,
  ["reincarnation"] = true,
  ["bloodlust"] = true,
  ["heroism"] = true,
  ["innervate"] = true,
  ["rebirth"] = true,
  ["tranquility"] = true,
}

local CLASSIC_WEAPON_SKILL_NAMES = {
  ["axes"] = true,
  ["two-handed axes"] = true,
  ["swords"] = true,
  ["two-handed swords"] = true,
  ["maces"] = true,
  ["two-handed maces"] = true,
  ["daggers"] = true,
  ["bows"] = true,
  ["crossbows"] = true,
  ["guns"] = true,
  ["polearms"] = true,
  ["staves"] = true,
  ["fist weapons"] = true,
  ["thrown"] = true,
  ["wands"] = true,
  ["unarmed"] = true,
  ["defense"] = true,
}

local function StripRealmSuffix(name)
  local safe = HT.SafeString(name, nil)
  if not safe then
    return nil
  end
  local trimmed = string.match(safe, "^([^%-]+)")
  local result = HT.SafeString(trimmed, safe)
  if result then
    local stripped = string.gsub(result, "^%s*(.-)%s*$", "%1")
    return HT.SafeString(stripped, result)
  end
  return nil
end

local function GetSpellInfoSafe(spellID)
  local id = HT.SafeNumber(spellID, nil)
  if not id or id <= 0 then
    return nil, nil
  end
  local floored = math.floor(id)

  if type(C_Spell) == "table" and type(C_Spell.GetSpellInfo) == "function" then
    local ok, info = HT.SafeCall(C_Spell.GetSpellInfo, floored)
    if ok and type(info) == "table" and not HT.IsSecretValue(info) then
      local name = HT.SafeString(info.name, nil)
      local icon = HT.SafeNumber(info.iconID, nil)
      if name then
        return name, icon and math.floor(icon) or nil
      end
    end
  end

  if type(GetSpellInfo) == "function" then
    local ok, name, _, icon = HT.SafeCall(GetSpellInfo, floored)
    if ok then
      local safeName = HT.SafeString(name, nil)
      local safeIcon = HT.SafeNumber(icon, nil)
      if safeName then
        return safeName, safeIcon and math.floor(safeIcon) or nil
      end
    end
  end

  return nil, nil
end

local function IsUnitOnTaxiSafe()
  if type(UnitOnTaxi) ~= "function" then
    return false
  end
  local ok, onTaxi = HT.SafeCall(UnitOnTaxi, "player")
  if ok and not HT.IsSecretValue(onTaxi) and onTaxi == true then
    return true
  end
  return false
end

local function IsPlayerDeadOrGhostSafe()
  if type(UnitIsDeadOrGhost) ~= "function" then
    return false
  end
  local ok, dead = HT.SafeCall(UnitIsDeadOrGhost, "player")
  if ok and not HT.IsSecretValue(dead) and dead == true then
    return true
  end
  return false
end

local function BuildPositionalPattern(globalFmt)
  local safeFmt = HT.SafeString(globalFmt, nil)
  if not safeFmt then
    return nil, false
  end

  -- Check if positional format swaps %2$s before %1$s
  local pos1 = string.find(safeFmt, "%1$s", 1, true)
  local pos2 = string.find(safeFmt, "%2$s", 1, true)
  local swapped = (pos1 and pos2 and pos2 < pos1) or false

  local escaped = string.gsub(safeFmt, "([%(%)%.%%%+%-%*%?%[%]%^%$])", "%%%1")
  escaped = string.gsub(escaped, "%%%%1%$s", "(.+)")
  escaped = string.gsub(escaped, "%%%%2%$s", "(.+)")
  escaped = string.gsub(escaped, "%%%%s", "(.+)")
  return "^" .. escaped .. "$", swapped
end

local function GetDuelPatterns()
  if cachedDuelPatterns then
    return cachedDuelPatterns
  end
  cachedDuelPatterns = {}

  local defs = {
    { fmt = DUEL_WINNER_KNOCKOUT, reason = "knockout", fallback = "^(.+) has defeated (.+) in a duel$" },
    { fmt = DUEL_WINNER_RETREAT, reason = "flee", fallback = "^(.+) has fled from (.+) in a duel$" },
  }

  for _, def in ipairs(defs) do
    local localized, swapped = BuildPositionalPattern(def.fmt)
    if localized then
      table.insert(cachedDuelPatterns, {
        pattern = localized,
        reason = def.reason,
        swapped = swapped,
      })
    end
    if def.fallback then
      table.insert(cachedDuelPatterns, {
        pattern = def.fallback,
        reason = def.reason,
        swapped = false,
      })
    end
  end

  return cachedDuelPatterns
end

--- #2: Tracks Hearthstone bind location changes safely on login and `PLAYER_BIND_POINT_UPDATE`.
function HT.CheckBindLocation(isLogin)
  if type(GetBindLocation) ~= "function" then
    return nil
  end
  local ok, rawLoc = HT.SafeCall(GetBindLocation)
  local bindLocation = ok and HT.SafeString(rawLoc, nil) or nil
  if not bindLocation then
    return nil
  end

  local entry = HT.GetCharacterEntry()
  local prev = HT.SafeString(entry.lastBindLocation, nil)
  if prev == bindLocation then
    return nil
  end

  entry.lastBindLocation = bindLocation
  local isInitial = (isLogin == true and prev == nil) or nil
  return HT.AppendEvent("HEARTH_BIND_CHANGE", {
    bindLocation = bindLocation,
    previousLocation = prev,
    initial = isInitial,
  }, {
    note = "Bound hearthstone to " .. bindLocation,
  })
end

--- #2: Stops the taxi transition polling ticker if running.
function HT.StopTaxiTicker()
  taxiState.ticker = HT.CancelTimer(taxiState.ticker)
end

--- #2: Detects taxi ride start/end transitions via `UnitOnTaxi("player")`.
function HT.CheckTaxiTransition()
  local currentlyOnTaxi = IsUnitOnTaxiSafe()
  local now = HT.GetTimestamp()
  local loc = HT.GetLocationInfo()

  if currentlyOnTaxi and not taxiState.onTaxi then
    taxiState.onTaxi = true
    taxiState.startAt = now
    taxiState.startMapId = loc.mapId
    taxiState.startX = loc.x
    taxiState.startY = loc.y
    taxiState.startZone = loc.zone

    taxiState.ticker = HT.CancelTimer(taxiState.ticker)
    if type(C_Timer) == "table" and type(C_Timer.NewTicker) == "function" then
      taxiState.ticker = C_Timer.NewTicker(2, function()
        HT.SafeCall(HT.CheckTaxiTransition)
      end)
    end
    return nil
  end

  if not currentlyOnTaxi and taxiState.onTaxi then
    local startAt = taxiState.startAt or now
    local startMapId = taxiState.startMapId
    local startX = taxiState.startX
    local startY = taxiState.startY
    local startZone = taxiState.startZone

    taxiState.onTaxi = false
    taxiState.startAt = nil
    taxiState.startMapId = nil
    taxiState.startX = nil
    taxiState.startY = nil
    taxiState.startZone = nil
    HT.StopTaxiTicker()

    local durationSeconds = math.max(1, now - startAt)
    if durationSeconds < 3 then
      return nil
    end

    local fromLabel = startZone or "Origin"
    local toLabel = loc.zone or "Destination"
    return HT.AppendEvent("FLIGHT_PATH", {
      startMapId = startMapId,
      startX = startX,
      startY = startY,
      startZone = startZone,
      endMapId = loc.mapId,
      endX = loc.x,
      endY = loc.y,
      endZone = loc.zone,
      durationSeconds = durationSeconds,
    }, {
      note = fromLabel .. " -> " .. toLabel,
    })
  end

  return nil
end

--- #9: Records riding/mount unlocks and curated iconic class spells on `LEARNED_SPELL_IN_TAB`.
function HT.OnLearnedSpellInTab(spellID)
  local spellName = GetSpellInfoSafe(spellID)
  if not spellName then
    return nil
  end

  local lower = string.lower(spellName)
  local isRiding = RIDING_SPELLS[lower] == true or string.find(lower, "riding", 1, true) ~= nil
  local isIconic = ICONIC_CLASS_SPELLS[lower] == true
    or string.find(lower, "teleport:", 1, true) == 1
    or string.find(lower, "portal:", 1, true) == 1

  if not isRiding and not isIconic then
    return nil
  end

  local entry = HT.GetCharacterEntry()
  entry.recordedMilestones = type(entry.recordedMilestones) == "table" and entry.recordedMilestones or {}
  local key = "spell:" .. lower
  if entry.recordedMilestones[key] then
    return nil
  end
  entry.recordedMilestones[key] = HT.GetTimestamp()

  local safeId = HT.SafeNumber(spellID, nil)
  local kind = isRiding and "riding" or "spell"
  return HT.AppendEvent("MILESTONE_SKILL", {
    kind = kind,
    spellId = safeId and math.floor(safeId) or nil,
    name = spellName,
  }, {
    note = "Learned " .. spellName,
  })
end

--- #9: Scans weapon skills for crossing 100 / 200 / 300 milestones.
function HT.ScanWeaponSkillMilestones()
  if type(GetNumSkillLines) ~= "function" or type(GetSkillLineInfo) ~= "function" then
    return 0
  end

  local entry = HT.GetCharacterEntry()
  entry.skillMilestones = type(entry.skillMilestones) == "table" and entry.skillMilestones or {}
  local seeded = entry.skillMilestones._seeded == true

  local numOk, rawCount = HT.SafeCall(GetNumSkillLines)
  local count = math.floor(math.max(0, numOk and HT.SafeNumber(rawCount, 0) or 0))
  if count <= 0 then
    return 0
  end

  local inWeaponSection = false
  local emitted = 0

  for i = 1, count do
    local ok, skillName, isHeader, _, skillRank = HT.SafeCall(GetSkillLineInfo, i)
    if ok then
      local safeName = HT.SafeString(skillName, nil)
      if not HT.IsSecretValue(isHeader) and isHeader == true then
        local lowerHeader = safeName and string.lower(safeName) or ""
        inWeaponSection = string.find(lowerHeader, "weapon", 1, true) ~= nil
      elseif safeName then
        local lowerName = string.lower(safeName)
        if inWeaponSection or CLASSIC_WEAPON_SKILL_NAMES[lowerName] == true then
          local rank = math.floor(math.max(0, HT.SafeNumber(skillRank, 0)))
          local prevRank = HT.SafeNumber(entry.skillMilestones[lowerName], 0)

          if not seeded then
            if rank > prevRank then
              entry.skillMilestones[lowerName] = rank
            end
          elseif rank > prevRank then
            for _, threshold in ipairs(WEAPON_SKILL_THRESHOLDS) do
              if prevRank < threshold and rank >= threshold then
                HT.AppendEvent("MILESTONE_SKILL", {
                  kind = "weapon_skill",
                  skillName = safeName,
                  skillRank = rank,
                  threshold = threshold,
                }, {
                  note = string.format("%s reached %d", safeName, threshold),
                })
                emitted = emitted + 1
              end
            end
            entry.skillMilestones[lowerName] = rank
          end
        end
      end
    end
  end

  if not seeded then
    entry.skillMilestones._seeded = true
  end
  return emitted
end

local function PruneNemesisTable(nemesis)
  local count = 0
  local oldestKey = nil
  local oldestAt = nil
  for key, rec in pairs(nemesis) do
    count = count + 1
    local ts = (type(rec) == "table" and HT.SafeNumber(rec.lastAt, 0)) or 0
    if oldestAt == nil or ts < oldestAt then
      oldestAt = ts
      oldestKey = key
    end
  end
  if count > MAX_NEMESIS_ENTRIES and oldestKey then
    nemesis[oldestKey] = nil
  end
end

--- #11: Stores death location/timestamp for corpse-run tracking and updates `entry.nemesis`.
function HT.OnPlayerDeathExtras(killerName, killerId, now, loc)
  local safeLoc = type(loc) == "table" and loc or HT.GetLocationInfo()
  local safeNow = HT.SafeNumber(now, HT.GetTimestamp())
  local safeKiller = HT.SafeString(killerName, "Unknown") or "Unknown"

  deathState = {
    diedAt = safeNow,
    mapId = safeLoc.mapId,
    x = safeLoc.x,
    y = safeLoc.y,
    zone = safeLoc.zone,
    killerName = safeKiller,
    killerId = HT.SafeNumber(killerId, nil),
  }

  if safeKiller == "Unknown" then
    return nil
  end

  local entry = HT.GetCharacterEntry()
  entry.nemesis = type(entry.nemesis) == "table" and entry.nemesis or {}
  local existing = type(entry.nemesis[safeKiller]) == "table" and entry.nemesis[safeKiller] or nil
  local nextCount = (existing and HT.SafeNumber(existing.count, 0) or 0) + 1

  entry.nemesis[safeKiller] = {
    count = math.floor(nextCount),
    lastAt = math.floor(safeNow),
    npcId = HT.SafeNumber(killerId, existing and existing.npcId or nil),
    zone = safeLoc.zone,
  }
  PruneNemesisTable(entry.nemesis)
  return math.floor(nextCount)
end

--- #11: Emits `CORPSE_RUN` when the player revives after a tracked death.
function HT.OnPlayerReviveCheck()
  if not deathState then
    return nil
  end
  if IsPlayerDeadOrGhostSafe() then
    return nil
  end

  local snapshot = deathState
  deathState = nil

  local now = HT.GetTimestamp()
  local loc = HT.GetLocationInfo()
  local ghostSeconds = math.max(1, math.floor(now - (snapshot.diedAt or now)))
  local corpseRunYards = 0

  if snapshot.mapId and loc.mapId == snapshot.mapId
    and snapshot.x and snapshot.y and loc.x and loc.y
  then
    local dx = loc.x - snapshot.x
    local dy = loc.y - snapshot.y
    corpseRunYards = math.floor(math.sqrt(dx * dx + dy * dy) * 25 + 0.5)
  end

  return HT.AppendEvent("CORPSE_RUN", {
    ghostSeconds = ghostSeconds,
    corpseRunYards = corpseRunYards,
    diedAt = snapshot.diedAt,
    deathMapId = snapshot.mapId,
    deathX = snapshot.x,
    deathY = snapshot.y,
    deathZone = snapshot.zone,
    killerName = snapshot.killerName,
    killerId = snapshot.killerId,
  }, {
    note = string.format("Recovered corpse in %ds (%d yd)", ghostSeconds, corpseRunYards),
  })
end

local function InspectUnitMetaByName(unitToken, targetName)
  if type(UnitExists) ~= "function" or type(UnitName) ~= "function" then
    return nil, nil
  end
  local eOk, exists = HT.SafeCall(UnitExists, unitToken)
  if not eOk or HT.IsSecretValue(exists) or exists ~= true then
    return nil, nil
  end
  local nOk, rawName = HT.SafeCall(UnitName, unitToken)
  local unitName = nOk and StripRealmSuffix(rawName) or nil
  if not unitName or string.lower(unitName) ~= string.lower(targetName) then
    return nil, nil
  end

  local classFile = nil
  local level = nil
  if type(UnitClass) == "function" then
    local cOk, _, rawClass = HT.SafeCall(UnitClass, unitToken)
    classFile = cOk and HT.SafeString(rawClass, nil) or nil
  end
  if type(UnitLevel) == "function" then
    local lOk, rawLevel = HT.SafeCall(UnitLevel, unitToken)
    local lvl = lOk and HT.SafeNumber(rawLevel, nil) or nil
    if lvl and lvl > 0 then
      level = math.floor(lvl)
    end
  end
  return classFile, level
end

--- #19: Records pending duel opponent metadata on `DUEL_REQUESTED`.
function HT.OnDuelRequested(opponentName)
  local cleanName = StripRealmSuffix(opponentName)
  if not cleanName then
    return nil
  end

  local oppClass, oppLevel = InspectUnitMetaByName("target", cleanName)
  if not oppClass and not oppLevel then
    oppClass, oppLevel = InspectUnitMetaByName("mouseover", cleanName)
  end

  pendingDuel = {
    opponentName = cleanName,
    opponentClass = oppClass,
    opponentLevel = oppLevel,
    requestedAt = HT.GetTimestamp(),
  }
  return pendingDuel
end

--- #19: Passively parses duel win/loss system messages.
function HT.OnChronicleSystemMessage(msg)
  local safeMsg = HT.SafeString(msg, nil)
  if not safeMsg then
    return nil
  end

  local playerName = nil
  if type(UnitName) == "function" then
    local ok, rawPlayer = HT.SafeCall(UnitName, "player")
    playerName = ok and StripRealmSuffix(rawPlayer) or nil
  end
  if not playerName then
    return nil
  end
  local playerLower = string.lower(playerName)

  local patterns = GetDuelPatterns()
  for _, entry in ipairs(patterns) do
    local first, second = string.match(safeMsg, entry.pattern)
    if first and second then
      local actorA = StripRealmSuffix(entry.swapped and second or first)
      local actorB = StripRealmSuffix(entry.swapped and first or second)
      if actorA and actorB then
        local winner, loser
        if entry.reason == "flee" then
          -- "%s has fled from %s in a duel": actorA fled (loser), actorB won.
          loser = actorA
          winner = actorB
        else
          -- "%s has defeated %s in a duel": actorA won, actorB lost.
          winner = actorA
          loser = actorB
        end

        local winnerLower = string.lower(winner)
        local loserLower = string.lower(loser)
        local outcome = nil
        local opponentName = nil

        if winnerLower == playerLower then
          outcome = "win"
          opponentName = loser
        elseif loserLower == playerLower then
          outcome = "loss"
          opponentName = winner
        end

        if outcome and opponentName then
          local oppClass = nil
          local oppLevel = nil
          local now = HT.GetTimestamp()
          if pendingDuel
            and pendingDuel.opponentName
            and string.lower(pendingDuel.opponentName) == string.lower(opponentName)
            and (now - (pendingDuel.requestedAt or 0)) <= DUEL_PENDING_TTL_SECONDS
          then
            oppClass = pendingDuel.opponentClass
            oppLevel = pendingDuel.opponentLevel
          else
            oppClass, oppLevel = InspectUnitMetaByName("target", opponentName)
          end
          pendingDuel = nil

          local loc = HT.GetLocationInfo()
          return HT.AppendEvent("DUEL_RESULT", {
            outcome = outcome,
            opponentName = opponentName,
            opponentClass = oppClass,
            opponentLevel = oppLevel,
            reason = entry.reason,
            zone = loc.zone,
          }, {
            note = outcome == "win"
              and ("Defeated " .. opponentName .. " in a duel")
              or ("Lost duel to " .. opponentName),
          })
        end
      end
    end
  end

  return nil
end

local function EnsureKnownCollections(entry)
  entry.knownCollections = type(entry.knownCollections) == "table" and entry.knownCollections or {}
  entry.knownCollections.mounts = type(entry.knownCollections.mounts) == "table" and entry.knownCollections.mounts or {}
  entry.knownCollections.pets = type(entry.knownCollections.pets) == "table" and entry.knownCollections.pets or {}
  entry.knownCollections.titles = type(entry.knownCollections.titles) == "table" and entry.knownCollections.titles or {}
  return entry.knownCollections
end

--- #20: Seeds known mounts/pets/titles without emitting backfill events.
function HT.SeedKnownCollections(collections)
  if type(collections) ~= "table" then
    return
  end
  local entry = HT.GetCharacterEntry()
  local known = EnsureKnownCollections(entry)
  if known._seeded == true then
    return
  end

  if type(collections.mounts) == "table" then
    for _, item in ipairs(collections.mounts) do
      local id = type(item) == "table" and HT.SafeNumber(item.id, nil) or nil
      if id and id >= 0 then
        known.mounts[tostring(math.floor(id))] = true
      end
    end
  end
  if type(collections.pets) == "table" then
    for _, item in ipairs(collections.pets) do
      local id = type(item) == "table" and HT.SafeNumber(item.id, nil) or nil
      if id and id >= 0 then
        known.pets[tostring(math.floor(id))] = true
      end
    end
  end
  if type(collections.titles) == "table" then
    for _, item in ipairs(collections.titles) do
      local id = type(item) == "table" and HT.SafeNumber(item.id, nil) or nil
      if id and id >= 0 then
        known.titles[tostring(math.floor(id))] = true
      end
    end
  end

  known._seeded = true
end

--- #20: Emits `COLLECTION_EARNED` when a new mount is collected.
function HT.OnNewMountAdded(mountId)
  local id = HT.SafeNumber(mountId, nil)
  if not id or id < 0 then
    return nil
  end
  local floored = math.floor(id)
  local entry = HT.GetCharacterEntry()
  local known = EnsureKnownCollections(entry)
  if known._seeded ~= true then
    return nil
  end

  local key = tostring(floored)
  if known.mounts[key] then
    return nil
  end
  known.mounts[key] = true

  local name = "Mount #" .. key
  local iconFileId = nil
  if type(C_MountJournal) == "table" and type(C_MountJournal.GetMountInfoByID) == "function" then
    local ok, rawName, _, rawIcon = HT.SafeCall(C_MountJournal.GetMountInfoByID, floored)
    if ok then
      name = HT.SafeString(rawName, name) or name
      local iconNum = HT.SafeNumber(rawIcon, nil)
      if iconNum and iconNum > 0 then
        iconFileId = math.floor(iconNum)
      end
    end
  end

  return HT.AppendEvent("COLLECTION_EARNED", {
    kind = "mount",
    collectionId = floored,
    name = name,
    iconFileId = iconFileId,
  }, {
    note = "Earned mount: " .. name,
  })
end

--- #20: Emits `COLLECTION_EARNED` when a new pet is collected.
function HT.OnNewPetAdded(petGuid)
  local safeGuid = HT.SafeString(petGuid, nil)
  if not safeGuid then
    return nil
  end
  local entry = HT.GetCharacterEntry()
  local known = EnsureKnownCollections(entry)
  if known._seeded ~= true then
    return nil
  end

  local speciesId = nil
  local name = nil
  local iconFileId = nil
  if type(C_PetJournal) == "table" and type(C_PetJournal.GetPetInfoByPetID) == "function" then
    local ok, rawSpeciesId, customName, _, _, _, _, _, rawName, rawIcon =
      HT.SafeCall(C_PetJournal.GetPetInfoByPetID, safeGuid)
    if ok then
      speciesId = HT.SafeNumber(rawSpeciesId, nil)
      name = HT.SafeString(customName, nil) or HT.SafeString(rawName, nil)
      local iconNum = HT.SafeNumber(rawIcon, nil)
      if iconNum and iconNum > 0 then
        iconFileId = math.floor(iconNum)
      end
    end
  end

  if not speciesId or speciesId <= 0 then
    return nil
  end
  local floored = math.floor(speciesId)
  local key = tostring(floored)
  if known.pets[key] then
    return nil
  end
  known.pets[key] = true

  local resolvedName = name or ("Pet #" .. key)
  return HT.AppendEvent("COLLECTION_EARNED", {
    kind = "pet",
    collectionId = floored,
    name = resolvedName,
    iconFileId = iconFileId,
  }, {
    note = "Collected pet: " .. resolvedName,
  })
end

--- #20: Emits `COLLECTION_EARNED` when a new title is unlocked.
function HT.OnPlayerTitlesUpdate()
  if type(GetNumTitles) ~= "function" or type(IsTitleKnown) ~= "function" or type(GetTitleName) ~= "function" then
    return 0
  end
  local entry = HT.GetCharacterEntry()
  local known = EnsureKnownCollections(entry)
  if known._seeded ~= true then
    return 0
  end

  local numOk, rawNum = HT.SafeCall(GetNumTitles)
  local count = math.floor(math.max(0, numOk and HT.SafeNumber(rawNum, 0) or 0))
  local emitted = 0

  for titleId = 1, count do
    local kOk, isKnown = HT.SafeCall(IsTitleKnown, titleId)
    if kOk and not HT.IsSecretValue(isKnown) and isKnown == true then
      local key = tostring(titleId)
      if not known.titles[key] then
        local nOk, rawTitle = HT.SafeCall(GetTitleName, titleId)
        local titleStr = nOk and HT.SafeString(rawTitle, nil) or nil
        if titleStr then
          local trimmed = string.gsub(titleStr, "^%s*(.-)%s*$", "%1")
          local cleanTitle = HT.SafeString(trimmed, titleStr) or titleStr
          known.titles[key] = true
          HT.AppendEvent("COLLECTION_EARNED", {
            kind = "title",
            collectionId = titleId,
            name = cleanTitle,
          }, {
            note = "Earned title: " .. cleanTitle,
          })
          emitted = emitted + 1
        end
      end
    end
  end

  return emitted
end
