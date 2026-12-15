# Changelog — Hearth and Trail

All notable changes to the **HearthAndTrail** WoW: Forever addon and companion platform are documented here.

## [0.6.0] - 2026-12-15 (Adoption, Guided Setup & Sync Trust)

### HearthAndTrail Addon (`v0.3.1`)
- **Enriched `/hat status` Signals:** Added last `SavedVariables` write timestamp (`lastSavedAt`), pending screenshot request count, cloud sync/prune status, cold-start/large-buffer warning alerts (`HT.coldStartDetected`), and inline `/hat help` + `/sync` pointers in [Core.lua](addon/HearthAndTrail/Core.lua), [Events.lua](addon/HearthAndTrail/Events.lua), and [Utils.lua](addon/HearthAndTrail/Utils.lua).

### Windows Sync Watcher (`v0.3.0`)
- **Local Status Telemetry & Safe Backup Recovery:** Atomically writes `<backupDir>/watcher-status.json` ([status.ts](apps/sync-watcher/src/status.ts)) across continuous, once, and dry-run modes, and adds `--restore-latest` ([backup.ts](apps/sync-watcher/src/backup.ts)) with an active WoW client guard (`isWowProcessRunning`) to restore the newest valid `.bak` file safely.

### Web Companion (`v0.6.0`)
- **Five-Minute Guided Setup Checklist:** Added [five-minute-setup.tsx](apps/web/src/components/sync/five-minute-setup.tsx) on `/sync` guiding new players from download → `/hat status` → Browser vs. Watcher mode → starter character → first live Chronicle.
- **7-State Sync Diagnostics & Cold-Start `.bak` Recovery UI:** Added [diagnostics.ts](apps/web/src/lib/sync/diagnostics.ts), [sync-diagnostics-panel.tsx](apps/web/src/components/sync/sync-diagnostics-panel.tsx), addon `.toc` + `.hearth-and-trail-backups/` scanning in [fsa-reader.ts](apps/web/src/lib/sync/browser/fsa-reader.ts), `.bak` preview loading + dropzone support, and warning-first sync log badges ensuring empty/partial `SavedVariables` never display green success.

## [0.5.0] - 2026-12-15 (Visual Redesign & Pre-Flight Guardrails)

### Web Companion & Platform Guardrails
- **Illuminated Cartographer's Tome Redesign:** Atmospheric `/` hero, `<CornerBrackets />` & `<SectionDivider />` ornamental framing, consolidated single-bar Azeroth Map HUD with parallax-free 3:2 framing, slimmer Time Machine dock, Paper-Doll pedestal lighting & smart snapshot diffing, and responsive mobile polish.
- **Shared Compatibility Manifest:** Added `@hearth-and-trail/shared/compat` (`PLATFORM_COMPAT`) and surfaced unified web/addon/watcher/WoW Forever `1.60.1` (`16001`)/schema metadata on `/api/health`.
- **PR CI & Postgres RLS Test Harness:** Added GitHub Actions PR CI (`typecheck`, `test`, `lint`, `build`, `luac5.1 -p`), static SQL migration RLS checks, and a rolled-back live Postgres RLS verification script (`pnpm test:rls`).
- **Pre-Flight Reliability Fixes:** Fixed local-vs-UTC combat-log timestamp conversion & New Year rollover in `@hearth-and-trail/shared/combat-log`, added `.tga` screenshot decoding & upload parity in `@hearth-and-trail/sync-watcher`, queued offline empty-file warnings cleanly, and added Open Graph metadata on `/hall-of-the-fallen`.

## [0.4.0] - 2026-12-15 (Web Companion & Pre-Guild-Share Polish)

### Web Companion
- **Character Sheet Panel (`Paper-Doll & Sheet` tab):** Surfaced Battle.net Forever Armory specializations/talents, primary & secondary professions, faction reputations, recent Forever achievements, and estimated/official average item level.
- **Wowhead Classic Links:** Equipped Paper-Doll slots, Story Feed loot pills, and achievement rows link directly to Wowhead Classic.
- **Story Feed Cleanup:** Micro coin deltas under `1g` (`MONEY_DELTA < 10,000c`) are hidden from the Milestone Story Feed by default with a one-click `Show < 1g coin deltas` toggle (preserved in Gold Velocity charts).
- **Friend & Guild Onboarding CTA:** Added a non-intrusive footer card on public spectator Chronicles linking guildmates to the addon and standalone Windows Sync Watcher.

## [0.3.0] - 2026-12-15 (Addon & Paper-Doll Capture Fixes)

### HearthAndTrail Addon (`v0.3.0`)
- **Non-Empty `PLAYER_LOGOUT` Equipment Snapshots:** Cached `HT.lastKnownEquipment` and `HT.lastKnownNonZeroMoney` from live scans so client teardown on exit never overwrites equipped gear with `{}` or `0c`.
- **In-Game Custom Forever Item Metadata:** Captured item `name`, `quality`, and `itemLevel` directly in `Snapshot.lua` alongside `itemId`/`enchantId` so Forever-custom gear displays cleanly without waiting for static API lookups.
- **Patch 12.0 Talent Inspection:** Added `C_SpecializationInfo` / `C_ClassTalents` / `C_Traits` support with Classic fallback.
- **Quest Titles:** Recorded `questTitle` on `QUEST_TURNED_IN` events (via `C_QuestLog.GetTitleForQuestID` / quest log fallback).
- **Login Pre-Scan:** Primed `HT.InspectEquipment()` on `PLAYER_LOGIN`.

### Web Companion
- Defaulted Time Machine scrubber to the newest snapshot containing equipped gear and added nearest-populated-snapshot fallback in `PaperDoll` and `TimeMachineDock`.

## [0.2.0] - 2026-12-15 (CurseForge & Standalone Sync Readiness)

### HearthAndTrail Addon (`v0.2.0`)
- Added `/hat prune-synced [confirm]` to trim older local `SavedVariables` entries while preserving monotonic sequence IDs.
- Fixed uncached item-link quality parsing fallback in `Utils.lua`.

### Standalone Windows Sync Watcher & Web
- Packaged standalone `HearthAndTrail-SyncWatcher.exe` + interactive Windows Setup Wizard (auto-discovery across drives, native folder picker, custom backup folder, autostart).
- Added SSR `cache()` deduplication, `next/dynamic` chart splitting, Story Feed pagination, and route-handler auth test coverage.

## [0.1.0] - 2026-12-14 (Initial WoW: Forever MVP Release)

### HearthAndTrail Addon (`v0.1.0`)
- Zero-UI chronological journey recorder for **WoW: Forever (`1.60.1`)** writing to `HearthAndTrailDB`.
- Hooked `PLAYER_LOGIN`, `TIME_PLAYED_MSG`, `PLAYER_LEVEL_UP`, `ZONE_CHANGED_NEW_AREA`, `PLAYER_DEAD`, `QUEST_TURNED_IN`, `CHAT_MSG_LOOT`, `PLAYER_MONEY`, `PLAYER_EQUIPMENT_CHANGED`, and `PLAYER_LOGOUT`.
- Added instance coordinate fallback (`GetInstanceInfo()`), combat-lockdown `pcall` guards for `PLAYER_DEAD`, Hardcore auto-`Screenshot()` + `DEATH` snapshot, and `/hat` slash commands.
