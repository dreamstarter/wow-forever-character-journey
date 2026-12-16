# Competitive Development Roadmap — Hearth and Trail (`v0.6.0`–`v1.1.0`)

This document translates [COMPETITIVE_PLAN.md](./COMPETITIVE_PLAN.md) into a sequenced engineering roadmap (`v0.6.0` → `v1.1.0`) following the completed `v0.1.0`–`v0.5.0` foundation in [ROADMAP.md](./ROADMAP.md), reconciled against an exhaustive overlap audit of the current codebase.

> **Strategy Summary:** Position **Hearth and Trail** as the highest-trust, multi-alt historical account companion for **World of Warcraft: Forever** (`1.60.1`)—strengthening onboarding and anti-wipe confidence first, expanding into owner-only Account Vault telemetry, deeper route/progression storytelling, opt-in guild & milestone sharing, Chronicle-linked local combat logs, and hardened compatibility operations.

---

## 1. Executive Overlap Scorecard

Across the six competitive priorities in [COMPETITIVE_PLAN.md](./COMPETITIVE_PLAN.md), **~35–40% of the underlying mechanics already exist** from Phases 0–4 and `v0.3.0`–`v0.5.0`. Almost all net-new work builds directly on top of existing tables, endpoints, and addon capture without duplicating foundations.

| Release | Competitive Priority | Est. Overlap | What Already Exists | Core Net-New Delta |
| :--- | :--- | :---: | :--- | :--- |
| **`v0.6.0`** | **1. Adoption & Sync Trust** | **~45%** | CLI wizard (`setup.ts`), rolling `.bak` backups (`backup.ts`), empty-SV guard (`ingest-service.ts`), basic `/hat status`. | Web 5-minute guided setup flow, 5 of 7 Sync Center diagnostic states, `.bak` restore UX + CLI `--restore-latest`, prominent warning banners on partial/empty SV, enriched `/hat status` signals. |
| **`v0.7.0`** | **2. Account-Data Hub** | **~15%** | Armory professions & reputations rendered per character (`character-sheet.ts`). | Addon bag/bank/currency/lockout/profession/rep/mount-pet capture, dedicated owner-only DB tables + strict RLS, and the owner-only `/vault` UI (alt summary, shared item search, duplicates, bag/bank gaps, timelines). |
| **`v0.8.0`** | **3. Quest, Route & Progression Depth** | **~35%** | Level-bracket `StoryFeed`, `QUEST_TURN_IN` payload fields, wall-clock zone breakdown, `/compare` with `?ids=`. | Semantic route & dungeon chapters, `/played`-based zone dwell time, gold/hr metrics, privacy-safe cohort benchmarks & HC survival percentiles, persisted `/compare` presets + data-quality notes. |
| **`v0.9.0`** | **4. Guild & Community Loop** | **~30%** | Public character URLs (`/c/[region]/[slug]`, `/c/s/[share_id]`), `/hall-of-the-fallen`, character/hall `next/og` cards. | Opt-in public user rosters, Guild Chronicles (realmless region+faction), decoupled discovery privacy flags, milestone-specific OG cards + cache-busting, anti-tamper moderated leaderboards. |
| **`v1.0.0`** | **5. Combat-Log Integration** | **~40%** | Browser Web Worker `WoWCombatLog.txt` analyzer (`/combat-logs`), strict no-CLEU addon safety. | Linking encounters to Chronicle characters/zones/deaths/gear/screenshots, dungeon vs. raid grouping, non-encounter wipe heuristic, normalized DPS/HPS reliability guards, UTC-vs-local timestamp fix. |
| **`v1.1.0`** | **6. Distribution & Compatibility Ops** | **~45%** | CurseForge listing & `1877080` workflow, Windows watcher release workflow, 26 Vitest files. | Single-source compatibility matrix + `/api/health` metadata, PR CI for `apps/web` & `luac -p`, real Postgres RLS test harness, BNet static namespace fallback, E2E release smoke tests. |

---

## 2. Milestone 0.5: Pre-Flight Guardrails — ✅ Complete

Four high-leverage operational and correctness guardrails from Priorities 5 and 6 completed ahead of `v0.6.0`/`v0.7.0`:

1. **PR CI Workflow ([.github/workflows/ci.yml](../.github/workflows/ci.yml)):** ✅ Complete — Runs `pnpm -r typecheck`, `pnpm -r test`, `pnpm --filter @hearth-and-trail/web lint`, `pnpm --filter @hearth-and-trail/web build`, and `luac5.1 -p` Lua syntax + TOC + zero-binary checks on every push/PR to `main`.
2. **Real Postgres RLS Isolation Test Harness ([rls-migrations.test.ts](../apps/web/src/db/rls-migrations.test.ts) & [verify-rls.ts](../apps/web/src/scripts/verify-rls.ts)):** ✅ Complete — Static SQL migration checks run in Vitest, and `pnpm test:rls` executes live rolled-back Postgres assertions across `anon` and cross-tenant `authenticated` roles before `v0.7.0` Account Vault introduces strictly owner-only tables.
3. **Compatibility Manifest & Version Alignment ([compat.ts](../packages/shared/src/compat.ts)):** ✅ Complete — Unified `PLATFORM_COMPAT` (`@hearth-and-trail/shared/compat`), aligned workspace package versions (`0.5.0` web/shared, `0.2.0` watcher, `0.3.0` addon, `16001` interface), updated [apps/web/src/app/api/health/route.ts](../apps/web/src/app/api/health/route.ts) & [env.ts](../apps/web/src/lib/env.ts), and documented in [CHANGELOG.md](../CHANGELOG.md).
4. **Pre-Existing Audit Edge Bugs:** ✅ Complete
   * **Combat log UTC-vs-local & rollover fix:** [parser.ts](../packages/shared/src/combat-log/parser.ts), [analyzer.ts](../packages/shared/src/combat-log/analyzer.ts), and [combat-log.worker.ts](../apps/web/src/workers/combat-log.worker.ts) now use local wall-clock time by default, parse explicit/inline UTC offsets, use dynamic year inference, and roll over Dec 31 -> Jan 1.
   * **Screenshot `.tga` extension parity:** Added `isWowScreenshotFilename` in [correlate.ts](../packages/shared/src/screenshots/correlate.ts), decoded 24/32-bit uncompressed/RLE TGA files in [tga.ts](../apps/sync-watcher/src/tga.ts), and aligned [watcher.ts](../apps/sync-watcher/src/watcher.ts) + [sync-client.ts](../apps/sync-watcher/src/sync-client.ts).
   * **Offline empty-file warning queuing:** Extended [queue.ts](../apps/sync-watcher/src/queue.ts) (`enqueueEmptyFileNotice`) and [sync-client.ts](../apps/sync-watcher/src/sync-client.ts) so failed cold-start telemetry POSTs log clearly and retry instead of silently dropping.
   * **Hall of the Fallen metadata:** Exported Open Graph & Twitter `metadata` in [apps/web/src/app/hall-of-the-fallen/page.tsx](../apps/web/src/app/hall-of-the-fallen/page.tsx).

