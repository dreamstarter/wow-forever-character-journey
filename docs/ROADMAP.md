# Phased Delivery Roadmap — Hearth and Trail

This roadmap breaks **Hearth and Trail** into five sequential phases—starting from repo scaffolding and in-game data capture, moving through a multi-user sync + Battle.net + Hardcore/public-sharing MVP, and concluding with background automation and deep combat analytics.

> **Current Status:** Phases 0–4, Post-Phase 4 Follow-Ups 1–2, **v0.3.0–v0.5.0**, **Milestone 0.5 Pre-Flight Guardrails**, **v0.6.0 Adoption & Sync Trust**, **v0.7.0 Account-Data Hub (Account Vault)**, Battle.net / Google / Discord SSO, **v0.8.0 Quest, Route & Progression Depth**, and **v0.9.0 Guild & Community Loop** are complete and live at `https://hearth-and-trail.vercel.app` (`web v0.9.0`, `addon v0.4.1`, `watcher v0.4.0`, DB schema `0008_guild_and_community_privacy`). Automated releases publish to GitHub Releases and **CurseForge** (`https://www.curseforge.com/wow/addons/hearth-and-trail`, Project `#1877080`).
>
> **Next Horizon (`v1.0.0`–`v1.1.0`):** Tracked in [COMPETITIVE_ROADMAP.md](./COMPETITIVE_ROADMAP.md) (derived from [COMPETITIVE_PLAN.md](./COMPETITIVE_PLAN.md) and audited against the codebase).

---

## 1. Delivery Principles

1. **Data Safety First:** Because WoW: Forever has experienced `SavedVariables` cold-start wipe bugs, idempotent append-only ingestion (`eventHash`) and fixture-tested Lua parsing are established *before* building UI polish.
2. **Vertical Slices Over Silos:** By the end of Phase 2, real characters played in WoW: Forever can sync end-to-end into Postgres and hydrate from Battle.net.
3. **Browser-First Sync, Daemon Later:** Shipping Browser File System Access (+ Drag-and-Drop fallback) in Phase 2 removes desktop installer friction for MVP; the Windows background watcher (`apps/sync-watcher`) layers cleanly onto the exact same API in Phase 4.

---

## 2. Phased Milestones & Exit Criteria

### Phase 0: Foundations & Decisions — ✅ Complete

**Goal:** Lock project decisions, initialize the `hearth-and-trail` monorepo, and provision external services.

