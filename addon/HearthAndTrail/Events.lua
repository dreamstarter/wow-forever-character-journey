local _, HT = ...

local eventFrame = CreateFrame("Frame")
HT.eventFrame = eventFrame

local lastMoney = nil
local pendingMoneyDelta = 0
local moneyTimer = nil
local gearTimer = nil
local bankTimer = nil
local repTimer = nil
local recipeTimer = nil
local skillTimer = nil
local lastZoneKey = nil
local lastZoneEventUptime = 0
local lastVaultRefreshUptime = 0
local lastCloseCallUptime = 0
local CLOSE_CALL_COOLDOWN_SECONDS = 30
local CLOSE_CALL_HP_THRESHOLD_PCT = 15
local turnedInQuests = {}
local recentBossKills = {}
local lastHonorableKills = nil

local function TakeMilestoneScreenshot(now)
  if type(HT.CaptureCleanScreenshot) == "function" then
    local shot = HT.CaptureCleanScreenshot({ ts = now })
    if type(shot) == "table" then
      return shot.requestedAt, shot.hint, shot.cleanHud == true
    end
  elseif type(Screenshot) == "function" then
    HT.SafeCall(Screenshot)
    return now, nil, false
  end
  return nil, nil, false
end

local function ReadHonorableKillsSafe()
  if type(GetPVPLifetimeStats) ~= "function" then
    return nil
  end
  local ok, hk = HT.SafeCall(GetPVPLifetimeStats)
  if ok then
    local n = HT.SafeNumber(hk, nil)
    if n and n >= 0 then
      return math.floor(n)
    end
  end
  return nil
end

--- Requests `/played` safely without hooking or modifying Blizzard `ChatFrame` globals.
function HT.RequestTimePlayed()
  if type(RequestTimePlayed) == "function" then
    HT.SafeCall(RequestTimePlayed)
  end
end

--- Flushes accumulated copper changes into a `MONEY_DELTA` event.
function HT.FlushPendingMoney()
  moneyTimer = HT.CancelTimer(moneyTimer)
  local delta = pendingMoneyDelta
  pendingMoneyDelta = 0

  if delta == 0 then
    return
  end

  local flooredDelta = math.floor(delta)
  local ctx = type(HT.ResolveMoneyContext) == "function"
    and HT.ResolveMoneyContext(flooredDelta)
    or nil

  local payload = {
    deltaCopper = flooredDelta,
  }
  if type(ctx) == "table" then
    payload.category = ctx.category
    payload.subCategory = ctx.subCategory
    payload.sessionId = ctx.sessionId
  end

  HT.AppendEvent("MONEY_DELTA", payload)

  if type(ctx) == "table"
    and (ctx.category == "auction_sale" or ctx.category == "auction_buy")
    and type(HT.RecordAuctionMoneyFlow) == "function"
  then
    HT.SafeCall(HT.RecordAuctionMoneyFlow, flooredDelta)
  end
end

--- Triggers a combat-safe clean screenshot and records an anchor event for correlation.
function HT.TriggerManualScreenshot(note)
  local now = HT.GetTimestamp()
  local shotAt, shotHint, cleanHud = TakeMilestoneScreenshot(now)

  local cleanNote = HT.SafeString(note, nil)
  return HT.AppendEvent("ZONE_CHANGE", {
    manualScreenshot = true,
    cleanHud = cleanHud,
    note = cleanNote,
  }, {
    ts = now,
    note = cleanNote,
    screenshotRequestedAt = shotAt or now,
    screenshotHint = shotHint,
  })
end

local function OnPlayerLogin()
  local entry = HT.GetCharacterEntry()

  lastMoney = HT.GetPlayerMoneySafe(false)
  pendingMoneyDelta = 0

  local loc = HT.GetLocationInfo()
  lastZoneKey = HT.BuildZoneKey(loc.mapId, loc.zone, loc.instanceId)
  lastZoneEventUptime = HT.GetUptime()

  HT.AppendEvent("LOGIN", {
    addonVersion = HT.ADDON_VERSION,
    ruleset = entry.meta.ruleset,
    isHardcore = entry.meta.isHardcore,
  })

  -- Prime cached equipment immediately after login so a quick logout without gear changes
  -- never records an empty gear snapshot if client teardown clears unit inventory first.
  HT.InspectEquipment()

  if #entry.snapshots == 0 then
    HT.CaptureSnapshot("GEAR_CHANGE")
  end

  HT.RequestTimePlayed()
  lastHonorableKills = ReadHonorableKillsSafe()
  if type(RequestRaidInfo) == "function" then
    HT.SafeCall(RequestRaidInfo)
  end

  if type(HT.StartBreadcrumbTicker) == "function" then
    HT.SafeCall(HT.StartBreadcrumbTicker)
  end
  if type(HT.CheckBindLocation) == "function" then
    HT.SafeCall(HT.CheckBindLocation, true)
  end
  if type(HT.ScanWeaponSkillMilestones) == "function" then
    HT.SafeCall(HT.ScanWeaponSkillMilestones)
  end

  if type(C_Timer) == "table" and type(C_Timer.After) == "function" then
    C_Timer.After(3, function()
      if type(HT.CaptureVaultSnapshot) == "function" then
        HT.SafeCall(HT.CaptureVaultSnapshot, "LOGIN")
      end
      if type(HT.SampleBreadcrumb) == "function" then
        HT.SafeCall(HT.SampleBreadcrumb, true)
      end
    end)
  else
    if type(HT.CaptureVaultSnapshot) == "function" then
      HT.SafeCall(HT.CaptureVaultSnapshot, "LOGIN")
    end
    if type(HT.SampleBreadcrumb) == "function" then
      HT.SafeCall(HT.SampleBreadcrumb, true)
    end
  end