---

## 3. Detailed Codebase Overlap Matrix (All 6 Priorities)

### Priority 1: Adoption and Sync Trust

| Competitive Plan Requirement | Overlap Status | Existing Codebase Assets (Do Not Duplicate) | Exact Delta to Build |
| :--- | :---: | :--- | :--- |
| **Five-minute guided setup flow** (install → `/hat status` → choose sync mode → starter char → verify Chronicle) | `PARTIALLY SHIPPED` | [apps/sync-watcher/src/setup.ts](../apps/sync-watcher/src/setup.ts) (`runInteractiveSetup`), [roster-hub-client.tsx](../apps/web/src/components/roster/roster-hub-client.tsx) (signed-out 3-step strip), [public-chronicle-cta.tsx](../apps/web/src/components/chronicle/public-chronicle-cta.tsx), [sync-center-client.tsx](../apps/web/src/components/sync/sync-center-client.tsx), [settings-client.tsx](../apps/web/src/components/settings/settings-client.tsx) | Build a unified interactive 5-step onboarding checklist/wizard on `/sync` (and deep-linked from `/`) tracking progress across install, `/hat status` verification, Browser vs. Watcher choice, starter character selection, and live Chronicle confirmation. |
| **Compact in-game `/hat status` signal fields** (version, last SV write, pending screenshots, last cloud sync state, wipe/backup/prune warning, `/hat help` pointer) | `PARTIALLY SHIPPED` | [addon/HearthAndTrail/Core.lua](../addon/HearthAndTrail/Core.lua) (`PrintStatus`, `PrintHelp` — already prints version, `charKey`, ruleset, level, gold, `/played`, event/snapshot counts, autoshot, loot filter) | Persist `lastSavedAt` on flush/logout, count unpruned `screenshotRequestedAt` anchors, detect large buffer / cold-start anomalies for prune/backup warnings, add inline `/hat help` pointer, and surface read-only watcher cloud sync status safely (without racing live `SavedVariables`). |
| **Sync Center — `Successful sync`** | `ALREADY SHIPPED` | [sync-center-client.tsx](../apps/web/src/components/sync/sync-center-client.tsx), `sync_runs` table in [schema.ts](../apps/web/src/db/schema.ts) | Preserve and group with unified 7-state diagnostic banner. |
| **Sync Center — `Empty / partial SV with retained cloud history`** | `PARTIALLY SHIPPED` | `emptyFileDetected` banner in [sync-center-client.tsx](../apps/web/src/components/sync/sync-center-client.tsx); [ingest-service.ts](../apps/web/src/lib/sync/ingest-service.ts) (`status: "warning"`, `preservedCloudData: true`) | Distinguish partial wipes (e.g., 1 char wiped in multi-char file or cloud > local), style `warning` runs distinctly in `syncLogs`, and surface aggregate run-level warning whenever any batch in a sync run flags partial/empty data. |
| **Sync Center — `No SavedVariables changes`** | `PARTIALLY SHIPPED` | `sync_runs` (`+0 / N skip`), [backup.ts](../apps/sync-watcher/src/backup.ts) (`skippedReason: "unchanged"`) | Render an explicit informational `"Up to date — no SavedVariables changes since last sync"` state instead of generic green `+0`. |
| **Sync Center — `Addon not found`** | `PARTIALLY SHIPPED` | [fsa-reader.ts](../apps/web/src/lib/sync/browser/fsa-reader.ts) (`scanError` when `HearthAndTrail.lua` is missing) | Check `Interface/AddOns/HearthAndTrail/HearthAndTrail.toc` via Browser FSA to separate *"Addon not installed"* from *"Addon installed — `/reload` or log out once to generate SavedVariables"*. |
| **Sync Center — `Watcher stopped`** | `NET-NEW` | `sync_runs.source = 'node_watcher'` in [schema.ts](../apps/web/src/db/schema.ts) | Add lightweight watcher heartbeat/status reporting (read-only status marker + optional `GET /api/sync/watcher-status` / staleness check) so `/sync` shows `"Watcher stopped"` vs `"Active"`. |
| **Sync Center — `Offline queue pending`** | `NET-NEW` | [apps/sync-watcher/src/queue.ts](../apps/sync-watcher/src/queue.ts) (`OfflineSyncQueue` → `pending-queue.json`) | Expose pending offline queue count/age to `/sync` (via Browser FSA reading `<backupDir>/pending-queue.json` or watcher status summary). |
| **Sync Center — `Sync token expired or revoked`** | `NET-NEW` | `sync_tokens.revoked_at` in [schema.ts](../apps/web/src/db/schema.ts), `/api/tokens` | Query active vs. revoked `sync_tokens` + recent `401` status in `/sync` to surface a direct `"Token revoked or missing — generate a new token"` diagnostic + CTA. |
| **Cold-start recovery & backup restore UX** | `PARTIALLY SHIPPED` | [apps/sync-watcher/src/backup.ts](../apps/sync-watcher/src/backup.ts) (`createRollingBackup`, `listAccountBackups`, `isEmptyOrColdStartLua`), [sync-client.ts](../apps/sync-watcher/src/sync-client.ts) | Scan `.hearth-and-trail-backups/` in `fsa-reader.ts`, display retained `.bak` count & timestamps in `/sync`, allow importing/restoring a `.bak` via `/sync`, and add `--restore-latest` to `apps/sync-watcher`. |

---

### Priority 2: Account-Data Hub

