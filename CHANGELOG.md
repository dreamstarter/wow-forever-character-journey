# Changelog — Hearth and Trail

All notable changes to the **HearthAndTrail** WoW: Forever addon and companion platform are documented here.

## [0.13.0] - 2026-12-25 (Wave 4D — Viral Free Chronicle Polish & Trophy Shelf)

### HearthAndTrail Addon (`v0.13.0` — Interface `16001`, Schema v2)
- **Chronicle Extras Module ([ChronicleExtras.lua](addon/HearthAndTrail/ChronicleExtras.lua), [HearthAndTrail.toc](addon/HearthAndTrail/HearthAndTrail.toc)):**
  - Tracks Hearthstone bind location changes (`HEARTH_BIND_CHANGE`) on login and `PLAYER_BIND_POINT_UPDATE`.
  - Tracks taxi flight-path rides (`FLIGHT_PATH`) via `UnitOnTaxi("player")` transitions with origin/destination coordinates and duration.
  - Tracks riding/mount unlocks, curated iconic class spells, and weapon skill `100`/`200`/`300` milestones (`MILESTONE_SKILL`).
  - Tracks corpse-run ghost time, straight-line distance (`CORPSE_RUN`), and killer counters (`entry.nemesis`, capped at `50` entries).
  - Passively captures 1v1 duel requests and localized/English win/loss system messages (`DUEL_RESULT`).
  - Seeds and tracks newly earned mounts, pets, and titles (`COLLECTION_EARNED`) with zone, timestamp, and level.
- **Collection Array Scanning ([Vault.lua](addon/HearthAndTrail/Vault.lua)):** Extends `HT.ScanCollections()` with optional `titlesCount`, `mounts[]`, `pets[]`, and `titles[]` arrays while preserving legacy integer counts.
- **High-Priority Exports ([Export.lua](addon/HearthAndTrail/Export.lua)):** Retains `HEARTH_BIND_CHANGE`, `MILESTONE_SKILL`, `DUEL_RESULT`, and `COLLECTION_EARNED` during export truncation.

### Windows Sync Watcher (`v0.5.4`)
- Packages `HearthAndTrail v0.13.0` (`ChronicleExtras.lua`) and updated `@hearth-and-trail/shared` Wave 4D contracts.

### Web Companion & Database (`v0.13.0` — Migration `0015`)
- **Database & RLS (`0015_wave4d_chronicle_trophy_shelf`):** Adds `ghost_seconds` / `corpse_run_yards` columns on `journey_events` plus `character_collections`, `character_duels`, and cached `collection_rarity_stats` with RLS enabled and explicit `TO authenticated` / `TO anon` policies.
- **Shared Pure Helpers (`@hearth-and-trail/shared/canonical`):** Adds `parseDuelSystemMessage`, `computeCorpseRunYards`, `rollupNemesisLedger`, `rollupDuelStats`, `extractHearthChapters`, `extractFlightPaths`, and `extractSkillMilestones` with full unit tests.
- **Public Chronicle Polish & Trophy Shelf:** Adds **Homes of Your Journey** ribbon, **Iconic Spells & Weapon Milestones** strip, **Trophy Case & Rivalry Ledger** tabs, Top Nemesis & Duel W/L hero pills (and truncated OpenGraph preview pills), Story Feed renderers for all 6 new event types, Pro-gated **Flight Path Arcs** & **Skull Mortality Heatmap** map layers, **Guild Duelist Leaderboard** (`/api/guilds/[id]/duelists`), and Trophy/Milestone toggles in the **Journey Poster Keepsake** studio.

## [0.12.0] - 2026-12-25 (Waves 4B & 4C — Raid/Guild Utility & Azeroth Personal Finance Suite)