end

local function OnTimePlayedMsg(totalTimePlayed, levelTimePlayed)
  local _ = levelTimePlayed

  local total = HT.SafeNumber(totalTimePlayed, nil)
  if not total or total < 0 then
    return
  end

  total = math.floor(total)
  local uptime = HT.GetUptime()
  local entry = HT.GetCharacterEntry()

  HT.runtimePlayedAnchor = {
    totalSeconds = total,
    uptimeAtSample = uptime,
  }
  entry.meta.lastPlayedSync = {
    totalSeconds = total,
    uptimeAtSample = uptime,
  }
  local prevKnown = HT.SafeNumber(entry.meta.lastKnownPlayedSeconds, 0)
  if total > prevKnown then
    entry.meta.lastKnownPlayedSeconds = total
  end
end

local function OnPlayerLevelUp(newLevel)
  local level = HT.GetPlayerLevelSafe(newLevel)

  local now = HT.GetTimestamp()
  local settings = HT.GetSettings()
  local screenshotRequestedAt = nil
  local screenshotHint = nil
  local cleanHud = false

  if settings.autoScreenshotOnLevelUp ~= false then
    screenshotRequestedAt, screenshotHint, cleanHud = TakeMilestoneScreenshot(now)
  end

  HT.AppendEvent("LEVEL_UP", {
    previousLevel = math.max(1, level - 1),
    cleanHud = cleanHud,
  }, {
    ts = now,
    level = level,
    screenshotRequestedAt = screenshotRequestedAt,
    screenshotHint = screenshotHint,
  })

  HT.CaptureSnapshot("LEVEL_UP", { level = level })
  HT.RequestTimePlayed()
end

local function OnZoneChangedNewArea()
  local loc = HT.GetLocationInfo()
  local nowUptime = HT.GetUptime()
  local zoneKey = HT.BuildZoneKey(loc.mapId, loc.zone, loc.instanceId)

  if zoneKey == lastZoneKey and (nowUptime - lastZoneEventUptime) < 15 then
    return
  end
  if not loc.zone and not loc.instanceName and (nowUptime - lastZoneEventUptime) < 2 then
    return
  end

  lastZoneKey = zoneKey
  lastZoneEventUptime = nowUptime

  local entry = HT.GetCharacterEntry()
  local isFirstVisit = false
  if zoneKey then
    entry.visitedZones = type(entry.visitedZones) == "table" and entry.visitedZones or {}
    if entry.visitedZones[zoneKey] == nil then
      entry.visitedZones[zoneKey] = HT.GetTimestamp()
      isFirstVisit = true
    end
  end

  local payload = {}
  if loc.instanceId ~= nil then
    payload.instanceType = loc.instanceType
    payload.difficultyId = loc.difficultyId
  end

  if isFirstVisit then
    payload.firstVisit = true
    HT.AppendEvent("ZONE_FIRST", payload, {
      note = loc.zone or loc.instanceName,
    })
  else
    HT.AppendEvent("ZONE_CHANGE", payload)
  end

  if type(HT.CaptureVaultSnapshot) == "function" and (nowUptime - lastVaultRefreshUptime) >= 60 then
    lastVaultRefreshUptime = nowUptime
    if loc.instanceId == nil and type(RequestRaidInfo) == "function" then
      HT.SafeCall(RequestRaidInfo)
    end
    HT.SafeCall(HT.CaptureVaultSnapshot, "ZONE_CHANGE")
  end

  if loc.instanceId == nil and type(HT.SampleBreadcrumb) == "function" then
    HT.SafeCall(HT.SampleBreadcrumb, true)
  end
  if type(HT.UpdateInstanceRun) == "function" then
    HT.SafeCall(HT.UpdateInstanceRun, loc)
  end
  if type(HT.CheckTaxiTransition) == "function" then
    HT.SafeCall(HT.CheckTaxiTransition)
  end