| Competitive Plan Requirement | Overlap Status | Existing Codebase Assets (Do Not Duplicate) | Exact Delta to Build |
| :--- | :---: | :--- | :--- |
| **Bags & bank inventory** | `NET-NEW` | [addon/HearthAndTrail/Snapshot.lua](../addon/HearthAndTrail/Snapshot.lua) (currently `MAX_EQUIPMENT_SLOTS = 19` only) | Capture equipped bag contents (`C_Container`) + bank contents (`BANKFRAME_OPENED` / cached last-seen state) in addon `v0.4.0` and ingest into owner-only inventory tables. |
| **Key currencies** (beyond copper money) | `NET-NEW` | `current_money_copper`, `MONEY_DELTA` in [Events.lua](../addon/HearthAndTrail/Events.lua) and [schema.ts](../apps/web/src/db/schema.ts) | Capture Forever `C_CurrencyInfo` balances (Honor, Arena, Badges, Marks, tokens where supported via `HT.SafeCall`) and store time-series snapshots in owner-only currency table. |
| **Professions & skill ranks** | `PARTIALLY SHIPPED` | [hydration.ts](../apps/web/src/lib/battlenet/hydration.ts) (`/professions` → `bnet_extras`), [character-sheet.ts](../apps/web/src/lib/chronicle/character-sheet.ts) (`parseProfessionList`) | Capture professions/ranks in Lua (for `< Level 10` / private Armory + live updates), normalize into Account Vault schema, and build cross-alt profession & rank timeline views. |
| **Reputation thresholds** | `PARTIALLY SHIPPED` | [hydration.ts](../apps/web/src/lib/battlenet/hydration.ts) (`/reputations` → `bnet_extras`), [character-sheet.ts](../apps/web/src/lib/chronicle/character-sheet.ts) (`parseReputations`) | Capture local reputation snapshots/threshold crossings in addon (Neutral → Exalted), normalize cross-alt standings, and render reputation threshold history. |
| **Mount & pet counts** | `NET-NEW` | *(none)* | Feature-detect `C_MountJournal` / `C_PetJournal` / Battle.net collection endpoints with graceful fallback when Forever `1.60.1` omits Retail collections. |
| **Dungeon & raid lockouts** | `NET-NEW` | *(none)* | Safely poll `GetNumSavedInstances` / `GetSavedInstanceInfo` on login/instance-exit via `HT.SafeCall`; store reset timestamps in owner-only lockout table. |
| **Owner-only Account Vault UI** (`/vault`: alt summary, shared item search, duplicates, bag/bank gaps, timelines) | `NET-NEW` | [roster-hub-client.tsx](../apps/web/src/components/roster/roster-hub-client.tsx) (character cards & 4-KPI strip only) | Build dedicated `/vault` route, API endpoints, and components for multi-alt totals, cross-alt item/gear search, duplicate finder, bag/bank slot capacity, and profession/currency timelines. |
| **Strict owner-only RLS isolation** | `NET-NEW` | [0001_phase2_schema_and_rls.sql](../apps/web/src/db/migrations/0001_phase2_schema_and_rls.sql) (patterns using `(select auth.uid())`) | **Critical:** Isolate all vault/inventory/currency/lockout data into new owner-only tables with zero `anon` policies (never write into `character_snapshots` or `journey_events`, which are `anon`-readable when `is_public = true`). |

---

### Priority 3: Quest, Route, and Progression Depth

| Competitive Plan Requirement | Overlap Status | Existing Codebase Assets (Do Not Duplicate) | Exact Delta to Build |
| :--- | :---: | :--- | :--- |
| **Route chapters** (quest title, region/zone, coords, linked loot/rewards, nearby level-ups/screenshots, dungeon entrance/exit context) | `PARTIALLY SHIPPED` | [Events.lua](../addon/HearthAndTrail/Events.lua) (`QUEST_TURN_IN` captures `questTitle`, `xpReward`, `moneyReward`), [story-feed.tsx](../apps/web/src/components/chronicle/story-feed.tsx) (10-level bracket groups), [classic-zones.ts](../packages/shared/src/coords/classic-zones.ts), `static_maps` (`0002`, `0003`) | Group `StoryFeed` into semantic zone/route chapters + explicit dungeon run segments; render `xpReward`/`moneyReward` (already captured in DB payload!) and nest nearby `LOOT`, `LEVEL_UP`, and `screenshots` under their chapter. |
| **Progression benchmark — Class/ruleset leveling pace** | `NET-NEW` | [analytics.ts](../apps/web/src/lib/chronicle/analytics.ts) (single-character `levelingCurve`) | Compute privacy-safe cohort pace medians (`class_file` + `ruleset_slug`, `is_public = true`, minimum cohort threshold) and overlay onto Velocity Charts. |
| **Progression benchmark — Zone dwell time** | `PARTIALLY SHIPPED` | [analytics.ts](../apps/web/src/lib/chronicle/analytics.ts) (`buildZoneBreakdown`), [velocity-charts.tsx](../apps/web/src/components/chronicle/velocity-charts.tsx) | Replace wall-clock `occurredAt` gaps (which conflate AFK/offline pauses up to 90m) with `/played` deltas between zone borders + fallback badge when `played` is missing, across all visited zones & level bands. |
| **Progression benchmark — Gold per hour** | `NET-NEW` | `buildGoldCurve` in [analytics.ts](../apps/web/src/lib/chronicle/analytics.ts) | Add `goldPerHour` computation (overall, per level bracket, and per zone) from `/played` + treasury snapshots. |
| **Progression benchmark — Death exposure by zone & level** | `PARTIALLY SHIPPED` | `deathCount` per zone in [velocity-charts.tsx](../apps/web/src/components/chronicle/velocity-charts.tsx) | Add level-bracket death breakdown, deaths per hour in zone, and public cohort zone lethality rates. |
| **Progression benchmark — Hardcore survival percentile** | `NET-NEW` | `characters` (`is_hardcore`, `hc_status`, `current_level`, `total_played_seconds`) | Compute Hardcore survival percentile curve across public Hardcore cohorts by level and `/played`, surfaced in Chronicle header/charts and Hall of the Fallen. |
| **Alt Comparison enhancements** (persisted selections, normalized class/ruleset, presets, sample-size/quality notes) | `PARTIALLY SHIPPED` | [compare/page.tsx](../apps/web/src/app/compare/page.tsx), [compare.ts](../apps/web/src/lib/chronicle/compare.ts), [compare-client.tsx](../apps/web/src/components/compare/compare-client.tsx) (`?ids=` URL sync) | Add `localStorage`/saved DB selections & shareable named presets, same-class/same-ruleset normalization toggles, surface `fastestLevel`/`slowestLevel` already computed in `compare.ts`, and render explicit sparse-data / cohort sample-size caveats. |

---

### Priority 4: Guild and Community Loop

