local _, HT = ...

local SAMPLE_INTERVAL_SECONDS = 45
local MIN_DELTA_SQ = 2.25 -- 1.5 map units in 0..100 coordinate space (~80 yds)
local MAX_BREADCRUMBS = 2500
local RECENT_PROTECTED_COUNT = 1000

local breadcrumbTicker = nil

local function CompactBreadcrumbs(list)
  if type(list) ~= "table" or #list <= MAX_BREADCRUMBS then
    return list
  end

  local total = #list
  local protectStart = math.max(1, total - RECENT_PROTECTED_COUNT + 1)
  local compacted = {}
  local skipNextIntra = false

  for i = 1, total do
    local curr = list[i]
    if i >= protectStart or i == 1 or i == protectStart - 1 then
      table.insert(compacted, curr)
      skipNextIntra = false
    else
      local prev = list[i - 1]
      local nextPt = list[i + 1]
      local sameZone = type(prev) == "table"
        and type(curr) == "table"
        and type(nextPt) == "table"
        and prev[1] == curr[1]
        and curr[1] == nextPt[1]
      if sameZone and skipNextIntra then
        skipNextIntra = false
      else
        table.insert(compacted, curr)
        if sameZone then
          skipNextIntra = true
        else
          skipNextIntra = false
        end
      end
    end
  end

  -- Hard ring-buffer cap if still over MAX_BREADCRUMBS after intra-zone thinning.
  if #compacted > MAX_BREADCRUMBS then
    local trimmed = {}
    local startIdx = #compacted - MAX_BREADCRUMBS + 1
    for i = startIdx, #compacted do
      table.insert(trimmed, compacted[i])
    end
    return trimmed
  end

  return compacted
end

--- Samples a compact distance-gated overworld movement breadcrumb:
--- `{ mapId, x, y, ts, level }`. Always skips combat and instances for zero taint/overhead.
function HT.SampleBreadcrumb(force)
  local settings = HT.GetSettings()
  if settings.trackBreadcrumbs == false then
    return false
  end

  if type(InCombatLockdown) == "function" then
    local ok, inCombat = HT.SafeCall(InCombatLockdown)
    if ok and not HT.IsSecretValue(inCombat) and inCombat == true then
      return false
    end
  end

  local loc = HT.GetLocationInfo()
  if loc.instanceId ~= nil then
    return false
  end
  if not loc.mapId or not loc.x or not loc.y then
    return false
  end

  local mapId = math.floor(loc.mapId)
  local x = HT.Round2(loc.x)
  local y = HT.Round2(loc.y)

  local entry = HT.GetCharacterEntry()
  entry.breadcrumbs = type(entry.breadcrumbs) == "table" and entry.breadcrumbs or {}
  local list = entry.breadcrumbs
  local last = list[#list]

  if not force and type(last) == "table" and last[1] == mapId then
    local dx = x - HT.SafeNumber(last[2], 0)
    local dy = y - HT.SafeNumber(last[3], 0)
    if (dx * dx + dy * dy) < MIN_DELTA_SQ then
      return false
    end
  end

  local ts = HT.GetTimestamp()
  local level = HT.GetPlayerLevelSafe()
  table.insert(list, { mapId, x, y, ts, level })

  if #list > MAX_BREADCRUMBS then
    entry.breadcrumbs = CompactBreadcrumbs(list)
  end

  return true
end

--- Starts the lightweight periodic breadcrumb ticker (single active handle).
function HT.StartBreadcrumbTicker()
  HT.StopBreadcrumbTicker()
  if type(C_Timer) ~= "table" or type(C_Timer.NewTicker) ~= "function" then
    return
  end

  breadcrumbTicker = C_Timer.NewTicker(SAMPLE_INTERVAL_SECONDS, function()
    if type(HT.SampleBreadcrumb) == "function" then
      HT.SafeCall(HT.SampleBreadcrumb, false)
    end
  end)
end

--- Stops the active breadcrumb ticker cleanly on logout.
function HT.StopBreadcrumbTicker()
  breadcrumbTicker = HT.CancelTimer(breadcrumbTicker)
end