end

local function OnPlayerDead()
  local entry = HT.GetCharacterEntry()
  local isHardcore = entry.meta.isHardcore == true
  local now = HT.GetTimestamp()

  local killerName = "Unknown"
  local killerId = nil
  if type(UnitExists) == "function" and type(UnitCanAttack) == "function" and type(UnitName) == "function" then
    local existsOk, hasTarget = HT.SafeCall(UnitExists, "target")
    if existsOk and not HT.IsSecretValue(hasTarget) and hasTarget then
      local attackOk, canAttack = HT.SafeCall(UnitCanAttack, "player", "target")
      if attackOk and not HT.IsSecretValue(canAttack) and canAttack then
        local nameOk, targetName = HT.SafeCall(UnitName, "target")
        local safeTargetName = nameOk and HT.SafeString(targetName, nil) or nil
        if safeTargetName then
          killerName = safeTargetName
        end
        if type(UnitGUID) == "function" and type(HT.ExtractNpcIdFromGuid) == "function" then
          local guidOk, targetGuid = HT.SafeCall(UnitGUID, "target")
          if guidOk then
            killerId = HT.ExtractNpcIdFromGuid(targetGuid)
          end
        end
      end
    end
  end

  local settings = HT.GetSettings()
  local screenshotRequestedAt = nil
  local screenshotHint = nil
  local cleanHud = false
  if isHardcore and settings.autoScreenshotOnHardcoreDeath ~= false then
    screenshotRequestedAt, screenshotHint, cleanHud = TakeMilestoneScreenshot(now)
  end

  local payload = {
    killerName = killerName,
    isHardcore = isHardcore,
    cleanHud = cleanHud,
  }

  if type(HT.OnPlayerDeathExtras) == "function" then
    local dOk, nemesisCount = HT.SafeCall(HT.OnPlayerDeathExtras, killerName, killerId, now, HT.GetLocationInfo())
    if dOk and type(nemesisCount) == "number" and nemesisCount > 0 then
      payload.nemesisCount = nemesisCount
    end
  end

  local party = type(HT.ScanPartyRoster) == "function" and HT.ScanPartyRoster() or nil
  local deathEvent = HT.AppendEvent("DEATH", payload, {
    ts = now,
    targetId = killerId,
    note = killerName ~= "Unknown" and ("Slain by " .. killerName) or nil,
    party = party,
    screenshotRequestedAt = screenshotRequestedAt,
    screenshotHint = screenshotHint,
  })

  if isHardcore then
    HT.CaptureSnapshot("DEATH")
    HT.Print(
      string.format(
        "|cffff4444[HARDCORE FALLEN]|r Level %d in %s (slain by %s). Final moments preserved.",
        deathEvent.level,
        deathEvent.zone or "Unknown",
        killerName
      )
    )
  end
  if type(HT.RecordInstanceDeath) == "function" then
    HT.SafeCall(HT.RecordInstanceDeath)
  end
end

local function OnQuestTurnedIn(questID, xpReward, moneyReward)
  local questId = HT.SafeNumber(questID, nil)
  if not questId or questId <= 0 then
    return
  end
  questId = math.floor(questId)

  if turnedInQuests[questId] then
    return
  end

  local xp = math.floor(math.max(0, HT.SafeNumber(xpReward, 0)))
  local money = math.floor(math.max(0, HT.SafeNumber(moneyReward, 0)))
  if xp == 0 and money == 0 then
    return
  end

  local questTitle = nil
  if type(C_QuestLog) == "table" and type(C_QuestLog.GetTitleForQuestID) == "function" then
    local titleOk, rawTitle = HT.SafeCall(C_QuestLog.GetTitleForQuestID, questId)
    questTitle = titleOk and HT.SafeString(rawTitle, nil) or nil
  end
  if not questTitle and type(QuestUtils_GetQuestName) == "function" then
    local titleOk, rawTitle = HT.SafeCall(QuestUtils_GetQuestName, questId)
    questTitle = titleOk and HT.SafeString(rawTitle, nil) or nil
  end

  local isMilestone = false
  local questTagName = nil

  local loc = HT.GetLocationInfo()
  if loc.instanceId ~= nil then
    isMilestone = true
    questTagName = loc.instanceType or "instance"
  end

  if type(C_QuestLog) == "table" and type(C_QuestLog.GetQuestTagInfo) == "function" then
    local tagOk, tagInfo = HT.SafeCall(C_QuestLog.GetQuestTagInfo, questId)
    if tagOk and type(tagInfo) == "table" and not HT.IsSecretValue(tagInfo) then
      local tName = HT.SafeString(tagInfo.tagName, nil)
      if tName then
        local lower = string.lower(tName)
        if string.find(lower, "group", 1, true)
          or string.find(lower, "dungeon", 1, true)
          or string.find(lower, "raid", 1, true)
          or string.find(lower, "elite", 1, true)
          or string.find(lower, "legendary", 1, true)
        then
          isMilestone = true
          questTagName = tName
        end
      end
    end
  end

  local party = nil
  if isMilestone and type(HT.ScanPartyRoster) == "function" then
    party = HT.ScanPartyRoster()
  end

  turnedInQuests[questId] = true
  if money > 0 and type(HT.NoteQuestReward) == "function" then
    HT.SafeCall(HT.NoteQuestReward)
  end
  HT.AppendEvent(isMilestone and "QUEST_MILESTONE" or "QUEST_TURN_IN", {
    questId = questId,
    questTitle = questTitle,
    questTag = questTagName,
    xpReward = xp,
    moneyReward = money,
  }, {
    targetId = questId,
    note = questTitle,
    party = party,
  })