| Competitive Plan Requirement | Overlap Status | Existing Codebase Assets (Do Not Duplicate) | Exact Delta to Build |
| :--- | :---: | :--- | :--- |
| **Public character & account roster links** | `PARTIALLY SHIPPED` | `/c/[region]/[slug]`, `/c/s/[share_id]`, homepage public showcase ([roster-hub-client.tsx](../apps/web/src/components/roster/roster-hub-client.tsx)) | Add opt-in public user roster handle/route (e.g., `/u/[handle]`) so players can share one link for all opted-in public alts. |
| **Guild Chronicle pages & member/fallen discovery** | `NET-NEW` | [hydration.ts](../apps/web/src/lib/battlenet/hydration.ts) (fetches character profile JSON, currently ignores `guild` field); `/hall-of-the-fallen` | Capture guild name/rank in addon (`GetGuildInfo("player")` via `HT.SafeString`) & read `profile.guild` in `hydration.ts`; add realmless `(region, faction, slug)` Guild Chronicle pages showing living/fallen roster & shared milestones. |
| **Explicit opt-in, removal & privacy controls** | `PARTIALLY SHIPPED` | `is_public` toggle + `DELETE` character in `/settings` & `ChronicleHeader` | Split `is_public` (unlisted/direct link sharing) from `allow_directory_listing`, `guild_opt_in`, and `leaderboard_opt_in` so private link sharing does not expose alts to public directories. |
| **Shareable milestone cards** (level, HC survival, Fallen final moments, fastest runs, alt updates) | `PARTIALLY SHIPPED` | [chronicle-card.tsx](../apps/web/src/lib/og/chronicle-card.tsx) (`renderChronicleOgCard`, `renderFallenHallOgCard`), [hardcore-memorial-card.tsx](../apps/web/src/components/chronicle/hardcore-memorial-card.tsx) | Build dedicated shareable card routes & "Copy/Download Milestone Card" UI on Story Feed / Hall of the Fallen for specific dings, HC survival badges, death-screenshot memorials, and leveling run cards. |
| **Extended social-card OG metadata & cache safety** | `PARTIALLY SHIPPED` | `opengraph-image.tsx` + `generateMetadata` on `/c/[region]/[slug]` & `/c/s/[share_id]` | Put level, zone, `/played`, and fallen killer in OG/Twitter text `description`; add versioned cache-busting `?v=` tokens & `Cache-Control` headers on OG images; add `metadata` export to `/hall-of-the-fallen/page.tsx`. |
| **Moderated / quality-controlled public leaderboards** | `NET-NEW` | `/hall-of-the-fallen` sort by date/level/`/played` | Add `/leaderboards` gated by `bnet_verified_owner = true` + `leaderboard_opt_in = true`, monotonic `/played`/level anti-tamper checks, anomaly exclusion, and reporting/moderation controls. |

---

### Priority 5: Combat-Log Integration

| Competitive Plan Requirement | Overlap Status | Existing Codebase Assets (Do Not Duplicate) | Exact Delta to Build |
| :--- | :---: | :--- | :--- |
| **Local browser-side analyzer (no live Lua meter)** | `ALREADY SHIPPED` | [parser.ts](../packages/shared/src/combat-log/parser.ts), [analyzer.ts](../packages/shared/src/combat-log/analyzer.ts), [combat-log.worker.ts](../apps/web/src/workers/combat-log.worker.ts), [combat-logs/page.tsx](../apps/web/src/app/combat-logs/page.tsx) | Preserve strict browser-only architecture (`WoWCombatLog.txt`); never add `COMBAT_LOG_EVENT_UNFILTERED` to Lua. |
| **Link parsed encounters to Chronicle, zone/dungeon timeline, deaths, closest gear snapshot & nearby screenshots** | `NET-NEW` | Standalone [combat-log-analyzer-client.tsx](../apps/web/src/components/combat-logs/combat-log-analyzer-client.tsx) (currently unconnected to DB/characters) | Fix local-vs-UTC timestamp parsing (`Date.UTC` bug) + dynamic year inference; match player combatant name to synced character; overlay timeline zones, deaths, nearest `character_snapshots` gear, and `screenshots` in encounter drawer + optional compact Chronicle encounter link. |
| **Unknown boss attribution** | `PARTIALLY SHIPPED` | [analyzer.ts](../packages/shared/src/combat-log/analyzer.ts) (falls back to top-damage-taken NPC or `"Combat Skirmish"`) | Enhance attribution with `Creature-` NPC ID parsing, highest-threat/killer NPC on instant pulls where players deal minimal damage, and boss/elite heuristics. |
| **Dungeon vs. raid grouping** | `NET-NEW` | `difficultyId` & `groupSize` parsed in [parser.ts](../packages/shared/src/combat-log/parser.ts) (currently discarded by `analyzer.ts`) | Retain `encounterId`, `difficultyId`, `groupSize`, and `ZONE_CHANGE` headers in `ActiveEncounter`/`EncounterSummary` to group encounters into dungeon runs, raids, and trash segments. |
| **Wipe & death recaps** | `PARTIALLY SHIPPED` | `ENCOUNTER_END` `kill`/`wipe` + per-player 10s/8-event `UNIT_DIED` recap in [analyzer.ts](../packages/shared/src/combat-log/analyzer.ts) | Add non-encounter wipe detection when all grouped combatants die, plus a pull-level wipe timeline highlighting first death & killing blow. |
| **Normalized DPS/HPS reliability guards** | `NET-NEW` | Raw `totalDamage / Math.max(1, durationSeconds)` in [analyzer.ts](../packages/shared/src/combat-log/analyzer.ts) | Flag unreliable DPS/HPS (e.g., `< 5s` pulls, missing `COMBAT_LOG_VERSION` / advanced logging, missing `ENCOUNTER_START`, active-time skew) with explicit UI confidence badges. |

---

### Priority 6: Distribution and Compatibility Operations

| Competitive Plan Requirement | Overlap Status | Existing Codebase Assets (Do Not Duplicate) | Exact Delta to Build |
| :--- | :---: | :--- | :--- |
| **CurseForge & addon-manager discoverability** | `PARTIALLY SHIPPED` | [HearthAndTrail.toc](../addon/HearthAndTrail/HearthAndTrail.toc) (`16001`, `1877080`), [.pkgmeta](../addon/HearthAndTrail/.pkgmeta), [release-curseforge.yml](../.github/workflows/release-curseforge.yml), [CURSEFORGE_LISTING.md](./curseforge/CURSEFORGE_LISTING.md), [icon-512.png](./curseforge/icon-512.png) | Capture and version curated gallery screenshots (`docs/curseforge/screenshots/`), wire remaining `CF_API_KEY` step ([TODO.md](./TODO.md)), tie changelogs explicitly to `16001` & namespace revisions, and add optional `X-Wago-ID` / `X-WoWI-ID` if needed. |
| **Unified compatibility matrix** (WoW build, addon ver, BNet static namespace, watcher ver, DB migration) | `NET-NEW` | [health/route.ts](../apps/web/src/app/api/health/route.ts), [env.ts](../apps/web/src/lib/env.ts) (`static-1.60.1_70399-forever-{region}`), `HearthAndTrailDB.schemaVersion = 1` | Create single-source manifest (`packages/shared/src/compat.ts` + doc), expose versions & schema revision on `/api/health`, send watcher/addon version headers, and surface mismatch notices in watcher & `/sync`. |
| **Release smoke tests (6 targets)** | `PARTIALLY SHIPPED` | 26 Vitest files (`packages/shared`, `apps/sync-watcher`, `apps/web`), [verify-connections.ts](../apps/web/src/scripts/verify-connections.ts), `--help` binary smoke in [release-watcher.yml](../.github/workflows/release-watcher.yml) | Close 6 concrete gaps: (1) watcher `--once --dry-run` on cold-start SV fixture; (2) Lua unit/headless smoke tests (`HT.EnsureDatabase`, logout teardown) + `luac -p` in CI; (3) Windows path + `.tga`/extension screenshot parity smoke; (4) watcher `503`→retry recovery & `401` halt smoke; (5) real Postgres RLS policy isolation suite; (6) automated BNet static namespace fallback & live namespace health probe. |

