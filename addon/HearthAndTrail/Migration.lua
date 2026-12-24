local _, HT = ...

local function BuildZoneKey(mapId, zone, instanceId)
  local m = HT.SafeNumber(mapId, 0) or 0
  local z = HT.SafeString(zone, "") or ""
  local inst = HT.SafeNumber(instanceId, 0) or 0
  if m == 0 and z == "" and inst == 0 then
    return nil
  end
  return string.format("%d:%s:%d", math.floor(m), z, math.floor(inst))
end

--- Non-destructively migrates `HearthAndTrailDB` from Schema v1 to Schema v2.
--- Preserves all logged events, snapshots, vault caches, and cloud `event_hash` fields.
function HT.MigrateDatabase()
  if type(HearthAndTrailDB) ~= "table" then
    return
  end

  if HT.coldStartDetected then
    HearthAndTrailDB.schemaVersion = HT.SCHEMA_VERSION
    return
  end

  local characters = HearthAndTrailDB.characters
  if type(characters) ~= "table" then
    HearthAndTrailDB.schemaVersion = HT.SCHEMA_VERSION
    return
  end

  local currentVersion = HT.SafeNumber(HearthAndTrailDB.schemaVersion, 1)
  local needsMigration = currentVersion < HT.SCHEMA_VERSION
  if not needsMigration then
    for _, entry in pairs(characters) do
      if type(entry) == "table" then
        if
          type(entry.meta) ~= "table"
          or HT.SafeNumber(entry.meta.schemaVersion, 1) < HT.SCHEMA_VERSION
          or type(entry.visitedZones) ~= "table"
          or type(entry.killedBosses) ~= "table"
        then
          needsMigration = true
          break
        end
      end
    end
  end

  if not needsMigration then
    return
  end

  for _, entry in pairs(characters) do
    if type(entry) == "table" then
      entry.meta = type(entry.meta) == "table" and entry.meta or {}
      local meta = entry.meta

      meta.schemaVersion = HT.SCHEMA_VERSION
      meta.addonVersion = HT.SafeString(meta.addonVersion, HT.ADDON_VERSION) or HT.ADDON_VERSION

      local regionUpper = string.upper(HT.SafeString(meta.region, HT.GetRegionCode()) or "US")
      local ruleset = HT.SafeString(meta.ruleset, "Normal") or "Normal"
      if not HT.SafeString(meta.realm, nil) then
        meta.realm = regionUpper .. "-" .. ruleset
      end

      local firstName = HT.SafeString(meta.firstName, nil)
      local surname = HT.SafeString(meta.surname, nil)
      if not HT.SafeString(meta.name, nil) and firstName then
        meta.name = surname and (firstName .. "-" .. surname) or firstName
      end

      if not HT.SafeString(meta.class, nil) and HT.SafeString(meta.classFile, nil) then
        meta.class = meta.classFile
      end
      if not HT.SafeString(meta.race, nil) and HT.SafeString(meta.raceFile, nil) then
        meta.race = meta.raceFile
      end
      if not HT.SafeString(meta.guild, nil) and HT.SafeString(meta.guildName, nil) then
        meta.guild = meta.guildName
      end

      entry.visitedZones = type(entry.visitedZones) == "table" and entry.visitedZones or {}
      entry.killedBosses = type(entry.killedBosses) == "table" and entry.killedBosses or {}

      local events = entry.events
      if type(events) == "table" then
        for i = 1, #events do
          local ev = events[i]
          if type(ev) == "table" then
            -- Backfill v2 convenience fields WITHOUT altering seq, ts, type, or payload
            -- so existing cloud sync event_hash values stay 100% stable.
            if ev.id == nil and ev.seq ~= nil then
              ev.id = ev.seq
            end
            if type(ev.payload) == "table" then
              if ev.itemId == nil and HT.SafeNumber(ev.payload.itemId, nil) ~= nil then
                ev.itemId = math.floor(HT.SafeNumber(ev.payload.itemId, 0))
              end
              if ev.note == nil and HT.SafeString(ev.payload.note, nil) ~= nil then
                ev.note = HT.SafeString(ev.payload.note, nil)
              end
            end

            local zoneKey = BuildZoneKey(ev.mapId, ev.zone, ev.instanceId)
            if zoneKey then
              local evTs = HT.SafeNumber(ev.ts, 0) or 0
              local prevTs = HT.SafeNumber(entry.visitedZones[zoneKey], nil)
              if prevTs == nil or (evTs > 0 and evTs < prevTs) then
                entry.visitedZones[zoneKey] = evTs > 0 and evTs or 1
              end
            end
          end
        end
      end
    end
  end

  HearthAndTrailDB.schemaVersion = HT.SCHEMA_VERSION
end