end

local function RecordBossKill(encounterID, encounterName, difficultyID, groupSize, outcomeMeta)
  local encId = HT.SafeNumber(encounterID, nil)
  local safeName = HT.SafeString(encounterName, nil) or (encId and ("Boss #" .. tostring(math.floor(encId))) or "Boss")
  local nowUptime = HT.GetUptime()
  local dedupKey = encId and tostring(math.floor(encId)) or safeName

  local lastKillAt = recentBossKills[dedupKey]
  if lastKillAt and (nowUptime - lastKillAt) < 5 then
    return
  end
  recentBossKills[dedupKey] = nowUptime

  local targetId = encId and math.floor(encId) or nil
  if not targetId and type(UnitGUID) == "function" and type(HT.ExtractNpcIdFromGuid) == "function" then
    local gOk, guid = HT.SafeCall(UnitGUID, "target")
    if gOk then
      targetId = HT.ExtractNpcIdFromGuid(guid)
    end
  end

  local entry = HT.GetCharacterEntry()
  entry.killedBosses = type(entry.killedBosses) == "table" and entry.killedBosses or {}
  local isFirstKill = entry.killedBosses[dedupKey] == nil
  local now = HT.GetTimestamp()
  if isFirstKill then
    entry.killedBosses[dedupKey] = now
  end

  local settings = HT.GetSettings()
  local shotAt, shotHint, cleanHud = nil, nil, false
  if settings.autoScreenshotOnBossKill ~= false and isFirstKill then
    shotAt, shotHint, cleanHud = TakeMilestoneScreenshot(now)
  end

  local durationSeconds = type(outcomeMeta) == "table" and HT.SafeNumber(outcomeMeta.durationSeconds, nil) or nil
  local pullIndex = type(outcomeMeta) == "table" and HT.SafeNumber(outcomeMeta.pullIndex, nil) or nil
  local startedAt = type(outcomeMeta) == "table" and HT.SafeNumber(outcomeMeta.startedAt, nil) or nil

  local party = type(HT.ScanPartyRoster) == "function" and HT.ScanPartyRoster() or nil
  HT.AppendEvent("BOSS_KILL", {
    encounterId = encId and math.floor(encId) or nil,
    encounterName = safeName,
    difficultyId = HT.SafeNumber(difficultyID, nil),
    groupSize = HT.SafeNumber(groupSize, nil),
    firstKill = isFirstKill,
    durationSeconds = durationSeconds,
    pullIndex = pullIndex,
    startedAt = startedAt,
    cleanHud = cleanHud,
  }, {
    ts = now,
    targetId = targetId,
    note = safeName,
    party = party,
    screenshotRequestedAt = shotAt,
    screenshotHint = shotHint,
  })

  if type(HT.RecordInstanceBossSplit) == "function" then
    HT.SafeCall(HT.RecordInstanceBossSplit, safeName, encId, durationSeconds)
  end
end

local function OnEncounterStart(encounterID, encounterName, difficultyID, groupSize)
  if type(HT.HandleEncounterStart) == "function" then
    HT.SafeCall(HT.HandleEncounterStart, encounterID, encounterName, difficultyID, groupSize)
  end
end

local function OnEncounterEnd(encounterID, encounterName, difficultyID, groupSize, success)
  local outcomeMeta = nil
  if type(HT.ConsumeEncounterOutcome) == "function" then
    local ok, res = HT.SafeCall(HT.ConsumeEncounterOutcome, encounterID, encounterName, difficultyID, groupSize, success)
    if ok then
      outcomeMeta = res
    end
  end
  local okSuccess = HT.SafeNumber(success, nil)
  if okSuccess ~= 1 then
    return
  end
  RecordBossKill(encounterID, encounterName, difficultyID, groupSize, outcomeMeta)
end

local function OnBossKill(encounterID, encounterName)
  RecordBossKill(encounterID, encounterName, nil, nil, nil)
end