### HearthAndTrail Addon (`v0.12.0` — Interface `16001`, Schema v2)
- **Raid Progression & Guild Utility ([RaidUtility.lua](addon/HearthAndTrail/RaidUtility.lua), [HearthAndTrail.toc](addon/HearthAndTrail/HearthAndTrail.toc)):** Tracks non-CLEU `ENCOUNTER_START`/`END` wipes and monotonic pull indexes, `INSTANCE_SPLIT` clear-time timers & deathless runs, `TRADE_SKILL_SHOW` known recipe scans (capped at `350`/prof, `700` total), `CRAFT_MASTERWORK`, curated Classic/Forever raid attunements (MC/Onyxia/BWL/AQ/Naxx), and `UPDATE_FACTION` `REPUTATION_RANK_UP`.
- **Passive Economy Telemetry & Context Tagging ([Economy.lua](addon/HearthAndTrail/Economy.lua), [Events.lua](addon/HearthAndTrail/Events.lua)):** Adds a lightweight frame-context state machine (`MERCHANT`, `AUCTION_HOUSE`, `MAIL`, `TRADE`, `TRAINER`, 3s `QUEST_TURNED_IN` window) flushing pending `MONEY_DELTA` before frame transitions so copper deltas never bleed across frames. Includes `MERCHANT_UPDATE` / `UPDATE_INVENTORY_DURABILITY` repair-cost refresh with direct `lastRepairCostCopper` matching (eliminating the 1-frame `PLAYER_MONEY` race), passive `CHAT_MSG_SYSTEM` AH outcome matching (`sold`/`won`/`outbid`) & money flow (`payout`/`buyout`) with zero AH scanning/automation, and universal consumable classification (`RAID_CONSUMABLE_IDS` -> name keywords -> `C_Item.GetItemInfoInstant` `classID == 0`) across vendor, AH, mailbox (`mail_ah`), and throttled in-instance spellcasts.
- **Public Export Privacy ([Export.lua](addon/HearthAndTrail/Export.lua)):** Excludes `AH_TRANSACTION` and `CONSUMABLE_SPEND` from public `/hat export` payloads.
- **Verified In-Game (`G:\World of Warcraft\_forever_`):** Live Powderfuse & Gadgetzan smoke test confirmed zero warnings/taint, `208` scanned Blacksmithing recipes, `92` breadcrumbs, `vendor`/`trainer`/`quest`/`loot`/`auction_buy` tagging, and `6` passive `AH_TRANSACTION` buyouts.

### Windows Sync Watcher (`v0.5.3`)
- **Bundled `RaidUtility.lua` & `Economy.lua`:** Packages `HearthAndTrail v0.12.0` and updated `@hearth-and-trail/shared` Wave 4B/4C contracts into the standalone Windows SEA release archive.

### Web Companion & Database (`v0.12.0` — Migrations `0013` & `0014`)
- **Wave 4B Database & Guild Hall Suite (`0013_wave4b_raid_guild_utility`):** Adds `encounter_attempts`, `instance_runs`, `character_recipes`, and `character_attunements` with RLS enabled, `mergeEncounterAttempts` (±60s guild wipe dedup), wipe count & fastest-kill PB in Discord recaps, `/api/guilds/[id]/{progression,crafters,attunements}`, Guild Hall tabs (Progression, Crafters, Attunements), Chronicle Personal Splits card, and Solo Pro Vault Exalted ETA.
- **Wave 4C Strictly Owner-Only Economy Ledger (`0014_wave4c_economy_ledger`):** Adds `economy_ledger_entries` and `auction_transactions` with explicit `REVOKE ALL` from `anon, authenticated`, `GRANT SELECT, INSERT, DELETE TO authenticated`, and **strictly owner-only** RLS (`user_id = (select auth.uid())`, zero `anon` policies, `30/30` public tables verified live via `pnpm test:rls`).
- **Privacy Guard, Analytics & `/api/vault/economy`:** Strips `AH_TRANSACTION` and `CONSUMABLE_SPEND` from non-owner Chronicle responses (`load-chronicle.ts`), adds pure `economy-analytics.ts` aggregations + unit tests, backfills legacy `MONEY_DELTA` events seamlessly, and serves `/api/vault/economy` (`Cache-Control: private, no-store`).
- **Account Vault **Ledger** Tab (`vault-ledger-tab.tsx`):** Stacked cross-alt net-worth `AreaChart` and 7-day teaser CTA for Free users; Solo Pro unlocks full Income vs. Sinks flow bars, Gold/Hour by Zone table, passive AH Flip P/L & activity log, and Wave 4B-linked Cost of Raiding breakdown.

## [0.10.0] - 2026-12-25 (Wave 4A — Living Trails, Hardcore Close Calls & Roster Polish)

