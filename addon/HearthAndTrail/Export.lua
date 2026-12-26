local _, HT = ...

local MAX_EXPORT_EVENTS = 3000
local MAX_EXPORT_SNAPSHOTS = 60
local MAX_EXPORT_BREADCRUMBS = 400
local SMALL_MONEY_DELTA_THRESHOLD = 10000

local HIGH_PRIORITY_EVENT_TYPES = {
  LEVEL_UP = true,
  BOSS_KILL = true,
  BOSS_WIPE = true,
  INSTANCE_SPLIT = true,
  CRAFT_MASTERWORK = true,
  REPUTATION_RANK_UP = true,
  HEARTH_BIND_CHANGE = true,
  MILESTONE_SKILL = true,
  DUEL_RESULT = true,
  COLLECTION_EARNED = true,
  RARE_DROP = true,
  DEATH = true,
  CLOSE_CALL = true,
  ZONE_FIRST = true,
  PVP_KILL = true,
  QUEST_MILESTONE = true,
}

local PRIVATE_EVENT_TYPES = {
  AH_TRANSACTION = true,
  CONSUMABLE_SPEND = true,
}

local function CopyCommonTelemetryFields(src, out)
  local played = HT.SafeNumber(src.played, nil)
  if played ~= nil then out.played = math.floor(played) end

  local money = HT.SafeNumber(src.money, nil)
  if money ~= nil then out.money = math.floor(money) end

  local mapId = HT.SafeNumber(src.mapId, nil)
  if mapId ~= nil then out.mapID = math.floor(mapId) end

  local x = HT.SafeNumber(src.x, nil)
  if x ~= nil then out.x = x end

  local y = HT.SafeNumber(src.y, nil)
  if y ~= nil then out.y = y end

  local zone = HT.SafeString(src.zone, nil)
  if zone then out.zone = zone end

  local instId = HT.SafeNumber(src.instanceId, nil)
  if instId ~= nil then out.instID = math.floor(instId) end

  local instName = HT.SafeString(src.instanceName, nil)
  if instName then out.instName = instName end
end

local function CompactEvent(ev)
  local payload = type(ev.payload) == "table" and ev.payload or {}
  local out = {
    id = HT.SafeNumber(ev.id, HT.SafeNumber(ev.seq, 0)),
    ts = HT.SafeNumber(ev.ts, 0),
    type = HT.SafeString(ev.type, "ZONE_CHANGE"),
    lvl = HT.SafeNumber(ev.level, 1),
  }

  CopyCommonTelemetryFields(ev, out)

  local subzone = HT.SafeString(ev.subzone, nil)
  if subzone then out.subzone = subzone end

  local targetId = HT.SafeNumber(ev.targetId, nil)
  if targetId ~= nil then out.targetID = math.floor(targetId) end

  local itemId = HT.SafeNumber(ev.itemId, HT.SafeNumber(payload.itemId, nil))
  if itemId ~= nil then out.itemID = math.floor(itemId) end

  local note = HT.SafeString(ev.note, HT.SafeString(payload.note, nil))
  if note then out.note = note end

  if type(ev.party) == "table" and #ev.party > 0 then
    out.party = ev.party
  end

  local shotAt = HT.SafeNumber(ev.screenshotRequestedAt, nil)
  if shotAt ~= nil then out.shotAt = math.floor(shotAt) end

  local shotHint = HT.SafeString(ev.screenshotHint, nil)
  if shotHint then out.shotHint = shotHint end

  local cleanPayload = {}
  local hasPayload = false
  for k, v in pairs(payload) do
    if k ~= "itemLink" and v ~= nil then
      cleanPayload[k] = v
      hasPayload = true
    end
  end
  if hasPayload then
    out.payload = cleanPayload
  end

  return out
end

local function CompactSnapshot(snap)
  local out = {
    id = HT.SafeNumber(snap.seq, 0),
    ts = HT.SafeNumber(snap.ts, 0),
    reason = HT.SafeString(snap.reason, "LEVEL_UP"),
    lvl = HT.SafeNumber(snap.level, 1),
  }

  CopyCommonTelemetryFields(snap, out)

  if type(snap.equipment) == "table" and next(snap.equipment) ~= nil then
    local eq = {}
    for slotKey, slotVal in pairs(snap.equipment) do
      if type(slotVal) == "table" and HT.SafeNumber(slotVal.itemId, nil) then
        eq[tostring(slotKey)] = {
          itemId = math.floor(slotVal.itemId),
          name = HT.SafeString(slotVal.name, nil),
          quality = slotVal.quality,
          itemLevel = HT.SafeNumber(slotVal.itemLevel, nil),
        }
      end
    end
    if next(eq) ~= nil then
      out.equipment = eq
    end
  end

  return out