local function OnTradeSkillShow()
  recipeTimer = HT.CancelTimer(recipeTimer)
  if type(C_Timer) == "table" and type(C_Timer.NewTimer) == "function" then
    recipeTimer = C_Timer.NewTimer(1.5, function()
      recipeTimer = nil
      if type(HT.ScanKnownRecipes) == "function" then
        HT.SafeCall(HT.ScanKnownRecipes)
      end
    end)
  elseif type(HT.ScanKnownRecipes) == "function" then
    HT.SafeCall(HT.ScanKnownRecipes)
  end
end

local function OnUpdateFaction()
  repTimer = HT.CancelTimer(repTimer)
  if type(C_Timer) == "table" and type(C_Timer.NewTimer) == "function" then
    repTimer = C_Timer.NewTimer(5, function()
      repTimer = nil
      if type(HT.CheckReputationRankUps) == "function" then
        HT.SafeCall(HT.CheckReputationRankUps)
      end
    end)
  elseif type(HT.CheckReputationRankUps) == "function" then
    HT.SafeCall(HT.CheckReputationRankUps)
  end
end

local function OnPlayerPvpKillsChanged()
  local currentHk = ReadHonorableKillsSafe()
  if currentHk == nil then
    return
  end

  if lastHonorableKills == nil then
    lastHonorableKills = currentHk
    return
  end

  if currentHk <= lastHonorableKills then
    lastHonorableKills = currentHk
    return
  end

  lastHonorableKills = currentHk

  local targetName = nil
  local targetClass = nil
  if type(UnitExists) == "function" and type(UnitIsPlayer) == "function" and type(UnitCanAttack) == "function" then
    local eOk, exists = HT.SafeCall(UnitExists, "target")
    if eOk and not HT.IsSecretValue(exists) and exists then
      local pOk, isPlayer = HT.SafeCall(UnitIsPlayer, "target")
      local aOk, canAttack = HT.SafeCall(UnitCanAttack, "player", "target")
      if pOk and aOk and not HT.IsSecretValue(isPlayer) and not HT.IsSecretValue(canAttack) and isPlayer and canAttack then
        local nOk, rawName = HT.SafeCall(UnitName, "target")
        targetName = nOk and HT.SafeString(rawName, nil) or nil
        if type(UnitClass) == "function" then
          local cOk, _, rawClass = HT.SafeCall(UnitClass, "target")
          targetClass = cOk and HT.SafeString(rawClass, nil) or nil
        end
      end
    end
  end

  HT.AppendEvent("PVP_KILL", {
    honorableKills = currentHk,
    targetName = targetName,
    targetClass = targetClass,
  }, {
    note = targetName or "Honorable Kill",
  })
end

local function OnChatMsgLoot(text)
  local safeText = HT.SafeString(text, nil)
  if not safeText then
    return
  end
  if type(HT.TryLogCraftMasterwork) == "function" then
    local ok, handled = HT.SafeCall(HT.TryLogCraftMasterwork, safeText)
    if ok and handled == true then
      return
    end
  end
  if not HT.IsOwnLootMessage(safeText) then
    return
  end

  local parsed = HT.ParseItemLink(safeText)
  if not parsed then
    return
  end

  if type(HT.TryLogConsumablePurchase) == "function" then
    HT.SafeCall(HT.TryLogConsumablePurchase, parsed)
  end

  local settings = HT.GetSettings()
  local minQuality = HT.SafeNumber(settings.minLootQuality, 2)
  if parsed.quality < minQuality then
    return
  end

  local isRareDrop = parsed.quality >= 3
  local shotAt, shotHint, cleanHud = nil, nil, false
  local now = HT.GetTimestamp()

  if parsed.quality >= 4 and settings.autoScreenshotOnEpicDrop ~= false then
    shotAt, shotHint, cleanHud = TakeMilestoneScreenshot(now)
  end

  HT.AppendEvent(isRareDrop and "RARE_DROP" or "LOOT", {
    itemId = parsed.itemId,
    quality = parsed.quality,
    itemName = parsed.itemName,
    itemLink = parsed.itemLink,
    cleanHud = cleanHud,
  }, {
    ts = now,
    itemId = parsed.itemId,
    note = parsed.itemName,
    screenshotRequestedAt = shotAt,
    screenshotHint = shotHint,
  })
end

local function OnPlayerMoney()
  local currentMoney = HT.GetPlayerMoneySafe(false)

  if lastMoney == nil then
    lastMoney = currentMoney
    return
  end

  local delta = currentMoney - lastMoney
  lastMoney = currentMoney
  if delta == 0 then
    return
  end

  pendingMoneyDelta = pendingMoneyDelta + delta

  if math.abs(pendingMoneyDelta) >= 10000 or type(C_Timer) ~= "table" or type(C_Timer.NewTimer) ~= "function" then
    HT.FlushPendingMoney()
    return
  end

  moneyTimer = HT.CancelTimer(moneyTimer)
  moneyTimer = C_Timer.NewTimer(10, function()
    HT.FlushPendingMoney()
  end)