### HearthAndTrail Addon (`v0.10.0` — Interface `16001`, Schema v2)
- **Living Trail Movement Breadcrumbs ([Breadcrumbs.lua](addon/HearthAndTrail/Breadcrumbs.lua), [HearthAndTrail.toc](addon/HearthAndTrail/HearthAndTrail.toc)):** Adds a lightweight `45s` `C_Timer.NewTicker` (paused in combat via `InCombatLockdown()` and skipped inside instances) that records distance-gated overworld tuples `{ mapId, x, y, ts, level }` with intra-zone thinning capped at `2,500` points per character.
- **Hardcore Close Calls (`PLAYER_REGEN_ENABLED`):** Logs `CLOSE_CALL` events cleanly on combat exit when health is `> 0` and `<= 15%` (`30s` cooldown), guarded by `HT.SafeCall` + `HT.IsSecretValue` with zero CLEU/FrameXML hooks and optional clean auto-screenshot for Hardcore heroes.
- **Commands & Export Support ([Core.lua](addon/HearthAndTrail/Core.lua), [Export.lua](addon/HearthAndTrail/Export.lua)):** Adds `/hat trails [on|off]`, `/hat closecalls [on|off]`, `Trail pts` status reporting, high-priority `CLOSE_CALL` export retention, sampled `400`-point breadcrumb export arrays, and retains the latest `100` trail points on `/hat prune-synced confirm`.
- **100% Free & Patch 12.0 Safe:** Verified in-game on WoW: Forever `1.60.1` (`G:\World of Warcraft\_forever_`) with zero paywalls, zero ads, and zero UI taint.

### Windows Sync Watcher (`v0.5.2`)
- **Bundled `Breadcrumbs.lua` & Shared Wave 4A Schemas:** Packages updated `HearthAndTrail` `v0.10.0` addon files and forwards optional `breadcrumbs[]` batches cleanly through `@hearth-and-trail/shared`.

### Web Companion & Database (`v0.10.0` — Migration `0012_wave4a_breadcrumbs`)
- **Database & RLS (`public.character_breadcrumbs`):** Adds `character_breadcrumbs` with unique `(character_id, recorded_at, map_id)` idempotent ingestion, RLS enabled (`24/24` public tables verified live), wrapped `(select auth.uid())`, and explicit `TO authenticated` / `TO anon` policies.
- **Server-Side Entitlement Gating:** Unlocks full road-traced breadcrumbs, Heatmap density layer, and `CLOSE_CALL` Survival Reel details for **Solo Pro** and paid **Journey Poster Keepsake** characters while returning count-only teasers for Free tier (never leaking locked payloads).
- **Interactive Atlas, Survival Reel, Poster SVG & Hall of the Fallen:** Adds Douglas-Peucker simplified Living Trail polylines and density Heatmap toggles on `AzerothMap`, the **Brushes with Death** Survival Reel card with **Survival Luck Index** (`1–100`), `"Close Calls"` Story Feed filter chip, Satori `<svg>` walked-trail rendering on Journey Posters, and close-call/luck badges on `/hall-of-the-fallen`.
- **Roster, Guilds & Navigation Polish:** Adds `/guilds` directory, consolidated 6-destination TopNav with accessible dropdowns (`Community`, `Sync`), Roster default sorting with Main pinning, separated character name/surname cards with Guild Museum badges, and pre-launch micro-fixes across `/guilds`, `/pricing`, `/compare`, `/import`, and `/sync`.

## [0.9.6] - 2026-12-24 (CurseForge Maintenance, Watcher Libs Fix & Architecture Polish)

### HearthAndTrail Addon (`v0.9.6` — Interface `16001`, Schema v2)
- **Modular Database Layer ([Database.lua](addon/HearthAndTrail/Database.lua), [HearthAndTrail.toc](addon/HearthAndTrail/HearthAndTrail.toc)):** Split `SavedVariables` initialization, character entry lookup, `/played` interpolation, sequence counters, and event appending out of `Core.lua` into `Database.lua` (loaded right after `Utils.lua`).
- **Consolidated Safe WoW Wrappers & Global Hygiene ([Utils.lua](addon/HearthAndTrail/Utils.lua), [Export.lua](addon/HearthAndTrail/Export.lua)):** Unified `CancelTimer`, `BuildZoneKey`, `GetPlayerLevelSafe`, `GetPlayerMoneySafe`, `GetItemInfoSafe`, and `GetItemLevelSafe`, extracted shared export telemetry copying in `Export.lua`, and switched invisible event frames to anonymous frames to minimize `_G` pollution.
- **Zero Breaking Changes:** Preserves `HearthAndTrailDB` Schema v2, `HT1:` `LibDeflate` + Base64 `/ht export` format, and 100% free Blizzard ToS compliance.