---

## 4. Sequenced Development Milestones (`v0.6.0` → `v1.1.0`)

Following the delivery sequence in [COMPETITIVE_PLAN.md](./COMPETITIVE_PLAN.md), each release below builds cleanly on the preceding milestone.

### Milestone `v0.6.0`: Adoption & Sync Trust — ✅ Complete

* **Goal:** Turn addon/watcher installation and first login into an unmistakable, 5-minute guided success state with zero ambiguous sync outcomes.
* **Dependencies:** Completed `v0.5.0` foundation & Milestone 0.5 PR CI.
* **Shipped Packages / Addon:** `addon/HearthAndTrail` (`v0.3.1`), `packages/shared` (`v0.6.0`), `apps/sync-watcher` (`v0.3.0`), `apps/web` (`v0.6.0`).
* **Completed Tasks:**
  * **Addon (`v0.3.1`):** Persisted `lastSavedAt` / `lastPrunedAt` in [Events.lua](../addon/HearthAndTrail/Events.lua) & [Core.lua](../addon/HearthAndTrail/Core.lua); added `HT.FormatTimestamp` in [Utils.lua](../addon/HearthAndTrail/Utils.lua); enriched `/hat status` with pending screenshot count, last SV write timestamp, cloud sync hint, cold-start/large-buffer warnings, and `/hat help` pointer.
  * **Shared:** Extended [schemas/sync.ts](../packages/shared/src/schemas/sync.ts) for `lastSavedAt`/`lastPrunedAt` + verified in [lua-parser.test.ts](../packages/shared/src/lua-parser/lua-parser.test.ts), and updated [compat.ts](../packages/shared/src/compat.ts).
  * **Sync Watcher (`v0.3.0`):** Added atomic `watcher-status.json` persistence in [status.ts](../apps/sync-watcher/src/status.ts) + [watcher.ts](../apps/sync-watcher/src/watcher.ts), and implemented `restoreLatestBackup` (`--restore-latest`, `--force`) with WoW-process safety check in [backup.ts](../apps/sync-watcher/src/backup.ts).
  * **Web UI & API (`/sync`, `/api/characters`):** Extended [fsa-reader.ts](../apps/web/src/lib/sync/browser/fsa-reader.ts) to detect addon `.toc`, `.hearth-and-trail-backups/*.bak`, `watcher-status.json`, and `pending-queue.json`; added 7-state diagnostics engine [diagnostics.ts](../apps/web/src/lib/sync/diagnostics.ts) + [token-health.ts](../apps/web/src/lib/sync/token-health.ts); shipped `<FiveMinuteSetup />` ([five-minute-setup.tsx](../apps/web/src/components/sync/five-minute-setup.tsx)), `<SyncDiagnosticsPanel />` ([sync-diagnostics-panel.tsx](../apps/web/src/components/sync/sync-diagnostics-panel.tsx)), one-click `.bak` preview loading, and warning-first `syncLogs` pills in [sync-center-client.tsx](../apps/web/src/components/sync/sync-center-client.tsx).
* **Platform, Security & RLS Guardrails:**
  * **Never** mutate `WTF/Account/*/SavedVariables/HearthAndTrail.lua` from the sync watcher while WoW is running (`restoreLatestBackup` verifies WoW is closed unless `--force`; live status goes strictly to `watcher-status.json`).
  * Kept Browser FSA `showDirectoryPicker({ mode: "read" })` read-only while offering one-click `.bak` preview loading in browser and `--restore-latest` on Windows.
* **Exit Criteria (Definition of Done):**
  * A first-time player can install the addon/watcher, verify `/hat status`, complete either Browser Sync or Watcher Sync, and reach a live Chronicle in under 5 minutes without reading architecture docs.
  * Syncing an empty, wiped, or partially empty `HearthAndTrail.lua` **never** renders a green "Sync succeeded" summary and surfaces retained local `.bak` counts + restore instructions.

---

### Milestone `v0.7.0`: Account-Data Hub (Account Vault) — ✅ Complete

* **Goal:** Give multi-alt players a daily reason to open Hearth and Trail—searching items, tracking bags/bank/currencies, professions, reputations, and lockouts across all characters.
* **Dependencies:** `v0.6.0` setup reliability; **Milestone 0.5 Postgres RLS Test Harness MUST be active before shipping.**
* **Shipped Packages / Migrations / Addon:** `addon/HearthAndTrail` (`v0.4.0`), `packages/shared` (`v0.7.0`), `apps/sync-watcher` (`v0.4.0`), `apps/web` (`v0.7.0`, Migration [0005_account_vault_owner_only.sql](../apps/web/src/db/migrations/0005_account_vault_owner_only.sql)).
* **Completed Tasks:**
  * **Database & RLS (`0005`):** Created 5 dedicated strictly owner-only tables (`character_inventory_snapshots` for bags/bank/collections, `character_currencies`, `character_lockouts`, `character_account_professions`, `character_reputations`) indexed on `(user_id, character_id, captured_at)` with RLS `USING (user_id = (select auth.uid()))` targeting `TO authenticated` only and **zero `anon` policies**; verified in [rls-migrations.test.ts](../apps/web/src/db/rls-migrations.test.ts) & [verify-rls.ts](../apps/web/src/scripts/verify-rls.ts).
  * **Addon (`v0.4.0`):** Created [Vault.lua](../addon/HearthAndTrail/Vault.lua) and wired [Events.lua](../addon/HearthAndTrail/Events.lua) + [Core.lua](../addon/HearthAndTrail/Core.lua) (`/hat vault`, bank open/close cache in `HT.lastKnownBank`, `C_Container`, `C_CurrencyInfo`, professions, reputations, `GetNumSavedInstances` lockouts, and feature-detected mount/pet counts).
  * **Shared & Ingest:** Extended `@hearth-and-trail/shared` schemas/hashing (`AccountVaultBatchSchema`, `extractAccountVaultBatches`, `computeVaultSnapshotHash`), built [ingest-vault.ts](../apps/web/src/lib/vault/ingest-vault.ts) + `POST /api/sync/vault`, and wired both Browser Sync and Windows Sync Watcher `v0.4.0`.
  * **Web UI (`/vault` + API `/api/vault`):** Built authenticated-only TopNav link and 5-tab `/vault` workspace ([account-vault-client.tsx](../apps/web/src/components/vault/account-vault-client.tsx) + [vault-timelines-tab.tsx](../apps/web/src/components/vault/vault-timelines-tab.tsx)): Alt Summary, Cross-Alt Item Search, Duplicate Items & Gear Finder, Bag & Bank Capacity Gaps, and Currency/Profession Timelines & Reputations (with Armory fallback).