end

local function OnPlayerEquipmentChanged(equipmentSlot, hasCurrent)
  local _ = equipmentSlot, hasCurrent
  gearTimer = HT.CancelTimer(gearTimer)

  if type(C_Timer) == "table" and type(C_Timer.NewTimer) == "function" then
    gearTimer = C_Timer.NewTimer(30, function()
      gearTimer = nil
      HT.CaptureSnapshot("GEAR_CHANGE")
    end)
  else
    HT.CaptureSnapshot("GEAR_CHANGE")
  end
end

local function OnBankFrameOpened()
  HT.bankOpen = true
  bankTimer = HT.CancelTimer(bankTimer)
  if type(HT.CaptureVaultSnapshot) == "function" then
    HT.SafeCall(HT.CaptureVaultSnapshot, "BANK_OPEN")
  end
end

local function OnPlayerBankSlotsChanged()
  if HT.bankOpen ~= true then
    return
  end
  bankTimer = HT.CancelTimer(bankTimer)
  if type(C_Timer) == "table" and type(C_Timer.NewTimer) == "function" then
    bankTimer = C_Timer.NewTimer(2, function()
      bankTimer = nil
      if HT.bankOpen == true and type(HT.CaptureVaultSnapshot) == "function" then
        HT.SafeCall(HT.CaptureVaultSnapshot, "BANK_UPDATE")
      end
    end)
  elseif type(HT.CaptureVaultSnapshot) == "function" then
    HT.SafeCall(HT.CaptureVaultSnapshot, "BANK_UPDATE")
  end
end

local function OnBankFrameClosed()
  bankTimer = HT.CancelTimer(bankTimer)
  if type(HT.CaptureVaultSnapshot) == "function" then
    HT.SafeCall(HT.CaptureVaultSnapshot, "BANK_CLOSE")
  end
  HT.bankOpen = false
end

local function OnPlayerRegenEnabled()
  local settings = HT.GetSettings()
  if settings.trackCloseCalls == false then
    return
  end

  local nowUptime = HT.GetUptime()
  if lastCloseCallUptime > 0 and (nowUptime - lastCloseCallUptime) < CLOSE_CALL_COOLDOWN_SECONDS then
    return
  end

  if type(UnitIsDeadOrGhost) == "function" then
    local deadOk, isDead = HT.SafeCall(UnitIsDeadOrGhost, "player")
    if deadOk and not HT.IsSecretValue(isDead) and isDead == true then
      return
    end
  end

  if type(UnitHealth) ~= "function" or type(UnitHealthMax) ~= "function" then
    return
  end

  local hpOk, rawHp = HT.SafeCall(UnitHealth, "player")
  local maxHpOk, rawMaxHp = HT.SafeCall(UnitHealthMax, "player")
  local hp = hpOk and HT.SafeNumber(rawHp, nil) or nil
  local maxHp = maxHpOk and HT.SafeNumber(rawMaxHp, nil) or nil

  if not hp or not maxHp or hp <= 0 or maxHp <= 0 then
    return
  end

  local hpPct = HT.Round2((hp / maxHp) * 100)
  if hpPct <= 0 or hpPct > CLOSE_CALL_HP_THRESHOLD_PCT then
    return
  end

  lastCloseCallUptime = nowUptime

  local targetName = nil
  local targetId = nil
  if type(UnitExists) == "function" and type(UnitCanAttack) == "function" and type(UnitName) == "function" then
    local existsOk, hasTarget = HT.SafeCall(UnitExists, "target")
    if existsOk and not HT.IsSecretValue(hasTarget) and hasTarget then
      local attackOk, canAttack = HT.SafeCall(UnitCanAttack, "player", "target")
      if attackOk and not HT.IsSecretValue(canAttack) and canAttack then
        local nameOk, rawTargetName = HT.SafeCall(UnitName, "target")
        targetName = nameOk and HT.SafeString(rawTargetName, nil) or nil
        if type(UnitGUID) == "function" and type(HT.ExtractNpcIdFromGuid) == "function" then
          local guidOk, targetGuid = HT.SafeCall(UnitGUID, "target")
          if guidOk then
            targetId = HT.ExtractNpcIdFromGuid(targetGuid)
          end
        end
      end
    end
  end

  local entry = HT.GetCharacterEntry()
  local isHardcore = entry.meta.isHardcore == true
  local now = HT.GetTimestamp()
  local shotAt, shotHint, cleanHud = nil, nil, false

  if isHardcore and settings.autoScreenshotOnHardcoreCloseCall ~= false then
    shotAt, shotHint, cleanHud = TakeMilestoneScreenshot(now)
  end

  local noteText = targetName
    and string.format("Survived at %.1f%% HP vs %s", hpPct, targetName)
    or string.format("Survived at %.1f%% HP", hpPct)

  local closeCallEvent = HT.AppendEvent("CLOSE_CALL", {
    hp = math.floor(hp),
    maxHp = math.floor(maxHp),
    hpPct = hpPct,
    targetName = targetName,
    isHardcore = isHardcore,
    cleanHud = cleanHud,
  }, {
    ts = now,
    targetId = targetId,
    note = noteText,
    screenshotRequestedAt = shotAt,
    screenshotHint = shotHint,
  })

  if isHardcore then
    HT.Print(
      string.format(
        "|cffffb347[CLOSE CALL]|r Survived at %.1f%% HP in %s%s!",
        hpPct,
        closeCallEvent.zone or "Unknown",
        targetName and (" vs " .. targetName) or ""
      )
    )
  end