### Windows Sync Watcher (`v0.5.1`)
- **Recursive `Libs/` Packaging & Setup Wizard Fix ([build-watcher-release.ps1](scripts/build-watcher-release.ps1), [setup.ts](apps/sync-watcher/src/setup.ts)):** Recursively copies nested `Libs/LibStub` and `Libs/LibDeflate` folders into both the standalone release zip and user WoW AddOns directory so `/ht export` works immediately when installed via the Watcher.
- **Reliability & Tests:** Added `setup.test.ts` verifying nested `Libs/` installation, atomic file writes (`fs-utils.ts`), and shared schema types.

### Web Companion (`v0.9.6`)
- **Navigation Fix:** Widened `TopNav` and moved `Settings` into the account cluster to prevent clipping on desktop viewports.
- **DRY & Maintainability Refactors:** Consolidated API route helpers (`api-helpers.ts`, `schedule-hydration.ts`), Guild Museum officer RBAC, batched screenshot URL signing, Satori OG/Poster primitives, `SyncCenterClient` decomposition (with new `preview-builder.test.ts`), and `AzerothMap` pure marker/toolbar/HUD extraction.

## [0.9.5] - 2026-12-24 (Forever Chronicle — Phases 1–3 & Pre-Launch QA)

### HearthAndTrail Addon (`v0.9.5` — Interface `16001`, Schema v2)
- **Schema v2 & Non-Destructive Migration ([Migration.lua](addon/HearthAndTrail/Migration.lua), [Core.lua](addon/HearthAndTrail/Core.lua)):** Safely upgrades legacy `HearthAndTrailDB` v1 entries to Schema v2 without altering cloud `event_hash` fields, backfilling `visitedZones`, `killedBosses`, `realm`, `name`, `class`, `race`, and `guild`.
- **Vendored `LibStub` & `LibDeflate` + `/ht export` UI ([Export.lua](addon/HearthAndTrail/Export.lua), [ExportUI.lua](addon/HearthAndTrail/ExportUI.lua)):** Adds a movable, ESC-closable copy-paste modal producing `HT1:` Zlib + RFC 4648 Base64 Chronicle strings (excluding private Vault data).
- **Combat-Safe Clean Auto-Screenshot ([Screenshot.lua](addon/HearthAndTrail/Screenshot.lua)):** Uses `UIParent:SetAlpha(0)` / `SetAlpha(savedUiAlpha)` (avoiding `OnHide`/`OnShow` taint on ActionBars/EditMode), checks both `InCombatLockdown()` and `UnitAffectingCombat("player")`, registers `PLAYER_REGEN_DISABLED` immediate restore, and cancels pending timers cleanly on combat entry or logout.
- **Party Tagging & Non-CLEU Milestones ([Events.lua](addon/HearthAndTrail/Events.lua), [Utils.lua](addon/HearthAndTrail/Utils.lua)):** Adds `BOSS_KILL` (`ENCOUNTER_END`/`BOSS_KILL`), `PVP_KILL` (`PLAYER_PVP_KILLS_CHANGED`), `RARE_DROP`, `ZONE_FIRST`, `QUEST_MILESTONE`, `/ht` command alias, and `party[]` roster tagging without touching `COMBAT_LOG_EVENT_UNFILTERED`.

### Windows Sync Watcher (`v0.5.0`)
- **Deterministic `screenshotHint` Pairing:** Correlates auto-captured Blizzard screenshots by `screenshotHint` basename alongside existing timestamp matching.

### Web Companion & Database (`v0.9.5` — Migrations `0009`–`0011`)
- **Phase 1 — `/import` MVP:** Browser-safe `@hearth-and-trail/shared/export-codec` with 512 KB input and 4 MB zip-bomb guards, `/import`, `/api/import`, `/c/i/[import_id]` + OG cards, verified-owner precedence on `/c/[region]/[slug]`, and Level 1–60 timeline scrubber.
- **Phase 2 — Monetization & Keepsake Studio:** Stripe Checkout/Portal/Webhook for **Solo Pro** (`$5/mo`) & **Journey Poster Keepsake** (`$12` one-time), Free tier 20-screenshot cap (`402`) enforced on both sign & commit routes, custom Chronicle themes, `1200×1800` Journey Poster Studio (`/c/[region]/[slug]/poster`), and `/pricing`.
- **Phase 3 — Guild Museums & Discord Recaps:** Guild Event Merging deduplication engine (`±120s` anchored window, anti-chaining drift, deterministic tie-breakers, hyphenated roster matching, 4-hour raid-night album grouping), upgraded Guild Hall (`/g/[region]/[faction]/[guild_slug]` + collision-free 2-segment `/g/[region]/[guild]` resolver), Guild Museum Plan (`$12/mo`), and AES-256-GCM encrypted SSRF-guarded Discord raid-night recap webhooks with bounded `429` retry & `401`/`404` invalid-webhook handling.
- **Pre-Launch Security Hardening:** Strict `Origin` validation in `resolveAppOrigin`, atomic Stripe webhook idempotency with retry rollback and `payment_status` checks, multi-subscription isolation for Guild Museum vs. Solo Pro, shared `isGuildMuseumSubscriptionActive()` server gating, private Guild Hall exclusion from public directories, and sanitized poster download filenames.