* **Platform, Security & RLS Guardrails:**
  * **CRITICAL INVARIANT:** **NEVER store bags, bank, lockouts, or private currencies in `character_snapshots` or `journey_events`.** Both tables allow `anon` `SELECT` when `characters.is_public = true` (`0001_phase2_schema_and_rls.sql`). Account Vault data must remain 100% owner-only in DB queries, API routes, and RSC props—never leaked into `/c/[region]/[slug]` or `/c/s/[share_id]`.
  * Keep WoW `1.60.1` addon collection/currency probes wrapped in `HT.SafeCall` + `HT.IsSecretValue` so unsupported APIs never trigger Blizzard blocked-action popups or taint.
* **Exit Criteria (Definition of Done):**
  * Postgres RLS integration tests confirm neither `anon` nor User B can `SELECT` User A's `character_inventory_snapshots`, `character_currencies`, or `character_lockouts`—even when User A's characters have `is_public = true`.
  * Players with 2+ alts can search any item across bags/bank/equipped gear, inspect duplicate items, and view currency/profession timelines without triggering extra in-game UI clutter.

---

### Milestone `v0.8.0`: Quest, Route & Progression Depth — ✅ Complete

* **Goal:** Transform raw chronological events and `/compare` tables into narrative route chapters and meaningful class/ruleset/Hardcore progression benchmarks.
* **Dependencies:** Rich synced quest/zone/level data (`v0.1.0`–`v0.6.0`).
* **Shipped Packages / Migrations:** `packages/shared` (`v0.8.0`), `apps/web` (`v0.8.0`, Migration [0007_progression_benchmarks.sql](../apps/web/src/db/migrations/0007_progression_benchmarks.sql)).
* **Completed Tasks:**
  * **Route Chapters (`StoryFeed` & Atlas):** Implemented [route-chapters.ts](../apps/web/src/lib/chronicle/route-chapters.ts) + tests and upgraded [story-feed.tsx](../apps/web/src/components/chronicle/story-feed.tsx) to group events into semantic open-world zone runs and dungeon visits (preserving a classic Level Brackets toggle), summarize quest XP/copper rewards, display `ding`/`death`/loot/screenshot chips, and offer 1-click **"Locate"** Atlas focus.
  * **Progression Benchmarks & Analytics:**
    * Upgraded [analytics.ts](../apps/web/src/lib/chronicle/analytics.ts) `buildZoneBreakdown` to prioritize `/played` deltas over wall-clock gaps with explicit `/played` / `mixed` / `est.` data-source badges.
    * Added overall and level-bracket **Gold/hour** (`earnedGoldPerHour`, `netGoldPerHour`) and **Death Exposure** (deaths/hr overall, by zone, and by level bracket), rendered in [velocity-charts.tsx](../apps/web/src/components/chronicle/velocity-charts.tsx).
    * Built privacy-safe (`is_public = true`, `k`-anonymity `n >= 5`) cohort benchmarks in [benchmarks.ts](../apps/web/src/lib/chronicle/benchmarks.ts) & [benchmarks-loader.ts](../apps/web/src/lib/chronicle/benchmarks-loader.ts) for class/ruleset leveling medians, public zone lethality, and Hardcore survival percentiles (surfaced in `ChronicleHeader`, `VelocityCharts`, and `HallOfTheFallenClient`).
  * **Alt Comparison (`/compare`):** Added owner-only `compare_presets` table & strict RLS (`0007` + `/api/compare/presets`), `localStorage` state persistence, class/ruleset normalization filters, toggleable public cohort median overlays, `fastestLevel`/`slowestLevel`/`Gold/hr` ledger columns, and explicit sparse-`/played`/cohort sample-size caveats in [compare.ts](../apps/web/src/lib/chronicle/compare.ts), [compare-loader.ts](../apps/web/src/lib/chronicle/compare-loader.ts), and [compare-client.tsx](../apps/web/src/components/compare/compare-client.tsx).
* **Platform, Security & RLS Guardrails:**
  * Aggregated cohort benchmarks strictly over `is_public = true` characters with `COHORT_MIN_SAMPLE_SIZE = 5` gating (`sufficient: false` badges when `n < 5`), and verified `compare_presets` owner-only RLS in [rls-migrations.test.ts](../apps/web/src/db/rls-migrations.test.ts) & [verify-rls.ts](../apps/web/src/scripts/verify-rls.ts).
* **Exit Criteria (Definition of Done):**
  * A Chronicle reads as linked quest, dungeon, and zone chapters with visible rewards and screenshots, without forcing users to interpret raw event tables.
  * Benchmarks and `/compare` views clearly state sample sizes, `/played` coverage quality, and cohort ruleset scope.

---

### Milestone `v0.9.0`: Guild & Community Loop — ✅ Complete

* **Goal:** Give guilds, friend circles, and Hardcore communities rich, cache-safe shareable artifacts and moderated opt-in discovery.
* **Dependencies:** `v0.8.0` benchmarks & route context.
* **Shipped Packages / Migrations / Addon:** `addon/HearthAndTrail` (`v0.4.1`), `packages/shared` (`v0.9.0`), `apps/web` (`v0.9.0`, Migration [0008_guild_and_community_privacy.sql](../apps/web/src/db/migrations/0008_guild_and_community_privacy.sql)).
* **Completed Tasks:**
  * **Privacy Decoupling (`0008`):** Separated `characters.is_public` (unlisted sharing) from `allow_directory_listing`, `guild_opt_in`, and `leaderboard_opt_in`, added moderation flags & owner-only `leaderboard_reports`, added opt-in `profiles.public_handle` / `public_roster_enabled` / `public_bio`, and shipped `/api/profile` + upgraded `/settings` ([settings-client.tsx](../apps/web/src/components/settings/settings-client.tsx)).
  * **Guild & Public Roster Discovery:** Safely captured `GetGuildInfo("player")` in Addon `v0.4.1` ([Utils.lua](../addon/HearthAndTrail/Utils.lua), [Core.lua](../addon/HearthAndTrail/Core.lua), [Events.lua](../addon/HearthAndTrail/Events.lua)), synced via [ingest-service.ts](../apps/web/src/lib/sync/ingest-service.ts) and Battle.net `profile.guild` ([hydration.ts](../apps/web/src/lib/battlenet/hydration.ts)); built realmless `/g/[region]/[faction]/[guild_slug]` **Guild Chronicles** and `/u/[handle]` **Public Rosters** ([community-loader.ts](../apps/web/src/lib/community/community-loader.ts)) plus clickable Guild links on `ChronicleHeader`.
  * **Shareable Milestone Cards & OG Polish:** Built [og-meta.ts](../apps/web/src/lib/og/og-meta.ts) (`?v=` cache-busting & `Cache-Control` headers, rich level/zone/`/played`/killer descriptions) + `/api/og/milestone` ([chronicle-card.tsx](../apps/web/src/lib/og/chronicle-card.tsx)) and Download/Copy Milestone Card actions inside `StoryFeed` and `HardcoreMemorialCard`.
  * **Moderated Public Leaderboards:** Built `/leaderboards` ([leaderboards.ts](../apps/web/src/lib/community/leaderboards.ts), [leaderboards-loader.ts](../apps/web/src/lib/community/leaderboards-loader.ts), [leaderboards-client.tsx](../apps/web/src/components/community/leaderboards-client.tsx)) strictly gated on `bnet_verified_owner = true`, `leaderboard_opt_in = true`, and Armory + monotonic `/played` sanity checks, plus signed-in anomaly reporting (`POST /api/leaderboards/report`).