end

local function OnPlayerLogout()
  gearTimer = HT.CancelTimer(gearTimer)
  bankTimer = HT.CancelTimer(bankTimer)
  repTimer = HT.CancelTimer(repTimer)
  recipeTimer = HT.CancelTimer(recipeTimer)
  skillTimer = HT.CancelTimer(skillTimer)
  if type(HT.StopTaxiTicker) == "function" then
    HT.SafeCall(HT.StopTaxiTicker)
  end
  if type(HT.FinalizeInstanceRun) == "function" then
    HT.SafeCall(HT.FinalizeInstanceRun)
  end
  if type(HT.StopBreadcrumbTicker) == "function" then
    HT.SafeCall(HT.StopBreadcrumbTicker)
  end
  HT.FlushPendingMoney()

  local entry = HT.GetCharacterEntry()
  local now = HT.GetTimestamp()
  if type(HearthAndTrailDB) == "table" and now and now > 0 then
    HearthAndTrailDB.lastSavedAt = now
    entry.meta.lastSavedAt = now
  end

  local logoutMoney = HT.GetPlayerMoneySafe(true)

  HT.AppendEvent("LOGOUT", {
    sessionSeconds = math.floor(HT.GetUptime()),
  }, {
    money = logoutMoney,
  })
  HT.CaptureSnapshot("LOGOUT", { money = logoutMoney })
  if type(HT.CaptureVaultSnapshot) == "function" then
    HT.SafeCall(HT.CaptureVaultSnapshot, "LOGOUT")
  end
end

local function OnChatMsgSystem(msg)
  if type(HT.OnEconomySystemMessage) == "function" then
    HT.SafeCall(HT.OnEconomySystemMessage, msg)
  end
  if type(HT.OnChronicleSystemMessage) == "function" then
    HT.SafeCall(HT.OnChronicleSystemMessage, msg)
  end
end

local function OnSkillLinesChanged()
  skillTimer = HT.CancelTimer(skillTimer)
  if type(C_Timer) == "table" and type(C_Timer.NewTimer) == "function" then
    skillTimer = C_Timer.NewTimer(2, function()
      skillTimer = nil
      if type(HT.ScanWeaponSkillMilestones) == "function" then
        HT.SafeCall(HT.ScanWeaponSkillMilestones)
      end
    end)
  elseif type(HT.ScanWeaponSkillMilestones) == "function" then
    HT.SafeCall(HT.ScanWeaponSkillMilestones)
  end
end

local function OnUnitSpellcastSucceeded(unitTarget, castGUID, spellID)
  if type(HT.OnPlayerSpellcastSucceeded) == "function" then
    HT.SafeCall(HT.OnPlayerSpellcastSucceeded, unitTarget, castGUID, spellID)
  end
end

local function OnPlayerGuildUpdate(unit)
  if unit and unit ~= "player" then
    return
  end
  HT.GetCharacterEntry()
end

