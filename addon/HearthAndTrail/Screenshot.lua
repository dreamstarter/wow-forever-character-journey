local _, HT = ...

local shotFrame = CreateFrame("Frame", "HearthAndTrailScreenshotFrame")
HT.screenshotFrame = shotFrame

local inFlight = false
local uiHiddenByAddon = false
local savedUiAlpha = 1
local pendingUIRestore = false
local waitingForRegen = false
local activeWatchdog = nil
local screenshotDelayTimer = nil
local combatFallbackTimer = nil

local function CancelShotTimer(timer)
  if timer and type(timer.Cancel) == "function" then
    HT.SafeCall(timer.Cancel, timer)
  end
  return nil
end

local function IsInCombatSafe()
  if type(InCombatLockdown) == "function" then
    local ok, flag = HT.SafeCall(InCombatLockdown)
    if ok and not HT.IsSecretValue(flag) and flag == true then
      return true
    end
  end
  if type(UnitAffectingCombat) == "function" then
    local ok, flag = HT.SafeCall(UnitAffectingCombat, "player")
    if ok and not HT.IsSecretValue(flag) and flag == true then
      return true
    end
  end
  return false
end

local function BuildScreenshotHint(epoch)
  local ext = "jpg"
  if type(GetCVar) == "function" then
    local ok, rawFmt = HT.SafeCall(GetCVar, "screenshotFormat")
    local safeFmt = ok and HT.SafeString(rawFmt, nil) or nil
    if safeFmt then
      ext = string.lower(safeFmt)
    end
  end

  local stamp = tostring(epoch)
  if type(date) == "function" then
    local ok, formatted = HT.SafeCall(date, "%m%d%y_%H%M%S", epoch)
    local safeStamp = ok and HT.SafeString(formatted, nil) or nil
    if safeStamp then
      stamp = safeStamp
    end
  end

  return string.format("WoWScrnShot_%s.%s", stamp, ext)
end

local function RestoreUI()
  activeWatchdog = CancelShotTimer(activeWatchdog)
  screenshotDelayTimer = CancelShotTimer(screenshotDelayTimer)

  if not uiHiddenByAddon then
    inFlight = false
    pendingUIRestore = false
    return
  end

  if type(UIParent) == "table" and type(UIParent.SetAlpha) == "function" then
    local targetAlpha = (type(savedUiAlpha) == "number" and savedUiAlpha > 0 and savedUiAlpha <= 1) and savedUiAlpha or 1
    local ok = HT.SafeCall(UIParent.SetAlpha, UIParent, targetAlpha)
    if not ok then
      pendingUIRestore = true
      return
    end
  end

  uiHiddenByAddon = false
  pendingUIRestore = false
  inFlight = false
end

local function TakeImmediateScreenshot()
  if type(Screenshot) == "function" then
    HT.SafeCall(Screenshot)
  end
end

local function ExecuteCleanHideCapture()
  if type(UIParent) ~= "table" or type(UIParent.SetAlpha) ~= "function" then
    TakeImmediateScreenshot()
    inFlight = false
    return false
  end

  local currentAlpha = 1
  if type(UIParent.GetAlpha) == "function" then
    local alphaOk, rawAlpha = HT.SafeCall(UIParent.GetAlpha, UIParent)
    local safeAlpha = alphaOk and HT.SafeNumber(rawAlpha, nil) or nil
    if safeAlpha and safeAlpha > 0 and safeAlpha <= 1 then
      currentAlpha = safeAlpha
    elseif safeAlpha and safeAlpha <= 0 then
      TakeImmediateScreenshot()
      inFlight = false
      return false
    end
  end

  if IsInCombatSafe() then
    TakeImmediateScreenshot()
    inFlight = false
    return false
  end

  savedUiAlpha = currentAlpha
  local hideOk = HT.SafeCall(UIParent.SetAlpha, UIParent, 0)
  if not hideOk then
    TakeImmediateScreenshot()
    inFlight = false
    return false
  end

  uiHiddenByAddon = true
  pendingUIRestore = false

  if type(C_Timer) == "table" and type(C_Timer.After) == "function" then
    -- Wait 1 render flush so the HUD is transparent before capturing the framebuffer.
    if type(C_Timer.NewTimer) == "function" then
      screenshotDelayTimer = CancelShotTimer(screenshotDelayTimer)
      screenshotDelayTimer = C_Timer.NewTimer(0.05, function()
        screenshotDelayTimer = nil
        if uiHiddenByAddon then
          TakeImmediateScreenshot()
        end
      end)
    else
      C_Timer.After(0.05, function()
        if uiHiddenByAddon then
          TakeImmediateScreenshot()
        end
      end)
    end

    -- Watchdog guarantees UI restoration even if SCREENSHOT_SUCCEEDED/FAILED never fires.
    if type(C_Timer.NewTimer) == "function" then
      activeWatchdog = CancelShotTimer(activeWatchdog)
      activeWatchdog = C_Timer.NewTimer(0.25, function()
        RestoreUI()
      end)
    else
      C_Timer.After(0.25, function()
        RestoreUI()
      end)
    end
  else
    TakeImmediateScreenshot()
    RestoreUI()
  end

  return true