* **Platform, Security & RLS Guardrails:**
  * Kept `public.profiles` RLS strictly owner-only (zero `anon` policies) and projected only safe public handle/bio columns in server-side roster loaders.
  * Preserved existing `is_public = true` showcase rows in `0008` via `allow_directory_listing = true`, while rejecting unverified local-only characters on `/leaderboards`.
* **Exit Criteria (Definition of Done):**
  * A guild can share a single Guild Chronicle URL displaying opted-in living & fallen members, Discord embeds update reliably after level-ups or Hardcore deaths, and competitive leaderboards reject unverified or anomalous submissions.

---

### Milestone `v1.0.0`: Combat-Log Integration (Chronicle-Linked)

* **Goal:** Connect local browser-parsed `WoWCombatLog.txt` encounters directly to character Chronicles, deaths, gear snapshots, and screenshots—without adding any live meter to the addon.
* **Dependencies:** `v0.6.0`–`v0.8.0` timelines; Milestone 0.5 UTC-vs-local combat-log timestamp fix.
* **Target Packages / Migrations / Addon:** `packages/shared`, `apps/web` (optional Migration `0009_combat_encounter_bookmarks.sql` for compact, non-raw encounter summaries).
* **Concrete Tasks:**
  * **Shared Combat-Log Enhancements (`packages/shared/src/combat-log/`):**
    * Fix `parser.ts` local-vs-UTC timestamp conversion and dynamic year detection (parse `COMBAT_LOG_VERSION` / `ZONE_CHANGE` / timezone hint or accept user/log local offset instead of hardcoded `Date.UTC(2026, ...)`).
    * Retain `encounterId`, `difficultyId`, `groupSize`, and `ZONE_CHANGE` lines in `ActiveEncounter` & `EncounterSummary` for **dungeon vs. raid vs. open-world grouping**.
    * Improve unknown boss attribution via `Creature-` NPC ID parsing & killer-unit heuristics on fast wipes.
    * Add non-encounter wipe heuristic (when all grouped players die inside an encounter window) and aggregate wipe recap order.
    * Compute DPS/HPS confidence flags (warn on `< 5s` pulls, missing `COMBAT_LOG_VERSION` / advanced logging, missing `ENCOUNTER_START`, or clock-offset ambiguity).
  * **Web Chronicle Integration (`/combat-logs` + Chronicle Tabs):**
    * Match player combatants (`FirstName-Surname`) against the signed-in user's synced characters.
    * Fetch matching character timeline window (`journey_events`, `character_snapshots`, `screenshots`) and render linked zone/dungeon context, closest equipped Paper-Doll snapshot at pull time, correlated death events, and nearby screenshots directly inside encounter details.
    * Allow optional saving of **compact** encounter summary metadata (boss, result, duration, normalized DPS/HPS, linked death/screenshot IDs) onto a Chronicle event without uploading raw combat logs.
* **Platform, Security & RLS Guardrails:**
  * **Zero live CLEU in Lua:** `addon/HearthAndTrail/` remains strictly free of `COMBAT_LOG_EVENT_UNFILTERED` and real-time meter behavior (`addon-12-0-safety.md`).
  * Keep raw `WoWCombatLog.txt` files 100% browser-local inside `combat-log.worker.ts`; never upload full logs to Supabase Storage or API routes.
* **Exit Criteria (Definition of Done):**
  * Dropping a `WoWCombatLog.txt` file auto-identifies the matching Chronicle character, correlates pulls to exact zones, deaths, equipped gear snapshots, and screenshots, distinguishes dungeon vs. raid runs, and flags low-confidence DPS/HPS pulls transparently.

---

### Milestone `v1.1.0`: Distribution & Compatibility Operations

* **Goal:** Make every release across WoW: Forever builds, CurseForge, Windows Watcher, and the Web App self-diagnosing, smoke-tested, and safe against Battle.net namespace shifts.
* **Dependencies:** Continuous from Milestone 0.5 through `v1.0.0`.
* **Target Packages / Workflows / Docs:** `packages/shared`, `apps/sync-watcher`, `apps/web`, `addon/HearthAndTrail`, `.github/workflows/`, `docs/curseforge/`.
* **Concrete Tasks:**
  * **Single-Source Compatibility Matrix:** Define a versioned manifest (`packages/shared/src/compat.ts`) tracking `wowBuild`, `interfaceVersion` (`16001`), `minAddonVersion`, `savedVariablesSchemaVersion`, `bnetStaticNamespaces` per region, `minWatcherVersion`, `webVersion`, and `dbSchemaRevision`. Expose it on `/api/health` and display it in `/sync` + a `/status` or Compatibility doc.
  * **Runtime Version Headers & Mismatch Alerts:** Send `X-HAT-Watcher-Version` & addon version headers from `apps/sync-watcher` and Browser Sync; surface upgrade prompts in `/sync` and watcher logs when clients fall below supported compatibility floors.
  * **Battle.net Static Namespace Fallback & Health Probe:** Update [apps/web/src/lib/battlenet/client.ts](../apps/web/src/lib/battlenet/client.ts) to support ordered fallback static namespaces (e.g., `BNET_FOREVER_STATIC_NAMESPACE_{REGION}` + fallback list) and structured `namespace_expired` diagnostics rather than silent hydration drops when Blizzard rotates `1.60.1_70399`; wire [verify-connections.ts](../apps/web/src/scripts/verify-connections.ts) checks cleanly for staging/ops verification.
  * **CurseForge Storefront & Changelog Hygiene:** Add up-to-date product screenshots under `docs/curseforge/screenshots/`, verify CurseForge auto-publish once `CF_API_KEY` ([TODO.md](./TODO.md)) is set, enforce `.pkgmeta` / `pnpm addon:package` checks verifying zero executables inside `HearthAndTrail.zip`, and require structured `CHANGELOG.md` entries referencing `Interface: 16001` and API namespace revisions.
  * **Complete 6-Target Release Smoke Suite:**
    1. *Cold-start / empty SavedVariables:* `HearthAndTrail-SyncWatcher.exe --once --dry-run` against fixture `_forever_` directory + Lua test verifying `HT.EnsureDatabase()` on `nil` / `{}`.
    2. *Logout teardown:* Lua headless smoke test exercising `OnPlayerLogout` + `InspectEquipment` under nil/0 teardown returns (verifying `HT.lastKnownEquipment` & money guards) + `luac -p` in CI.
    3. *Screenshot filenames:* Cross-platform Windows path + `.tga`/`.jpg`/`.png` correlation smoke test.
    4. *Offline queue retries:* Mock HTTP server smoke verifying `503` enqueue → backoff → `flushOfflineQueue()` recovery and `401` revoked-token halt without infinite loops.
    5. *Public RLS isolation:* Real Postgres test suite (`SET LOCAL ROLE anon` / `authenticated`) covering `characters`, `journey_events`, `character_snapshots`, `screenshots`, `sync_tokens`, `sync_runs`, and all `v0.7.0` Account Vault tables.
    6. *Battle.net namespace fallback:* Automated client/hydration smoke verifying fallback namespace resolution + graceful degradation on `403`/`404`.