## [0.9.0] - 2026-12-15 (Guild & Community Loop)

### HearthAndTrail Addon (`v0.4.1` — Interface `16001`)
- **Guild Capture ([Utils.lua](addon/HearthAndTrail/Utils.lua), [Core.lua](addon/HearthAndTrail/Core.lua), [Events.lua](addon/HearthAndTrail/Events.lua)):** Safely captures `GetGuildInfo("player")` via `HT.SafeCall` + `HT.SafeString` on login, reload, and `PLAYER_GUILD_UPDATE`, preserving guild metadata without touching restricted 12.0 APIs and displaying `<Guild>` in `/hat status`.

### Distribution & CI Polish
- **Live CurseForge Integration ([downloads.ts](apps/web/src/lib/downloads.ts)):** Added **Install via CurseForge** buttons and links pointing to `https://www.curseforge.com/wow/addons/hearth-and-trail` (Project `#1877080`) across `/sync`, `/settings`, public Chronicles, the home page showcase, and the site footer.
- **Automated Release & CI Pipelines ([.pkgmeta](.pkgmeta), [.github/workflows/release-curseforge.yml](.github/workflows/release-curseforge.yml)):** Moved `.pkgmeta` to repository root with `move-folders` for `BigWigsMods/packager@v2` monorepo uploads and pinned `packageManager: pnpm@12.29.0` in [package.json](package.json) + [pnpm-lock.yaml](pnpm-lock.yaml), verifying green runs across `CI Verification`, `Build & Publish Watcher + Addon Release`, and `Publish Addon to CurseForge` (`HearthAndTrail-v0.9.0-forever.zip`).

### Web Companion & Database (`v0.9.0` — Migration `0008_guild_and_community_privacy`)
- **Decoupled Privacy & Public Roster Handles (`/settings`, `/api/profile`, `/u/[handle]`):** Separated unlisted Chronicle sharing (`is_public`) from `allow_directory_listing`, `guild_opt_in`, and `leaderboard_opt_in`, added opt-in public account handles with custom bios, and gated homepage showcase, cohort benchmarks, and Hall of the Fallen community discovery behind explicit directory opt-in.
- **Realmless Guild Chronicles (`/g/[region]/[faction]/[guild_slug]`):** Hydrates guild names/ranks from both Addon `v0.4.1` and Battle.net Forever Armory `profile.guild`, presenting living member rosters, class composition, Guild Hall of the Fallen memorials, and shared guild milestones.
- **Moderated Public Leaderboards (`/leaderboards` & `/api/leaderboards/report`):** Ranked boards (Fastest 1–60, Fastest Pace 20+, Longest Hardcore Survival, Active Hardcore Streaks) gated on Battle.net ownership verification, Armory snapshot reconciliation, monotonic `/played` sanity checks, and community anomaly reporting.
- **Shareable Milestone Cards & Cache-Safe OG Metadata (`/api/og/milestone`):** Added level/HC survival/fallen memorial card downloads & copy links inside `StoryFeed` and `HardcoreMemorialCard`, enriched Chronicle metadata descriptions, and added deterministic `?v=` cache-busting + `Cache-Control` headers across OG routes.

## [0.8.0] - 2026-12-15 (Quest, Route & Progression Depth)