end

--- Captures a Blizzard screenshot with combat-safe HUD hiding.
--- Returns `{ requestedAt, hint, cleanHud }` for attaching to the logged event.
function HT.CaptureCleanScreenshot(options)
  local opt = type(options) == "table" and options or {}
  local now = HT.SafeNumber(opt.ts, HT.GetTimestamp())
  local hint = BuildScreenshotHint(now)
  local settings = type(HT.GetSettings) == "function" and HT.GetSettings() or {}
  local wantClean = opt.cleanHud
  if wantClean == nil then
    wantClean = settings.cleanHudScreenshot ~= false
  end

  if type(Screenshot) ~= "function" then
    return { requestedAt = nil, hint = nil, cleanHud = false }
  end

  -- Re-entrancy guard: never overlap hide/show cycles and trap UIParent hidden.
  if inFlight then
    TakeImmediateScreenshot()
    return { requestedAt = now, hint = hint, cleanHud = false }
  end

  if not wantClean then
    TakeImmediateScreenshot()
    return { requestedAt = now, hint = hint, cleanHud = false }
  end

  inFlight = true

  if not IsInCombatSafe() then
    local usedClean = ExecuteCleanHideCapture()
    return { requestedAt = now, hint = hint, cleanHud = usedClean }
  end

  -- In combat at trigger time (common for BOSS_KILL / LEVEL_UP):
  -- Wait briefly (up to 1.5s) for combat drop so we get a clean HUD-less frame without taint.
  if type(C_Timer) == "table" and type(C_Timer.NewTimer) == "function" then
    waitingForRegen = true
    combatFallbackTimer = CancelShotTimer(combatFallbackTimer)
    combatFallbackTimer = C_Timer.NewTimer(1.5, function()
      combatFallbackTimer = nil
      if waitingForRegen then
        waitingForRegen = false
        TakeImmediateScreenshot()
        inFlight = false
      end
    end)
    return { requestedAt = now, hint = hint, cleanHud = false }
  end

  -- Fallback without C_Timer: standard screenshot without touching UIParent.
  TakeImmediateScreenshot()
  inFlight = false
  return { requestedAt = now, hint = hint, cleanHud = false }
end

shotFrame:RegisterEvent("SCREENSHOT_SUCCEEDED")
shotFrame:RegisterEvent("SCREENSHOT_FAILED")
shotFrame:RegisterEvent("PLAYER_REGEN_DISABLED")
shotFrame:RegisterEvent("PLAYER_REGEN_ENABLED")
shotFrame:RegisterEvent("PLAYER_LOGOUT")

shotFrame:SetScript("OnEvent", function(_, eventName)
  if eventName == "SCREENSHOT_SUCCEEDED" or eventName == "SCREENSHOT_FAILED" then
    if uiHiddenByAddon then
      RestoreUI()
    end
  elseif eventName == "PLAYER_REGEN_DISABLED" then
    if uiHiddenByAddon then
      RestoreUI()
    end
  elseif eventName == "PLAYER_REGEN_ENABLED" then
    if pendingUIRestore or uiHiddenByAddon then
      RestoreUI()
    elseif waitingForRegen then
      waitingForRegen = false
      combatFallbackTimer = CancelShotTimer(combatFallbackTimer)
      ExecuteCleanHideCapture()
    end
  elseif eventName == "PLAYER_LOGOUT" then
    combatFallbackTimer = CancelShotTimer(combatFallbackTimer)
    activeWatchdog = CancelShotTimer(activeWatchdog)
    screenshotDelayTimer = CancelShotTimer(screenshotDelayTimer)
    waitingForRegen = false
    if uiHiddenByAddon then
      RestoreUI()
    end
  end
end)
