local _, HT = ...

local MAX_EQUIPMENT_SLOTS = 19

--- Safely inspects all 19 inventory equipment slots for the player.
--- Returns a map `{ [slotId] = { itemId = number, enchantId = number } }`.
function HT.InspectEquipment()
  local equipment = {}

  for slotId = 1, MAX_EQUIPMENT_SLOTS do
    local ok, itemId = HT.SafeCall(GetInventoryItemID, "player", slotId)
    if ok and type(itemId) == "number" and itemId > 0 then
      local enchantId = 0
      if type(GetInventoryItemLink) == "function" then
        local linkOk, itemLink = HT.SafeCall(GetInventoryItemLink, "player", slotId)
        if linkOk and type(itemLink) == "string" then
          local parsedEnchant = string.match(itemLink, "item:%d+:(%d+)")
          if parsedEnchant then
            enchantId = tonumber(parsedEnchant) or 0
          end
        end
      end

      equipment[slotId] = {
        itemId = itemId,
        enchantId = enchantId,
      }
    end
  end

  return equipment
end

--- Captures a Phase 0 skeleton snapshot for `reason`:
--- `LEVEL_UP | GEAR_CHANGE | DEATH | LOGOUT`.
function HT.CaptureSnapshot(reason)
  local validReasons = {
    LEVEL_UP = true,
    GEAR_CHANGE = true,
    DEATH = true,
    LOGOUT = true,
  }

  local normalizedReason = validReasons[reason] and reason or "LOGOUT"
  local levelOk, level = HT.SafeCall(UnitLevel, "player")
  local moneyOk, money = HT.SafeCall(GetMoney)
  local tsOk, ts = HT.SafeCall(time)

  local snapshot = {
    seq = 0,
    ts = tsOk and ts or 0,
    reason = normalizedReason,
    level = levelOk and level or 1,
    money = moneyOk and money or 0,
    equipment = HT.InspectEquipment(),
  }

  -- Phase 1 will append `snapshot` to `characterEntry.snapshots` with interpolated
  -- `/played`, map coordinates (`C_Map`), and talent summary.
  return snapshot
end