local eventHandlers = {
  PLAYER_LOGIN = OnPlayerLogin,
  TIME_PLAYED_MSG = OnTimePlayedMsg,
  PLAYER_LEVEL_UP = OnPlayerLevelUp,
  ZONE_CHANGED_NEW_AREA = OnZoneChangedNewArea,
  PLAYER_DEAD = OnPlayerDead,
  QUEST_TURNED_IN = OnQuestTurnedIn,
  ENCOUNTER_START = OnEncounterStart,
  ENCOUNTER_END = OnEncounterEnd,
  BOSS_KILL = OnBossKill,
  TRADE_SKILL_SHOW = OnTradeSkillShow,
  UPDATE_FACTION = OnUpdateFaction,
  PLAYER_PVP_KILLS_CHANGED = OnPlayerPvpKillsChanged,
  CHAT_MSG_LOOT = OnChatMsgLoot,
  CHAT_MSG_SYSTEM = OnChatMsgSystem,
  UNIT_SPELLCAST_SUCCEEDED = OnUnitSpellcastSucceeded,
  MERCHANT_SHOW = function() if type(HT.OnMerchantShow) == "function" then HT.SafeCall(HT.OnMerchantShow) end end,
  MERCHANT_UPDATE = function() if type(HT.RefreshRepairCost) == "function" then HT.SafeCall(HT.RefreshRepairCost) end end,
  UPDATE_INVENTORY_DURABILITY = function() if type(HT.RefreshRepairCost) == "function" then HT.SafeCall(HT.RefreshRepairCost) end end,
  MERCHANT_CLOSED = function() if type(HT.OnMerchantClosed) == "function" then HT.SafeCall(HT.OnMerchantClosed) end end,
  AUCTION_HOUSE_SHOW = function() if type(HT.OnAuctionShow) == "function" then HT.SafeCall(HT.OnAuctionShow) end end,
  AUCTION_HOUSE_CLOSED = function() if type(HT.OnAuctionClosed) == "function" then HT.SafeCall(HT.OnAuctionClosed) end end,
  MAIL_SHOW = function() if type(HT.OnMailShow) == "function" then HT.SafeCall(HT.OnMailShow) end end,
  MAIL_CLOSED = function() if type(HT.OnMailClosed) == "function" then HT.SafeCall(HT.OnMailClosed) end end,
  TRADE_SHOW = function() if type(HT.OnTradeShow) == "function" then HT.SafeCall(HT.OnTradeShow) end end,
  TRADE_CLOSED = function() if type(HT.OnTradeClosed) == "function" then HT.SafeCall(HT.OnTradeClosed) end end,
  TRAINER_SHOW = function() if type(HT.OnTrainerShow) == "function" then HT.SafeCall(HT.OnTrainerShow) end end,
  TRAINER_CLOSED = function() if type(HT.OnTrainerClosed) == "function" then HT.SafeCall(HT.OnTrainerClosed) end end,
  PLAYER_MONEY = OnPlayerMoney,
  PLAYER_EQUIPMENT_CHANGED = OnPlayerEquipmentChanged,
  PLAYER_GUILD_UPDATE = OnPlayerGuildUpdate,
  BANKFRAME_OPENED = OnBankFrameOpened,
  PLAYERBANKSLOTS_CHANGED = OnPlayerBankSlotsChanged,
  BANKFRAME_CLOSED = OnBankFrameClosed,
  PLAYER_REGEN_ENABLED = OnPlayerRegenEnabled,
  PLAYER_BIND_POINT_UPDATE = function() if type(HT.CheckBindLocation) == "function" then HT.SafeCall(HT.CheckBindLocation, false) end end,
  PLAYER_CONTROL_LOST = function() if type(HT.CheckTaxiTransition) == "function" then HT.SafeCall(HT.CheckTaxiTransition) end end,
  PLAYER_CONTROL_GAINED = function() if type(HT.CheckTaxiTransition) == "function" then HT.SafeCall(HT.CheckTaxiTransition) end end,
  TAXIMAP_CLOSED = function() if type(HT.CheckTaxiTransition) == "function" then HT.SafeCall(HT.CheckTaxiTransition) end end,
  LEARNED_SPELL_IN_TAB = function(spellID) if type(HT.OnLearnedSpellInTab) == "function" then HT.SafeCall(HT.OnLearnedSpellInTab, spellID) end end,
  SKILL_LINES_CHANGED = OnSkillLinesChanged,
  PLAYER_ALIVE = function() if type(HT.OnPlayerReviveCheck) == "function" then HT.SafeCall(HT.OnPlayerReviveCheck) end end,
  PLAYER_UNGHOST = function() if type(HT.OnPlayerReviveCheck) == "function" then HT.SafeCall(HT.OnPlayerReviveCheck) end end,
  DUEL_REQUESTED = function(opponentName) if type(HT.OnDuelRequested) == "function" then HT.SafeCall(HT.OnDuelRequested, opponentName) end end,
  NEW_MOUNT_ADDED = function(mountId) if type(HT.OnNewMountAdded) == "function" then HT.SafeCall(HT.OnNewMountAdded, mountId) end end,
  NEW_PET_ADDED = function(petGuid) if type(HT.OnNewPetAdded) == "function" then HT.SafeCall(HT.OnNewPetAdded, petGuid) end end,
  PLAYER_TITLES_UPDATE = function() if type(HT.OnPlayerTitlesUpdate) == "function" then HT.SafeCall(HT.OnPlayerTitlesUpdate) end end,
  PLAYER_LOGOUT = OnPlayerLogout,
}

for eventName in pairs(eventHandlers) do
  HT.SafeCall(eventFrame.RegisterEvent, eventFrame, eventName)
end

eventFrame:SetScript("OnEvent", function(_, eventName, ...)
  local handler = eventHandlers[eventName]
  if handler then
    HT.SafeCall(handler, ...)
  end
end)