### Web Companion & Database (`v0.8.0` — Migration `0007_progression_benchmarks`)
- **Semantic Route & Dungeon Chapters ([route-chapters.ts](apps/web/src/lib/chronicle/route-chapters.ts) & [story-feed.tsx](apps/web/src/components/chronicle/story-feed.tsx)):** Grouped Chronicle events into open-world zone runs and dungeon visits with quest XP/copper reward pills, ding/death/loot/screenshot badges, `/played` duration chips, 1-click **"Locate"** Atlas focus, and a toggle to classic Level Brackets view.
- **`/played`-First Zone Dwell, Gold/Hour & Death Exposure ([analytics.ts](apps/web/src/lib/chronicle/analytics.ts) & [velocity-charts.tsx](apps/web/src/components/chronicle/velocity-charts.tsx)):** Upgraded zone breakdown from wall-clock gaps to `/played` deltas with explicit `/played` / `mixed` / `est.` source badges, added earned & net Gold/hour overall and by level bracket, and added Death Exposure metrics by zone and level bracket.
- **Privacy-Safe Cohort Benchmarks ([benchmarks.ts](apps/web/src/lib/chronicle/benchmarks.ts) & [benchmarks-loader.ts](apps/web/src/lib/chronicle/benchmarks-loader.ts)):** Computed `k`-anonymous (`n >= 5`) public-only class/ruleset leveling pace medians, zone lethality averages, and Hardcore survival percentiles surfaced across Velocity Charts, Chronicle Header, and `/hall-of-the-fallen`.
- **Comparator Presets & Normalization (`/compare` & `/api/compare/presets`):** Added owner-only `public.compare_presets` table + strict RLS (`0007`), `localStorage` persistence, Same Ruleset/Class normalization toggles, toggleable public cohort median overlays, `Fastest`/`Slowest Level` & `Gold/hr` ledger columns, and explicit sparse-`/played` sample-size notes.

## [0.7.0] - 2026-12-15 (Account-Data Hub / Owner-Only Account Vault)

### HearthAndTrail Addon (`v0.4.0` — Interface `16001`)
- **Account Vault Scanner ([Vault.lua](addon/HearthAndTrail/Vault.lua)):** Safely scans equipped bags (`C_Container`), bank tabs (strictly while bank frame is open, caching `HT.lastKnownBank` so non-bank sessions never wipe bank inventory), currencies (`C_CurrencyInfo`), primary/secondary professions, faction reputations, dungeon/raid lockouts (`GetNumSavedInstances`), and feature-detected mount/pet counts wrapped in `HT.SafeCall` + `HT.IsSecretValue`.
- **Event Hooks & `/hat vault`:** Added `BANKFRAME_OPENED`, `PLAYERBANKSLOTS_CHANGED`, `BANKFRAME_CLOSED`, login/logout vault capture, `/hat vault` manual scan command, and compact `Vault:` telemetry inside `/hat status`.

### Windows Sync Watcher (`v0.4.0`)
- **Private Vault Upload & Offline Retry Queue:** Automatically extracts `v0.4.0` `AccountVaultBatch` payloads ([sync-client.ts](apps/sync-watcher/src/sync-client.ts)) and uploads them to `POST /api/sync/vault` with offline queue fallback (`kind: "vault"` in [queue.ts](apps/sync-watcher/src/queue.ts)).

### Web Companion & Database (`v0.7.0` — Migration `0005_account_vault_owner_only`)
- **Strictly Owner-Only Vault Tables & RLS:** Added `character_inventory_snapshots`, `character_currencies`, `character_lockouts`, `character_account_professions`, and `character_reputations` with `TO authenticated` owner-only RLS policies (`(select auth.uid())`), zero `anon` access, and full coverage in `pnpm test:rls`.
- **Account Vault UI (`/vault`) & API (`/api/vault`, `/api/sync/vault`):** Added authenticated-only TopNav link and 5-tab Account Vault workspace (Alt Summary, Cross-Alt Item Search with Wowhead links, Duplicate Items & Shared Gear Finder, Bag & Bank Capacity Gap Alerts, and Currency/Profession Timelines & Reputations with Armory fallback).
- **Wowhead Forever Links:** Updated item and achievement links across Paper-Doll, Story Feed, Character Sheet, and Account Vault from `wowhead.com/classic` to `wowhead.com/forever`.
- **SSO Sign-In Providers (Battle.net, Google, Discord):** Added Battle.net SSO (`/api/auth/battlenet/login` + automatic BattleTag account linking + session minting via `0006_profiles_bnet_account_id`) alongside Supabase PKCE Google and Discord OAuth options on `/login`, hardened `/auth/callback`, and surfaced BattleTag display labels in the header bar.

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