* **Tasks:**
  * Confirm the four locked decisions in [BLUEPRINT.md](./BLUEPRINT.md#7-locked-product-decisions) (**Hearth and Trail**, multi-user with public read-only Chronicles, Hardcore emphasis, **Drizzle ORM**).
  * Initialize pnpm monorepo (`apps/web`, `packages/shared` as `@hearth-and-trail/shared`, `addon/HearthAndTrail`, `apps/sync-watcher`).
  * Scaffold Next.js (App Router, TypeScript, Tailwind CSS), Vitest, ESLint/Prettier, and Drizzle ORM (`drizzle-orm` + `drizzle-kit`).
  * Provision Supabase project (PostgreSQL, Auth, private `screenshots` Storage bucket).
  * Register Blizzard Developer Portal OAuth2 client (`client_credentials` + `authorization_code` redirect URI) and verify active `dynamic-forever-{region}` and `static-{build}-forever-{region}` namespaces.
* **Exit Criteria (Definition of Done):**
  * `pnpm dev` boots cleanly; `pnpm test` and `pnpm typecheck` run across workspace packages.
  * Supabase connection and Blizzard `client_credentials` token fetch succeed in local `.env.local`.

---

### Phase 1: In-Game Collector & Shared Lua Parser — ✅ Complete

**Goal:** Capture reliable in-game journey data and parse real `SavedVariables` deterministically.

* **Dependencies:** Phase 0 monorepo & shared package setup.
* **Tasks:**
  * Build `addon/HearthAndTrail` (`.toc`, `Core.lua`, `Events.lua`, `Snapshot.lua`, `Utils.lua`):
    * Defensive `HearthAndTrailDB` initialization and `{REGION}:{FirstName}-{Surname}` key normalization.
    * Hook `PLAYER_LOGIN`, `TIME_PLAYED_MSG`, `PLAYER_LEVEL_UP`, `ZONE_CHANGED_NEW_AREA`, `PLAYER_DEAD`, `QUEST_TURNED_IN`, `CHAT_MSG_LOOT`, `PLAYER_MONEY`, `PLAYER_EQUIPMENT_CHANGED`, `PLAYER_LOGOUT`.
    * Implement `GetInstanceInfo()` fallback when `C_Map.GetPlayerMapPosition()` returns `nil` inside dungeons/raids.
    * Guard `PLAYER_DEAD` killer capture against Forever combat lockdown restrictions (`pcall` / `"Unknown"` fallback), and for **Hardcore** characters auto-trigger `Screenshot()` and write a final `DEATH` snapshot.
    * Add `/hat status` and `/hat screenshot` slash commands + optional auto-`Screenshot()` toggle on level-ups.
  * Implement deterministic Lua `SavedVariables` lexer & AST parser in `@hearth-and-trail/shared` (`packages/shared/src/lua-parser/`).
  * Define Zod validation schemas (`HearthAndTrailDbSchema`, `SyncBatchSchema`) and canonical `eventHash` SHA-256 generator in `@hearth-and-trail/shared`.
* **Exit Criteria (Definition of Done):**
  * Addon loads cleanly in WoW: Forever without Lua errors across open world, combat, death, and instance entry, and writes valid `HearthAndTrail.lua`.
  * Parser unit tests pass against real captured `SavedVariables` fixtures (including empty tables, escaped strings, mixed arrays/maps, and cold-start partial files).

---

### Phase 2: Backend, Sync Bridge & Battle.net Hydration — ✅ Complete

**Goal:** Sync local `SavedVariables` + screenshots into Supabase and enrich characters via Battle.net Forever APIs.

* **Dependencies:** Phase 1 addon fixtures & `packages/shared` contracts.
* **Tasks:**
  * Write Drizzle schema and SQL migrations for `profiles`, `sync_tokens`, `characters` (including `share_id`, `bnet_verified_owner`, and Hardcore `hc_status` / `fallen_*` columns), `journey_events`, `character_snapshots`, `screenshots`, `sync_runs`, `static_items`, `static_maps`, `static_rulesets`.
  * Apply RLS policies (`(select auth.uid())`, `is_public` reads), canonical public slug unique partial index, and composite B-tree indexes.
  * Build idempotent ingest endpoints (`POST /api/sync/events`, `POST /api/sync/screenshots/sign`, `POST /api/sync/screenshots/commit`) and `GET /api/hall-of-the-fallen`.
  * Build Battle.net Forever API client (`apps/web/src/lib/battlenet/`):
    * Ruleset discovery (`dynamic-forever-{region}`).
    * Character profile, media, equipment, specs, professions, reputations, and achievements (`profile-forever-{region}`).
    * Version-pinned static item hydration (`static-{build}-forever-{region}`) populating `static_items` cache.
    * User OAuth2 account character discovery (`/profile/user/wow`) + setting `bnet_verified_owner = true`.
    * Graceful `< Level 10`, privacy `404`, and 20–40 min lag handling.
  * Build **Sync Center (`/sync`)**:
    * Browser File System Access API folder picker (`_forever_`) with IndexedDB handle persistence.
    * Multi-file Drag & Drop fallback for Firefox/Safari.
    * Screenshot timestamp correlation (`±5s`), client WebP resize/transcode, and signed upload.
* **Exit Criteria (Definition of Done):**
  * Syncing the same `HearthAndTrail.lua` twice inserts `0` duplicates.
  * Syncing an empty/wiped `HearthAndTrail.lua` preserves 100% of existing cloud records and warns the user.
  * Level 1–9 characters sync and display local snapshots without errors; Level 10+ characters hydrate renders, icons, and `item_level` tooltips from Blizzard API.
  * Hardcore `DEATH` events automatically transition `characters.hc_status` to `'fallen'`.

---

### Phase 3: Core Visualizations & MVP Release — ✅ Complete

**Goal:** Deliver the complete interactive Character Journey web experience.

* **Dependencies:** Phase 2 synced data & static caches.
* **Tasks:**
  * **Roster Hub (`/`):** Character cards with ruleset badges, Hardcore alive/fallen indicators, Hardcore filter pill, level, `/played`, last zone, quick share button, and Battle.net roster discovery.
  * **Public Read-Only Chronicles (`/c/[region]/[slug]` & `/c/s/[share_id]`):** Clean spectator mode hiding owner-only edit/sync controls, share link copy button, and canonical slug verification enforcement.
  * **Hardcore Emphasis & `/hall-of-the-fallen`:** Alive survival badges, **Final Moments Memorial Card** (death screenshot, killer attribution, final gear snapshot jump, glowing skull map beacon, owner epitaph), and the **Hall of the Fallen** gallery (`My Fallen` + `Community Memorials`).
  * **Milestone Story Feed & Lightbox:** Chapter-grouped chronological feed, event-type filters, inline item tooltips, editable journal notes, and full-screen WebP Screenshot Lightbox.
  * **Leveling & Gold Velocity Charts (`Recharts`):** Cumulative `/played` vs level curve, hours-per-level breakdown, and gold net-worth (`G / S / C`) curve with milestone callouts.
  * **Interactive Azeroth Map (`Leaflet.js`):** Eastern Kingdoms & Kalimdor tile layers (`L.CRS.Simple`), zone `0–100` to continent pixel calibration (`static_maps`), color-coded level-bracket polylines, custom pins (ding, death, loot, dungeon portal, screenshot), and layer toggles.
  * **The "Time Machine" Scrubber & 19-Slot Paper-Doll:** Sticky timeline slider (Level / Date / `/played` modes), Play/Pause replay, 19-slot equipment grid with upgrade diffs, talent summary, `< Level 10` portrait fallback, and live synchronization with the Map Beacon.
  * **Account & Privacy Settings (`/settings`):** Battle.net link status, `is_public` toggle per character, and `HearthAndTrail.zip` download.
* **Exit Criteria (Definition of Done):**
  * End-to-end journey works seamlessly for a real test character from Level 1 to 10+: addon capture -> Browser FSA sync -> Map path -> Story Feed + Screenshot Lightbox -> Time Machine scrub across gear upgrades.
  * Public read-only Chronicle URLs (`/c/[region]/[slug]` and `/c/s/[share_id]`) render cleanly when logged out while private characters remain inaccessible (verified via RLS tests).
  * Hardcore character death renders a complete Final Moments Memorial Card and appears in `/hall-of-the-fallen`.
  * All MVP pages pass responsive checks, keyboard navigation checks, and RLS isolation tests.

---

### Phase 4: Automation, Social Cards & Deep Analytics — ✅ Complete

**Goal:** Add zero-click Windows background syncing, rich social previews, multi-alt comparison, and combat log encounter analytics.

* **Dependencies:** Phase 3 MVP stable in production.
* **Tasks:**
  * **Windows Background Sync Watcher (`apps/sync-watcher`):** `chokidar` CLI daemon watching `SavedVariables` and `Screenshots/`, maintaining 10 rolling `.bak` local backups in `.hearth-and-trail-backups/`, authenticating with Personal Sync Tokens (`hat_sync_...`), and retrying offline batches.
  * **Dynamic Open Graph Social Cards (`next/og`):** Custom preview images when sharing public `/c/[region]/[slug]`, `/c/s/[share_id]`, or `/hall-of-the-fallen` memorial links on Discord/X.
  * **Multi-Alt Comparator (`/compare`):** Overlay leveling velocity, gold curves, and death rates across multiple characters.
  * **Local-Chunked Combat Log Analyzer (`WoWCombatLog.txt`):** Streaming Web Worker / client analyzer extracting boss encounter summaries, DPS/HPS timelines, and death recaps without uploading raw log files.
  * **Addon Maintenance (`v0.2.0`):** Added `/hat prune-synced [confirm]` preserving monotonic sequence IDs, fixed uncached item-link quality fallback, and auto-synced `apps/web/public/downloads/HearthAndTrail.zip` during `pnpm addon:package`.
* **Exit Criteria (Definition of Done):**
  * `apps/sync-watcher` dry-run verified on `G:\World of Warcraft\_forever_` (rolling `.bak` backups preserved against cold-start resets) and unit-tested for 5s debounce + offline retries.
  * Shared Discord/social previews display live character level, ruleset/fallen status, and render artwork cleanly in production.

---

### Post-Phase 4 Follow-Ups — ✅ Complete

#### Follow-Up 1: Standalone Windows Background Sync Watcher, Setup Wizard & GitHub Release — ✅ Complete

* **Goal:** Allow any player (no developer tooling, Git, or Node.js required) to run zero-click background syncing across custom WoW: Forever install paths and custom backup folders via a standalone GitHub Releases download.
* **Tasks:**
  * Support flexible `--wow-dir` / `--backup-dir` overrides, Windows Registry (`HKLM\...\World of Warcraft`) + drive `C:`–`Z:` auto-discovery, and persistent settings in `%APPDATA%\HearthAndTrail\config.json`.
  * Ship an interactive first-run Setup Wizard with a native Windows Folder Picker (`FolderBrowserDialog`), custom rolling backup location choice, one-click `/settings` browser launch for `hat_sync_...` token entry, bundled `HearthAndTrail` addon installation, and current-user Windows autostart (`HKCU\...\Run`).
  * Package standalone `HearthAndTrail-SyncWatcher.exe` (Node SEA) + bundled `HearthAndTrail` addon + `Configure-Watcher.bat` / `Install-Addon.bat` into `HearthAndTrail-SyncWatcher-win64.zip` via `scripts/build-watcher-release.ps1` and `.github/workflows/release-watcher.yml`, published on GitHub Releases and linked directly in `/settings` and `/sync`.
  * Validate a live Windows session using the packaged standalone executable against a custom WoW: Forever installation.

#### Follow-Up 2: Performance, Route-Handler Auth Testing & Hygiene Hardening (Auditor Pass) — ✅ Complete

* **Goal:** Eliminate SSR/middleware bottlenecks and harden API route-handler test coverage surfaced by the background quality audit.
* **Tasks:**
  * **Chronicle SSR & Bundle Optimization:** Deduplicate `generateMetadata` + page component loads via React `cache()` in `apps/web/src/lib/chronicle/load-chronicle.ts`, lazy-load `VelocityCharts` (`recharts`) with `next/dynamic`, and wire cursor/offset loading when `totalEvents > 1500`.
  * **Route-Handler & Tenant Isolation Tests:** Add Vitest route-handler tests for `/api/sync/*`, `/api/characters/[region]/[slug]`, `/api/events/[id]/note`, `/api/tokens`, `/api/compare`, and `/api/auth/battlenet/callback` covering `401`/`403`/`404` checks, revoked `hat_sync_` tokens, OAuth `state` mismatch rejection, and `409` slug conflict handling.
  * **Hot-Path Sync Latency & Middleware Trim:** Skip Supabase cookie session checks in `apps/web/src/middleware.ts` on `/api/health`, `/downloads/*`, and `Authorization: Bearer hat_sync_...` requests; schedule `hydrateStaticItems` off the `POST /api/sync/events` response path using Next.js `after()`.
  * **Seed & Workspace Docs Hygiene:** Align `static_rulesets` seed IDs in migrations with live US Forever IDs (`1=PvP, 2=Normal, 3=Roleplay, 15=Roleplay PvP`) and update `AGENTS.md` with Lua validation notes and active `apps/sync-watcher` status.

#### v0.3.0: Paper-Doll & Addon Capture Fixes — ✅ Complete

* **Goal:** Eliminate empty 19-slot Paper-Doll views caused by WoW `PLAYER_LOGOUT` teardown and enrich local addon snapshots/events for custom Forever items, talents, and quests.
* **Tasks:**
  * **Addon `v0.3.0` (`addon/HearthAndTrail`):** Cache `HT.lastKnownEquipment` on login/gear scans so `PLAYER_LOGOUT` client teardown never saves `equipment = {}`; capture in-game `name`, `quality`, and `itemLevel` alongside `itemId`/`enchantId` for custom Forever gear; support Patch 12.0 (`1.60.1`) `C_SpecializationInfo` / `C_ClassTalents` / `C_Traits` inspection with Classic fallback; record `questTitle` on `QUEST_TURN_IN`.
  * **Shared & UI Fallbacks:** Extend `EquipmentSlotSchema` and `TalentSummarySchema` in `@hearth-and-trail/shared`; default Time Machine to the newest populated gear snapshot; fall back to the nearest populated equipment snapshot and guard `LOGOUT` `0c` treasury glitches across `PaperDoll` and `TimeMachineDock`.

---

#### v0.4.0: Pre-Guild-Share Polish — ✅ Complete

* **Goal:** Surface rich Battle.net Forever character sheet data, clickable Wowhead links, a cleaner Milestone Story Feed, and a low-friction friend/guild onboarding CTA before broader guild sharing.
* **Tasks:**
  * **Character Sheet Panel & Wowhead Links:** Surfaced stored Battle.net `bnet_extras` and `stats` (**Specializations & Talents**, **Primary/Secondary Professions**, **Faction Reputations**, **Recent Forever Achievements**, **Average / Estimated Equipped Item Level**) in `CharacterSheetPanel` inside the `Paper-Doll & Sheet` tab, plus clickable Wowhead Classic links on equipped Paper-Doll tiles, Story Feed loot pills, and achievement links.
  * **Story Feed Cleanup & Friend/Guild Sharing CTA:** Suppressed `< 1g` `MONEY_DELTA` micro-deltas from `StoryFeed` by default (with a one-click `Show < 1g coin deltas` toggle while preserving every coin row in `VelocityCharts`), polished `questTitle` display, and added a subtle `PublicChronicleCta` card on public spectator views (`!isOwner`) linking directly to the standalone Windows Sync Watcher + Addon download.

#### v0.5.0: Visual Redesign & Beautification — ✅ Complete

* **Goal:** Elevate **Hearth and Trail** into an atmospheric *"Illuminated Azerothian Cartographer's Tome"* web experience based on our live Chrome visual audit ([VISUAL_POLISH_PLAN_V05.md](./VISUAL_POLISH_PLAN_V05.md)).
* **Tasks:**
  * **Batch A (Foundation & Global Chrome):** Added layered hearth/slate radial glows and coordinate dot grid (`globals.css`), `.hat-btn-gold` primary CTA tokens, `<CornerBrackets />` and `<SectionDivider />` ornamental primitives (`ornaments.tsx`), active route underline indicator (`TopNavLinks`), and a 3-column `SiteFooter` with compass watermark and Blizzard disclaimer.
  * **Batch B (Landing Hub, Cards & Chronicle Header):** Built the 2-column atmospheric `/` hero with a `<CornerBrackets />`-framed live Featured Chronicle card, single-row gold CTA hierarchy, signed-out Roman numeral `I — II — III` quick-start strip & 4-card feature bento, single-line `truncate` roster names with `2px` class/Hardcore top accent bars and telemetry pills, and ambient radial portrait lighting in `ChronicleHeader`.
  * **Batch C (Map HUD, Time Machine & Paper-Doll):** Consolidated `AzerothMap` into a single slim top bar with a floating frosted-glass layer HUD overlay, warm archival zoom framing eliminating side pillarboxes, condensed `TimeMachineDock` onto a single slim desktop strip, added `<CornerBrackets />` + pedestal backlight + quality hover glow to `PaperDoll`, and added `findPreviousPopulatedEquipmentSnapshot()` to skip empty teardown snapshots during diff computation.

### Post-v0.5.0: Competitive Companion Roadmap (`v0.6.0`–`v1.1.0`) — 🚧 In Progress (`v0.6.0`–`v0.9.0` Complete)

See **[COMPETITIVE_ROADMAP.md](./COMPETITIVE_ROADMAP.md)** for the full codebase overlap audit, pre-flight guardrails, RLS/WoW 1.60.1 constraints, and release exit criteria derived from [COMPETITIVE_PLAN.md](./COMPETITIVE_PLAN.md):

1. **`v0.6.0` — Adoption & Sync Trust — ✅ Complete:** 5-minute guided web setup flow, all 7 Sync Center diagnostic states, `.bak` preview/restore UX + `--restore-latest`, prominent warning-first empty/partial SV states, and enriched `/hat status` signals (`v0.3.1` addon).
2. **`v0.7.0` — Account-Data Hub (Account Vault) — ✅ Complete:** Strictly owner-only inventory/bank/currency/lockout/profession/reputation tables (`0005_account_vault_owner_only.sql`) + live RLS isolation tests, addon `v0.4.0` capture (`Vault.lua`, `/hat vault`), watcher `v0.4.0` vault sync, Wowhead Forever links, multi-alt `/vault` UI, and Battle.net/Google/Discord SSO (`0006_profiles_bnet_account_id.sql`).
3. **`v0.8.0` — Quest, Route & Progression Depth — ✅ Complete:** Semantic zone/dungeon route chapters with quest reward pills & Atlas **Locate**, `/played`-first zone dwell time, Gold/hr curves, zone & level death exposure, `k`-anonymous (`n >= 5`) public cohort benchmarks & Hardcore survival percentiles, and owner-only `/compare` presets (`0007_progression_benchmarks.sql`) + data-quality notes.
4. **`v0.9.0` — Guild & Community Loop — ✅ Complete:** Decoupled directory/guild/leaderboard privacy controls (`0008_guild_and_community_privacy.sql`), Addon `v0.4.1` guild capture, realmless Guild Chronicles (`/g/[region]/[faction]/[guild_slug]`), public player rosters (`/u/[handle]`), moderated opt-in `/leaderboards`, milestone-specific `/api/og/milestone` cards with cache-busting, and live CurseForge publishing (`#1877080`).
5. **`v1.0.0` — Combat-Log Integration:** Chronicle-linked local `WoWCombatLog.txt` analysis (zones, deaths, closest gear snapshot, correlated screenshots), dungeon vs. raid grouping, non-encounter wipe detection, and DPS/HPS confidence guards.
6. **`v1.1.0` — Distribution & Compatibility Operations:** Single-source compatibility matrix (`/api/health` + client warnings), PR CI + real Postgres RLS tests, Battle.net static namespace fallback, CurseForge storefront polish, and the 6-target release smoke suite.

---

## 3. Risk Register & Mitigations

| Risk | Severity | Likelihood | Mitigation |
| :--- | :--- | :--- | :--- |
| **WoW: Forever `SavedVariables` cold-start wipe bug** | High | Medium | Backend ingestion is strictly append-only (`ON CONFLICT DO NOTHING`); UI warns on 0-event files without deleting cloud rows; Phase 4 `sync-watcher` keeps 10 rolling `.bak` copies locally. |
| **Forever combat lockdown restricts `PLAYER_DEAD` killer or unit calls** | Medium | High | Wrap sensitive Lua calls in `pcall` / secret-value checks; degrade gracefully to `killerName = "Unknown"` rather than throwing Lua errors in combat. |
| **Version-pinned `static-{build}-forever-{region}` namespace changes on game patch** | Medium | High | Externalize active static namespace per region via env/config, cache resolved items permanently in `static_items`, and fail gracefully to item IDs/names if a new build string needs updating. |
| **Battle.net `404` on `< Level 10` or privacy-restricted accounts + 20–40 min lag** | Medium | High | Capture gear/talent/gold snapshots directly in Lua from Level 1; treat Blizzard API as an asynchronous enrichment layer with clear diagnostic badges instead of error screens. |
| **Leaflet zone `0–100` to continent pixel calibration drift** | Medium | Medium | Centralize bounding rects in `packages/shared/src/coords` and `static_maps`; calibrate against known landmark coordinates (e.g., Stormwind Gates, Crossroads, Booty Bay) with automated unit tests. |
| **Long-lived `SavedVariables` file grows too large (`> 10 MB`)** | Low | Medium | Throttle `PLAYER_MONEY` and `ZONE_CHANGED_NEW_AREA`; `/hat prune-synced [confirm]` (shipped in addon `v0.2.0`) trims local buffers while preserving monotonic sequence IDs; `scripts/install-addon.ps1 -Zip` auto-syncs `dist/` and `apps/web/public/downloads/`. |

---

## 4. Testing & Verification Matrix

| Layer | Tooling | What Is Verified | Gate |
| :--- | :--- | :--- | :--- |
| **Lua Parser, Hashing & Coords (`@hearth-and-trail/shared`)** | Vitest | Tokenizer/AST on real `SavedVariables` edge cases, deterministic `eventHash`, zone `0–100` -> continent pixel transforms. | Phase 1 & every PR |
| **API & Database (`apps/web`)** | Vitest + Local/Staging Supabase | Idempotent duplicate syncs, empty-file non-destructive guard, Hardcore `hc_status` transition, Zod rejection of malformed payloads, `static_items` caching. | Phase 2 & every PR |
| **Security & RLS Isolation** | SQL / Integration tests | User A cannot read/modify User B's private characters, events, or screenshots; anonymous users can only read `is_public = true` characters (`/c/[region]/[slug]`, `/c/s/[share_id]`, and `/hall-of-the-fallen`). | Phase 2 & Phase 3 |
| **UI & Interactive Flows** | Playwright E2E | Drag-and-drop sync flow, Map pin rendering & layer toggles, Time Machine scrub updating Paper-Doll + Map Beacon, Screenshot Lightbox, `< Level 10` fallback state, public read-only Chronicle mode, Hardcore Memorial Card. | Phase 3 & Pre-release |