* **Exit Criteria (Definition of Done):**
  * An operator or player can inspect `/api/health` and `/sync` to correlate addon, watcher, WoW build, DB migration, and Battle.net static namespace versions in seconds, and all 6 release smoke checks pass automatically in CI before tagging a release.

---

## 5. Cross-Cutting Platform Invariants & Risk Register

All six milestones above must preserve the project's locked invariants ([AGENTS.md](../AGENTS.md), [wow-forever-platform skill](../.agents/skills/wow-forever-platform/SKILL.md), and Supabase Postgres RLS rules):

| Invariant / Risk | Affected Milestones | Mandatory Guardrail |
| :--- | :---: | :--- |
| **Addon Patch 12.0 Security Model** | `v0.6.0`, `v0.7.0`, `v0.9.0`, `v1.0.0` | **Never** register `COMBAT_LOG_EVENT_UNFILTERED` or overwrite FrameXML globals. Wrap all `1.60.1` API calls (`C_Container`, `C_CurrencyInfo`, `GetSavedInstanceInfo`, `GetGuildInfo`, `C_MountJournal`) in `HT.SafeCall` + `HT.IsSecretValue`. |
| **SavedVariables Write-Lock Race** | `v0.6.0` | Sync Watcher must **never** modify active `HearthAndTrail.lua` while WoW is running. Local restore runs only via explicit CLI flag/user action when safe, backed by rolling `.bak` archives. |
| **Account Vault vs. Public Chronicle RLS Split** | `v0.7.0`, `v0.9.0`, `v1.1.0` | Inventory, bank, private currencies, and lockouts must **never** share `character_snapshots` or `journey_events` (`anon`-readable on `is_public = true`). Use dedicated owner-only tables with `(select auth.uid())`, `TO authenticated`, and SQL RLS tests. |
| **Unlisted Link vs. Public Directory Privacy** | `v0.8.0`, `v0.9.0` | Separate `is_public` (URL visibility) from `allow_directory_listing`, `guild_opt_in`, and `leaderboard_opt_in`. Apply `k`-anonymity minimums (`n >= 5`) on cohort benchmarks. |
| **Plaintext SV Tampering vs. Leaderboards** | `v0.8.0`, `v0.9.0` | Competitive rankings require `bnet_verified_owner = true` plus server-side sanity checks against Blizzard Armory `level` and `last_login_timestamp`. |
| **Browser-Safe Shared Package Imports** | All (`v0.6.0`–`v1.1.0`) | Client components (`"use client"`) must only import browser-safe subpaths (`@hearth-and-trail/shared/{lua-parser,canonical,screenshots,coords,combat-log}`)—never root `@hearth-and-trail/shared`. |
| **CurseForge Archive Cleanliness** | `v0.6.0`, `v0.7.0`, `v0.9.0`, `v1.1.0` | Never bundle `.exe`, `.bat`, or `.ps1` inside `dist/HearthAndTrail.zip` (`.toc`, `.lua`, `LICENSE` only); distribute Windows watcher binaries strictly via GitHub Releases (`HearthAndTrail-SyncWatcher-win64.zip`). |

---

## 6. Success Measures & Telemetry Instrumentation Map

Mapping every KPI defined in [COMPETITIVE_PLAN.md](./COMPETITIVE_PLAN.md#success-measures) to concrete, privacy-respecting telemetry:

| Competitive Plan Measure | Primary Data Source / Signal | Target Milestone |
| :--- | :--- | :---: |
| **% of installers recording first level-up & syncing first Chronicle** | `profiles.created_at` → first `sync_runs` + `journey_events` (`LEVEL_UP`) conversion | `v0.6.0` |
| **Time from addon install to first visible cloud Chronicle** | Delta from `characters.created_at` / first addon `LOGIN` event to first successful `sync_runs` | `v0.6.0` |
| **Week-one warm activation across multiple characters** | Distinct `characters` per `user_id` with `sync_runs` within 7 days of signup | `v0.6.0` |
| **Sync success & warning rates** | `sync_runs.status` (`success` vs. `warning` vs. `error`) + empty/partial warning breakdown | `v0.6.0` |
| **% of Hardcore characters with complete snapshots & screenshots** | `characters` (`is_hardcore = true`) join `character_snapshots` + `screenshots` coverage (living & fallen) | `v0.6.0` / `v0.8.0` |
| **Account Vault engagement (users with 2+ characters)** | Authenticated visits & searches on `/vault` segmented by `character_count >= 2` | `v0.7.0` |
| **Public Chronicle visit-to-install conversion** | Click-through attribution on `PublicChronicleCta` (`/c/*` → `/sync` / CurseForge / Watcher download) | `v0.9.0` |
| **Watcher setup completion & 7-day retention** | `sync_runs` (`source = 'node_watcher'`) active cohorts over rolling 7-day windows | `v0.6.0` / `v1.1.0` |
| **Cold-start / empty-file recovery without cloud data loss** | Count of `sync_runs` with `warnings` (`preservedCloudData = true`) retaining 100% prior event/snapshot counts + `--restore-latest` completions | `v0.6.0` / `v1.1.0` |
