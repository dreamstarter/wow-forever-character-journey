local _, HT = ...

local MAX_RECIPES_PER_PROF = 350
local MAX_TOTAL_RECIPES = 700
local RECIPE_SCAN_COOLDOWN_SECONDS = 5

local activeEncounter = nil
local sessionPullCounts = {}
local activeInstanceRun = nil
local lastRecipeScanUptime = 0
local cachedCraftCreatedPatterns = nil

local ATTUNEMENT_DEFS = {
  { key = "molten_core", label = "Molten Core", questIds = { 7848 } },
  { key = "onyxia", label = "Onyxia's Lair", questIds = { 6502, 6602 }, itemIds = { 16309 } },
  { key = "bwl", label = "Blackwing Lair", questIds = { 7761 } },
  { key = "aq_scepter", label = "Ahn'Qiraj Gate", questIds = { 8742 } },
  { key = "naxxramas", label = "Naxxramas", questIds = { 9121, 9122, 9123 } },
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

local function MakeEncounterKey(encounterID, encounterName)
  local encId = HT.SafeNumber(encounterID, nil)
  if encId and encId > 0 then
    return "enc:" .. tostring(math.floor(encId))
  end
  local safeName = HT.SafeString(encounterName, "Boss") or "Boss"
  return "name:" .. string.lower(safeName)
end

--- Caches active encounter metadata on `ENCOUNTER_START` (non-CLEU).
function HT.HandleEncounterStart(encounterID, encounterName, difficultyID, groupSize)
  local encId = HT.SafeNumber(encounterID, nil)
  local safeName = HT.SafeString(encounterName, nil)
  activeEncounter = {
    key = MakeEncounterKey(encId, safeName),
    encounterId = encId and math.floor(encId) or nil,
    encounterName = safeName or (encId and ("Boss #" .. tostring(math.floor(encId))) or "Boss"),
    difficultyId = HT.SafeNumber(difficultyID, nil),
    groupSize = HT.SafeNumber(groupSize, nil),
    startedAt = HT.GetTimestamp(),
    startUptime = HT.GetUptime(),
    party = type(HT.ScanPartyRoster) == "function" and HT.ScanPartyRoster() or nil,
  }
end

--- Resolves duration + monotonic pull index on `ENCOUNTER_END`.
--- When `success == 0`, logs a `BOSS_WIPE` event automatically.
function HT.ConsumeEncounterOutcome(encounterID, encounterName, difficultyID, groupSize, success)
  local encId = HT.SafeNumber(encounterID, nil)
  local safeName = HT.SafeString(encounterName, nil)
    or (activeEncounter and activeEncounter.encounterName)
    or (encId and ("Boss #" .. tostring(math.floor(encId))) or "Boss")
  local dedupKey = MakeEncounterKey(encId, safeName)

  local durationSeconds = nil
  local startedAt = nil
  local cachedParty = nil
  if activeEncounter and (activeEncounter.key == dedupKey or activeEncounter.encounterName == safeName) then
    durationSeconds = math.floor(math.max(0, HT.GetUptime() - (activeEncounter.startUptime or HT.GetUptime())))
    startedAt = activeEncounter.startedAt
    cachedParty = activeEncounter.party
  end
  activeEncounter = nil

  local pullIndex = (HT.SafeNumber(sessionPullCounts[dedupKey], 0) or 0) + 1
  sessionPullCounts[dedupKey] = pullIndex

  local okSuccess = HT.SafeNumber(success, nil)
  if okSuccess == 0 then
    local now = HT.GetTimestamp()
    local party = (type(HT.ScanPartyRoster) == "function" and HT.ScanPartyRoster()) or cachedParty
    local durText = durationSeconds and HT.FormatDuration(durationSeconds) or nil
    local noteText = durText
      and string.format("Wipe #%d on %s (%s)", pullIndex, safeName, durText)
      or string.format("Wipe #%d on %s", pullIndex, safeName)

    HT.AppendEvent("BOSS_WIPE", {
      encounterId = encId and math.floor(encId) or nil,
      encounterName = safeName,
      difficultyId = HT.SafeNumber(difficultyID, nil),
      groupSize = HT.SafeNumber(groupSize, nil),
      durationSeconds = durationSeconds,
      startedAt = startedAt,
      pullIndex = pullIndex,
    }, {
      ts = now,
      targetId = encId and math.floor(encId) or nil,
      note = noteText,
      party = party,
    })
  end

  return {
    durationSeconds = durationSeconds,
    pullIndex = pullIndex,
    startedAt = startedAt,
  }
end

--- Starts, switches, or finalizes an active dungeon/raid run timer on zone changes.
function HT.UpdateInstanceRun(loc)
  if type(loc) ~= "table" then
    return
  end

  local instId = HT.SafeNumber(loc.instanceId, nil)
  local instType = HT.SafeString(loc.instanceType, nil)
  local isTrackedInstance = instId ~= nil and (instType == "party" or instType == "raid")

  if not isTrackedInstance then
    HT.FinalizeInstanceRun()
    return
  end

  local flooredId = math.floor(instId)
  if activeInstanceRun and activeInstanceRun.instanceId == flooredId then
    return
  end

  HT.FinalizeInstanceRun()

  activeInstanceRun = {
    instanceId = flooredId,
    instanceName = HT.SafeString(loc.instanceName, loc.zone) or ("Instance #" .. tostring(flooredId)),
    instanceType = instType,
    difficultyId = HT.SafeNumber(loc.difficultyId, nil),
    startedAt = HT.GetTimestamp(),
    startUptime = HT.GetUptime(),
    deaths = 0,
    bossSplits = {},
    party = type(HT.ScanPartyRoster) == "function" and HT.ScanPartyRoster() or nil,
  }
end

--- Increments death counter on the active dungeon/raid run.
function HT.RecordInstanceDeath()
  if activeInstanceRun then
    activeInstanceRun.deaths = (activeInstanceRun.deaths or 0) + 1
  end
end

--- Appends a boss split timestamp to the active dungeon/raid run.
function HT.RecordInstanceBossSplit(encounterName, encounterId, fightSeconds)
  if not activeInstanceRun then
    return
  end
  local splitSeconds = math.floor(math.max(0, HT.GetUptime() - (activeInstanceRun.startUptime or HT.GetUptime())))
  table.insert(activeInstanceRun.bossSplits, {
    bossName = HT.SafeString(encounterName, "Boss") or "Boss",
    encounterId = HT.SafeNumber(encounterId, nil) and math.floor(encounterId) or nil,
    splitSeconds = splitSeconds,
    fightSeconds = HT.SafeNumber(fightSeconds, nil) and math.floor(fightSeconds) or nil,
    ts = HT.GetTimestamp(),
  })
  if not activeInstanceRun.party and type(HT.ScanPartyRoster) == "function" then
    activeInstanceRun.party = HT.ScanPartyRoster()
  end
end

--- Emits an `INSTANCE_SPLIT` event when leaving a run that recorded bosses or lasted >= 60s.
function HT.FinalizeInstanceRun()
  if not activeInstanceRun then
    return nil
  end

  local run = activeInstanceRun
  activeInstanceRun = nil

  local now = HT.GetTimestamp()
  local durationSeconds = math.floor(math.max(0, HT.GetUptime() - (run.startUptime or HT.GetUptime())))
  if durationSeconds == 0 and run.startedAt and now > run.startedAt then
    durationSeconds = now - run.startedAt
  end

  local bossCount = type(run.bossSplits) == "table" and #run.bossSplits or 0
  if bossCount == 0 and durationSeconds < 60 then
    return nil
  end

  local deathCount = run.deaths or 0
  local deathless = deathCount == 0 and bossCount > 0
  local noteText = string.format(
    "%s — %d boss%s in %s%s",
    run.instanceName,
    bossCount,
    bossCount == 1 and "" or "es",
    HT.FormatDuration(durationSeconds),
    deathless and " (Deathless)" or ""
  )

  return HT.AppendEvent("INSTANCE_SPLIT", {
    instanceId = run.instanceId,
    instanceName = run.instanceName,
    instanceType = run.instanceType,
    difficultyId = run.difficultyId,
    startedAt = run.startedAt,
    endedAt = now,
    durationSeconds = durationSeconds,
    deathCount = deathCount,
    bossCount = bossCount,
    deathless = deathless,
    bossSplits = run.bossSplits,
  }, {
    ts = now,
    note = noteText,
    party = run.party,
  })
end

--- Safely scans known recipes for the currently open profession window (Patch 12.0 + Classic).
function HT.ScanKnownRecipes()
  local nowUptime = HT.GetUptime()
  if lastRecipeScanUptime > 0 and (nowUptime - lastRecipeScanUptime) < RECIPE_SCAN_COOLDOWN_SECONDS then
    return 0
  end
  lastRecipeScanUptime = nowUptime

  local professionName = nil
  local recipes = {}

  if type(C_TradeSkillUI) == "table" and type(C_TradeSkillUI.GetAllRecipeIDs) == "function" and type(C_TradeSkillUI.GetRecipeInfo) == "function" then
    if type(C_TradeSkillUI.GetBaseProfessionInfo) == "function" then
      local ok, info = HT.SafeCall(C_TradeSkillUI.GetBaseProfessionInfo)
      if ok and type(info) == "table" and not HT.IsSecretValue(info) then
        professionName = HT.SafeString(info.professionName, nil)
      end
    end
    if not professionName and type(C_TradeSkillUI.GetTradeSkillLine) == "function" then
      local ok, _, lineName = HT.SafeCall(C_TradeSkillUI.GetTradeSkillLine)
      professionName = ok and HT.SafeString(lineName, nil) or nil
    end

    local idsOk, recipeIds = HT.SafeCall(C_TradeSkillUI.GetAllRecipeIDs)
    if idsOk and type(recipeIds) == "table" and professionName then
      for _, rawId in ipairs(recipeIds) do
        if #recipes >= MAX_RECIPES_PER_PROF then
          break
        end
        local recipeId = HT.SafeNumber(rawId, nil)
        if recipeId and recipeId > 0 then
          local rOk, rInfo = HT.SafeCall(C_TradeSkillUI.GetRecipeInfo, math.floor(recipeId))
          if rOk and type(rInfo) == "table" and not HT.IsSecretValue(rInfo) and rInfo.learned == true then
            local name = HT.SafeString(rInfo.name, nil)
            if name then
              local itemId = nil
              local quality = nil
              if type(C_TradeSkillUI.GetRecipeItemLink) == "function" then
                local lOk, link = HT.SafeCall(C_TradeSkillUI.GetRecipeItemLink, math.floor(recipeId))
                if lOk and link then
                  local parsed = HT.ParseItemLink(link)
                  if parsed then
                    itemId = parsed.itemId
                    quality = parsed.quality
                  end
                end
              end
              table.insert(recipes, {
                recipeId = math.floor(recipeId),
                itemId = itemId,
                name = name,
                profession = professionName,
                category = HT.SafeString(rInfo.categoryName, nil),
                quality = quality,
              })
            end
          end
        end
      end
    end
  elseif type(GetTradeSkillLine) == "function" and type(GetNumTradeSkills) == "function" and type(GetTradeSkillInfo) == "function" then
    local lineOk, lineName = HT.SafeCall(GetTradeSkillLine)
    professionName = lineOk and HT.SafeString(lineName, nil) or nil
    local countOk, rawCount = HT.SafeCall(GetNumTradeSkills)
    local count = math.floor(math.max(0, countOk and HT.SafeNumber(rawCount, 0) or 0))
    local currentCategory = nil

    if professionName and count > 0 then
      for i = 1, count do
        if #recipes >= MAX_RECIPES_PER_PROF then
          break
        end
        local sOk, skillName, skillType = HT.SafeCall(GetTradeSkillInfo, i)
        if sOk then
          local safeName = HT.SafeString(skillName, nil)
          local safeType = HT.SafeString(skillType, nil)
          if safeType == "header" or safeType == "subheader" then
            currentCategory = safeName
          elseif safeName then
            local itemId = nil
            local quality = nil
            if type(GetTradeSkillItemLink) == "function" then
              local lOk, link = HT.SafeCall(GetTradeSkillItemLink, i)
              if lOk and link then
                local parsed = HT.ParseItemLink(link)
                if parsed then
                  itemId = parsed.itemId
                  quality = parsed.quality
                end
              end
            end
            local syntheticId = itemId or (1000000 + i)
            table.insert(recipes, {
              recipeId = math.floor(syntheticId),
              itemId = itemId,
              name = safeName,
              profession = professionName,
              category = currentCategory,
              quality = quality,
            })
          end
        end
      end
    end
  end

  if professionName and #recipes > 0 then
    local entry = HT.GetCharacterEntry()
    entry.knownRecipes = type(entry.knownRecipes) == "table" and entry.knownRecipes or {}
    entry.knownRecipes[professionName] = recipes
    return #recipes
  end

  return 0
end

--- Flattens cached `entry.knownRecipes` into a bounded array for Vault sync.
function HT.GetFlattenedKnownRecipes(entry)
  local out = {}
  if type(entry) ~= "table" or type(entry.knownRecipes) ~= "table" then
    return out
  end

  for profName, list in pairs(entry.knownRecipes) do
    if type(list) == "table" then
      for _, recipe in ipairs(list) do
        if #out >= MAX_TOTAL_RECIPES then
          return out
        end
        if type(recipe) == "table" and HT.SafeNumber(recipe.recipeId, nil) and HT.SafeString(recipe.name, nil) then
          table.insert(out, {
            recipeId = math.floor(recipe.recipeId),
            itemId = HT.SafeNumber(recipe.itemId, nil) and math.floor(recipe.itemId) or nil,
            name = recipe.name,
            profession = HT.SafeString(recipe.profession, profName) or profName,
            category = HT.SafeString(recipe.category, nil),
            quality = HT.SafeNumber(recipe.quality, nil) and math.floor(recipe.quality) or nil,
          })
        end
      end
    end
  end

  return out
end

--- Detects crafted Rare/Epic items from `CHAT_MSG_LOOT` and emits `CRAFT_MASTERWORK`.
function HT.TryLogCraftMasterwork(chatText)
  local safeText = HT.SafeString(chatText, nil)
  if not safeText then
    return false
  end

  if not cachedCraftCreatedPatterns then
    cachedCraftCreatedPatterns = {}
    local formats = {
      LOOT_ITEM_CREATED_SELF,
      LOOT_ITEM_CREATED_SELF_MULTIPLE,
    }
    for _, fmt in ipairs(formats) do
      local pat = BuildPatternFromFormat(fmt)
      if pat then
        table.insert(cachedCraftCreatedPatterns, pat)
      end
    end
  end

  local isCraftLine = false
  for _, pat in ipairs(cachedCraftCreatedPatterns) do
    if string.match(safeText, pat) then
      isCraftLine = true
      break
    end
  end
  if not isCraftLine and string.match(safeText, "^You create:") then
    isCraftLine = true
  end
  if not isCraftLine then
    return false
  end

  local parsed = HT.ParseItemLink(safeText)
  if not parsed or parsed.quality < 3 then
    return false
  end

  HT.AppendEvent("CRAFT_MASTERWORK", {
    itemId = parsed.itemId,
    itemName = parsed.itemName,
    quality = parsed.quality,
  }, {
    itemId = parsed.itemId,
    note = parsed.itemName,
  })
  return true
end

local function IsQuestCompletedSafe(questId)
  if type(C_QuestLog) == "table" and type(C_QuestLog.IsQuestFlaggedCompleted) == "function" then
    local ok, done = HT.SafeCall(C_QuestLog.IsQuestFlaggedCompleted, questId)
    if ok and not HT.IsSecretValue(done) and done == true then
      return true
    end
  elseif type(IsQuestFlaggedCompleted) == "function" then
    local ok, done = HT.SafeCall(IsQuestFlaggedCompleted, questId)
    if ok and not HT.IsSecretValue(done) and done == true then
      return true
    end
  end
  return false
end

--- Checks curated Classic/Forever raid attunement quests and key items.
function HT.ScanAttunements(bagItems)
  local ownedItemIds = {}
  if type(bagItems) == "table" then
    for _, item in ipairs(bagItems) do
      if type(item) == "table" and HT.SafeNumber(item.itemId, nil) then
        ownedItemIds[math.floor(item.itemId)] = true
      end
    end
  end

  local results = {}
  for _, def in ipairs(ATTUNEMENT_DEFS) do
    local completed = false
    local source = nil

    if type(def.questIds) == "table" then
      for _, qid in ipairs(def.questIds) do
        if IsQuestCompletedSafe(qid) then
          completed = true
          source = "quest"
          break
        end
      end
    end

    if not completed and type(def.itemIds) == "table" then
      for _, iid in ipairs(def.itemIds) do
        if ownedItemIds[iid] then
          completed = true
          source = "item"
          break
        end
      end
    end

    table.insert(results, {
      key = def.key,
      label = def.label,
      completed = completed,
      source = source,
    })
  end

  return results
end

--- Compares live reputations against `entry.repStandings` and emits `REPUTATION_RANK_UP` on increases.
function HT.CheckReputationRankUps()
  if type(HT.ScanReputations) ~= "function" then
    return 0
  end

  local reps = HT.ScanReputations()
  if type(reps) ~= "table" or #reps == 0 then
    return 0
  end

  local entry = HT.GetCharacterEntry()
  entry.repStandings = type(entry.repStandings) == "table" and entry.repStandings or {}

  local rankUps = 0
  for _, rep in ipairs(reps) do
    local key = HT.SafeString(rep.factionKey, nil)
    local standingId = HT.SafeNumber(rep.standingId, nil)
    if key and standingId then
      local prev = HT.SafeNumber(entry.repStandings[key], nil)
      if prev == nil then
        entry.repStandings[key] = math.floor(standingId)
      elseif standingId > prev then
        entry.repStandings[key] = math.floor(standingId)
        rankUps = rankUps + 1
        HT.AppendEvent("REPUTATION_RANK_UP", {
          factionKey = key,
          factionId = rep.factionId,
          factionName = rep.name,
          previousStandingId = math.floor(prev),
          standingId = math.floor(standingId),
          standingName = rep.standingName,
        }, {
          note = string.format("%s: %s", rep.name, rep.standingName),
        })
      elseif standingId < prev then
        entry.repStandings[key] = math.floor(standingId)
      end
    end
  end

  return rankUps
end