end

--- Builds a compact Schema v2 export payload for the active character (excludes private Vault).
function HT.BuildExportPayload()
  local entry = HT.GetCharacterEntry()
  local meta = entry.meta or {}
  local currentMoney = HT.GetPlayerMoneySafe(true)

  local rawEvents = type(entry.events) == "table" and entry.events or {}
  local filtered = {}

  for i = 1, #rawEvents do
    local ev = rawEvents[i]
    if type(ev) == "table" then
      local skip = false
      if PRIVATE_EVENT_TYPES[ev.type] then
        skip = true
      elseif ev.type == "MONEY_DELTA" and type(ev.payload) == "table" then
        local delta = math.abs(HT.SafeNumber(ev.payload.deltaCopper, 0))
        if delta < SMALL_MONEY_DELTA_THRESHOLD then
          skip = true
        end
      end
      if not skip then
        table.insert(filtered, ev)
      end
    end
  end

  local selectedEvents = filtered
  local truncated = false
  if #filtered > MAX_EXPORT_EVENTS then
    truncated = true
    local priority = {}
    local breadcrumbs = {}
    for i = 1, #filtered do
      local ev = filtered[i]
      if HIGH_PRIORITY_EVENT_TYPES[ev.type] then
        table.insert(priority, ev)
      else
        table.insert(breadcrumbs, ev)
      end
    end

    local budget = math.max(0, MAX_EXPORT_EVENTS - #priority)
    selectedEvents = {}
    for i = 1, #priority do
      table.insert(selectedEvents, priority[i])
    end

    if budget > 0 and #breadcrumbs > 0 then
      local step = #breadcrumbs / budget
      local idx = 1
      while idx <= #breadcrumbs and #selectedEvents < MAX_EXPORT_EVENTS do
        table.insert(selectedEvents, breadcrumbs[math.floor(idx)])
        idx = idx + math.max(1, step)
      end
    end

    table.sort(selectedEvents, function(a, b)
      local tsA = HT.SafeNumber(a.ts, 0)
      local tsB = HT.SafeNumber(b.ts, 0)
      if tsA ~= tsB then
        return tsA < tsB
      end
      return HT.SafeNumber(a.seq, 0) < HT.SafeNumber(b.seq, 0)
    end)
  end

  local compactEvents = {}
  for i = 1, #selectedEvents do
    compactEvents[i] = CompactEvent(selectedEvents[i])
  end

  local rawSnaps = type(entry.snapshots) == "table" and entry.snapshots or {}
  local selectedSnaps = {}
  for i = 1, #rawSnaps do
    local s = rawSnaps[i]
    if type(s) == "table" and (s.reason == "LEVEL_UP" or s.reason == "DEATH" or i == #rawSnaps) then
      table.insert(selectedSnaps, s)
    end
  end
  if #selectedSnaps == 0 and #rawSnaps > 0 then
    table.insert(selectedSnaps, rawSnaps[#rawSnaps])
  end
  if #selectedSnaps > MAX_EXPORT_SNAPSHOTS then
    local sampled = {}
    local step = (#selectedSnaps - 1) / (MAX_EXPORT_SNAPSHOTS - 1)
    for i = 0, MAX_EXPORT_SNAPSHOTS - 1 do
      table.insert(sampled, selectedSnaps[math.floor(i * step + 0.5) + 1])
    end
    selectedSnaps = sampled
  end

  local compactSnapshots = {}
  for i = 1, #selectedSnaps do
    compactSnapshots[i] = CompactSnapshot(selectedSnaps[i])
  end

  local rawBreadcrumbs = type(entry.breadcrumbs) == "table" and entry.breadcrumbs or {}
  local compactBreadcrumbs = {}
  if #rawBreadcrumbs > 0 then
    local totalBc = #rawBreadcrumbs
    if totalBc <= MAX_EXPORT_BREADCRUMBS then
      for i = 1, totalBc do
        local pt = rawBreadcrumbs[i]
        if type(pt) == "table" and HT.SafeNumber(pt[1], nil) and HT.SafeNumber(pt[2], nil) and HT.SafeNumber(pt[3], nil) and HT.SafeNumber(pt[4], nil) then
          table.insert(compactBreadcrumbs, {
            math.floor(pt[1]),
            HT.Round2(pt[2]),
            HT.Round2(pt[3]),
            math.floor(pt[4]),
            math.floor(math.max(1, HT.SafeNumber(pt[5], 1))),
          })
        end
      end
    else
      local step = (totalBc - 1) / (MAX_EXPORT_BREADCRUMBS - 1)
      for i = 0, MAX_EXPORT_BREADCRUMBS - 1 do
        local pt = rawBreadcrumbs[math.floor(i * step + 0.5) + 1]
        if type(pt) == "table" and HT.SafeNumber(pt[1], nil) and HT.SafeNumber(pt[2], nil) and HT.SafeNumber(pt[3], nil) and HT.SafeNumber(pt[4], nil) then
          table.insert(compactBreadcrumbs, {
            math.floor(pt[1]),
            HT.Round2(pt[2]),
            HT.Round2(pt[3]),
            math.floor(pt[4]),
            math.floor(math.max(1, HT.SafeNumber(pt[5], 1))),
          })
        end
      end
    end
  end

  local currentLevel = HT.GetPlayerLevelSafe()

  local exportPayload = {
    v = 1,
    meta = {
      schemaVersion = HT.SCHEMA_VERSION,
      addonVersion = HT.ADDON_VERSION,
      region = HT.SafeString(meta.region, "us"),
      ruleset = HT.SafeString(meta.ruleset, "Normal"),
      isHardcore = meta.isHardcore == true,
      realm = HT.SafeString(meta.realm, HT.GetRealmLabel(string.upper(meta.region or "US"), meta.ruleset)),
      name = HT.SafeString(meta.name, (meta.firstName or "Unknown") .. "-" .. (meta.surname or "Forever")),
      firstName = HT.SafeString(meta.firstName, "Unknown"),
      surname = HT.SafeString(meta.surname, "Forever"),
      slug = HT.SafeString(meta.slug, "unknown-forever"),
      class = HT.SafeString(meta.classFile, "UNKNOWN"),
      race = HT.SafeString(meta.raceFile, "UNKNOWN"),
      faction = HT.SafeString(meta.faction, "Neutral"),
      guild = HT.SafeString(meta.guildName, nil),
      level = currentLevel,
      played = HT.GetInterpolatedPlayedSeconds(entry),
      money = currentMoney,
    },
    events = compactEvents,
    snapshots = compactSnapshots,
  }

  if #compactBreadcrumbs > 0 then
    exportPayload.breadcrumbs = compactBreadcrumbs
  end

  return exportPayload, {
    eventCount = #compactEvents,
    snapshotCount = #compactSnapshots,
    truncated = truncated,
  }
end

--- Serializes active character to JSON -> LibDeflate Zlib -> RFC 4648 Base64 (`"HT1:..."`).
function HT.ExportCharacterString()
  local payload, stats = HT.BuildExportPayload()
  local json = HT.EncodeJson(payload)

  local libDeflate = nil
  if type(LibStub) == "table" and type(LibStub.GetLibrary) == "function" then
    libDeflate = LibStub:GetLibrary("LibDeflate", true)
  elseif type(LibStub) == "function" then
    libDeflate = LibStub("LibDeflate", true)
  end
  if not libDeflate or type(libDeflate.CompressZlib) ~= "function" then
    return nil, nil, "LibDeflate library is not loaded."
  end

  local compressed = libDeflate:CompressZlib(json, { level = 6 })
  if type(compressed) ~= "string" or #compressed == 0 then
    return nil, nil, "Compression failed."
  end

  local encoded = "HT1:" .. HT.Base64Encode(compressed)
  stats.rawBytes = #json
  stats.compressedBytes = #compressed
  stats.encodedBytes = #encoded
  stats.characterName = payload.meta.name
  stats.level = payload.meta.level

  return encoded, stats, nil
end
