# Hearth and Trail — Phase 4 Telemetry & Monetization Roadmap

## 1. Strategic Context

**Objective:** Evolve **Hearth and Trail** (`HearthAndTrail` WoW: Forever `1.60.1` / Patch 12.0 Lua addon + Next.js companion web platform) with 20 new in-game telemetry capabilities architected around a high-converting SaaS freemium funnel.

The core product thesis is unchanged: players install one lightweight, zero-UI addon that quietly records their entire Azeroth story, while the companion web platform converts that raw history into visual keepsakes, analytics dashboards, social graphs, and guild-officer utility.

### Non-Negotiable Guardrails

1. **Blizzard ToS Compliance (100% Free Addon)**
   - The in-game Lua addon captures **all 20 telemetry signals equally for every player**.
   - Zero paywalls, zero "Pro" feature flags, zero ads, zero donation nags, and zero payment URLs inside `addon/HearthAndTrail/`.
   - All packaging, storage scaling, analytics, exports, and guild portals live exclusively on the web platform.

2. **WoW: Forever `1.60.1` (Patch 12.0) Runtime Safety**
   - **Never** register `COMBAT_LOG_EVENT_UNFILTERED` or call `CombatLogGetCurrentEventInfo()`.
   - **Never** hook or overwrite Blizzard FrameXML globals (e.g., `ChatFrame_DisplayTimePlayed`).
   - Wrap all Classic/12.0 API calls in `HT.SafeCall` and guard return values with `HT.IsSecretValue`, `HT.SafeNumber`, and `HT.SafeString`.
   - Enforce bounded `SavedVariables` memory footprints using quantization, deduplication, and ring-buffer caps so `/hat export` stays fast and login/reload never hitches.

3. **Server-Side Entitlement Gating**
   - Enforce `Free`, `Solo Pro`, `Guild Museum`, and `Journey Poster Keepsake` access strictly on the server via Drizzle ORM and Supabase (`profiles.plan_tier`, `guild_museums.plan_tier`, `poster_entitlements`).
   - Never trust client-supplied tier flags or hide locked data behind CSS alone; API routes and Server Components must slice/omit gated fields before serialization.

4. **Freemium Conversion Rule**
   - **Free (Viral Acquisition):** Give away *storytelling and social bragging rights* so every shared `/c/[region]/[slug]` link feels rich and drives organic traffic.
   - **Freemium (Contextual Upgrade Triggers):** Show personalized teasers (e.g., Top 3 of N, current state without history) so players feel immediate ownership before hitting the paywall.
   - **Paid (Retention & Utility):** Monetize *historical depth, financial/combat analytics, high-resolution visual exports, and guild-officer management tools*.

---

## 2. Complete 20-Feature Tier & Monetization Matrix

### Portfolio Distribution

- **Top 5 Highest-Conversion Bundle (7 features):** `#1`, `#5`, `#6`, `#10`, `#12`, `#14`, `#15` — shipped first across **Waves 4A–4C**
- **Free Storytelling & Viral Hooks (5 features):** `#2`, `#9`, `#11`, `#19`, `#20` — shipped in **Wave 4D**
- **Freemium Conversion Triggers (4 features):** `#3`, `#7`, `#16`, `#18` — shipped in **Wave 4E**
- **Paid Power-User & Guild Exclusives (4 features):** `#4`, `#8`, `#13`, `#17` — shipped in **Wave 4F** *(with `#13` pulled forward into Wave 4C to ship as one cohesive Finance Suite alongside `#12`)*

### Full Feature Matrix (`#1`–`#20`)

| # | Feature | Category | Tier Placement | Free Experience | Paid Unlock (Pro / Guild / Keepsake) | Primary KPI Lever | Target Wave |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **#1** | **Distance-Gated Movement Breadcrumbs** | Exploration | Top 5 Bundle · **Paid** | Milestone-pin map route (`LEVEL_UP`, `ZONE_FIRST`, `BOSS_KILL`, `DEATH`) | **Solo Pro / Keepsake:** Full road-traced trail overlay, animated playback, and "Where I Spent My Life" heatmap | Keepsake conversion & Solo Pro upgrade | **4A** |
| **#2** | **Hearthstone "Chapters of Home" & Flight Path Log** | Exploration | **Free** *(with Pro map layer)* | Full "Homes of Your Journey" timeline ribbon (inn bind sequence & dates) | **Solo Pro / Keepsake:** Interactive flight-path arcs, total Azeroth air-miles, and flight count badges | Viral share rate & Chronicle nostalgia | **4D** |
| **#3** | **Per-Zone & Capital City Time-Budget** | Exploration | **Freemium** | Top 3 zones by `/played` with percentage bars | **Solo Pro:** Complete zone/capital/instance breakdown + shareable "Level-60 / Year-in-Review Wrapped" card | Free → Solo Pro conversion | **4E** |
| **#4** | **Quest Lifecycle & Abandonment Telemetry** | Progression | **Paid** | Total quests completed count | **Solo Pro:** Accept-to-completion durations, speed-leveling pace, zone lore completion %, and "Abandoned Quest Graveyard" | Solo Pro retention (completionists) | **4F** |
| **#5** | **Boss Wipe & Pull-Count Telemetry** | Combat / Raid | Top 5 Bundle · **Paid** | First-kill event & timestamp only | **Guild Museum & Solo Pro:** Pull counts, wipe logs, fight durations, progression curves, kill-time PBs, enhanced Discord recaps | Guild Museum conversion & retention | **4B** |
| **#6** | **Dungeon & Raid Clear-Time Splits** | Combat / Raid | Top 5 Bundle · **Paid** | Dungeon completion badge on timeline | **Solo Pro & Guild Museum:** Boss-by-boss split tables, deathless-run badges, and week-over-week farm-speed trends | Guild Museum retention & raid-night habit | **4B** |
| **#7** | **Full Talent Build Snapshots & Respec History** | Progression | **Freemium** | Current spec + 1-click copyable Patch 12.0 build string | **Solo Pro:** Full 1→60 respec timeline, node-by-node diffs per level/boss kill, and lifetime gold spent respecing | Free → Solo Pro conversion | **4E** |
| **#8** | **Derived Character Stat Curve** | Progression | **Paid** | Current equipped stats & iLvl snapshot | **Solo Pro:** Historical 1→60 power curves (HP, Spell Power, Crit %, Armor, AP) + multi-alt `/compare` overlays | Solo Pro retention (optimizers) | **4F** |
| **#9** | **Iconic Spell & Weapon Skill Milestones** | Progression | **Free** | Auto-stamped timeline entries (Riding, iconic spells, weapon skill 100/200/300) | **Keepsake:** Optional milestone callout pins on downloadable Journey Posters | Viral share rate & early-game richness | **4D** |
| **#10** | **Hardcore "Brushes with Death" (Close Calls)** | Hardcore | Top 5 Bundle · **Paid** | Count teaser ("X close calls recorded") on HC badge | **Solo Pro / Keepsake / Hall of the Fallen:** Full Close Call reel with HP %, zone, last target, screenshots, and Survival Luck Index | Hardcore viral growth & Solo Pro conversion | **4A** |
| **#11** | **Corpse Run, Ghost Time & Nemesis Ledger** | Mortality | **Free** *(with Pro heatmap)* | Top Nemesis headline & total ghost-time counter on profile | **Solo Pro:** Full mob/zone mortality breakdown, corpse-run distance stats, and Azeroth Skull Heatmap | Shareability & humor-driven traffic | **4D** |
| **#12** | **Categorized Gold Cashflow Ledger** | Economy | Top 5 Bundle · **Paid** | Net copper balance & single sparkline | **Solo Pro:** Categorized income/sink Sankey (vendors, repairs, AH, mail, trade, trainers), Gold/hr by zone, cross-alt wealth dashboard | Solo Pro DAU / weekly check-in retention | **4C** |
| **#13** | **Auction House Flip & Consumable Spend Tracker** | Economy | **Paid** *(bundled with #12)* | Recent total AH activity count only | **Solo Pro:** Flip P/L ledger, biggest single sale, and "Cost of Raiding" consumable burn breakdown | Solo Pro ARPU & finance-user stickiness | **4C** |
| **#14** | **Known Profession Recipes & Masterwork Crafts** | Economy / Guild | Top 5 Bundle · **Paid** | Personal profession skill bars (existing Vault feature) | **Guild Museum:** Searchable Guild Crafter Directory (`<Guild>` recipe index) · **Solo Pro:** Masterwork Rare/Epic craft shelf | Guild Museum officer utility & retention | **4B** |
| **#15** | **Reputation Velocity & Raid Attunement Matrix** | Guild / Progression | Top 5 Bundle · **Paid** | Current standing bars (existing Vault feature) | **Solo Pro:** Reputation velocity & Exalted ETA · **Guild Museum:** Roster-wide raid attunement readiness grid | Guild Museum conversion & weekly usage | **4B** |
| **#16** | **Fellowship Companion Graph** | Social | **Freemium** | Top 3 most-grouped allies with clickable links to their Chronicles | **Solo Pro:** Full interactive network graph, shared dungeon/boss counts, duo stats, and level-together streaks | Viral cross-Chronicle loop + Pro upgrades | **4E** |
| **#17** | **Guild Roster Pulse & Rank Promotion History** | Guild | **Paid** | Current guild badge & roster count | **Guild Museum:** Member tenure cards, promotion timelines, peak-online curves, level-60 guild feed, weekly Discord digest | Guild Museum annual/monthly retention | **4F** |
| **#18** | **Battleground Match & World PvP War Record** | PvP | **Freemium** | Lifetime HKs & overall BG W/L badge | **Solo Pro:** Per-BG splits (WSG/AB/AV), K/D curves, honor climb timeline, and World PvP hotspot overlays | PvP segment Free → Solo Pro conversion | **4E** |
| **#19** | **1v1 Duel & Rivalry Ledger** | PvP / Social | **Free** *(with Pro matchups)* | Total duel W/L & longest win-streak badge | **Solo Pro:** Class-by-class matchup win rates · **Guild Museum:** In-guild Duelist Leaderboard | Social bragging rights & Guild engagement | **4D** |
| **#20** | **Timestamped Mount, Pet & Title Trophy Case** | Collections | **Free** *(with Pro rarity)* | Searchable personal list of earned mounts, pets, and titles with acquisition zone/date | **Solo Pro / Keepsake:** Platform-wide rarity percentiles and selectable Trophy Badges on Journey Posters | Profile pride & Keepsake attachment | **4D** |

---

## 3. Wave-by-Wave SaaS Execution Plan

### Sequencing Overview

| Wave | Theme | Features | Primary Business Goal | Effort | Target Addon Release | Dependencies |
| :---: | :--- | :--- | :--- | :---: | :---: | :--- |
| **4A** | Living Trails & Hardcore Drama | `#1`, `#10` | Immediate visual wow factor for Journey Posters & viral HC hooks | **M** | `v0.10.0` | Existing map & screenshot pipelines |
| **4B** | Raid Progression & Guild Utility Suite | `#5`, `#6`, `#14`, `#15` | Make Guild Museum indispensable for raid leaders & officers | **L** | `v0.11.0` | Existing Guild Hall merging & Discord webhooks |
| **4C** | Azeroth Personal Finance Suite | `#12`, `#13` | Build a daily/weekly Solo Pro dashboard habit (churn reduction) | **M** | `v0.12.0` | `MONEY_DELTA` & `Vault.lua` foundations |
| **4D** | Viral Free Chronicle Polish & Trophy Shelf | `#2`, `#9`, `#11`, `#19`, `#20` | Boost top-of-funnel organic sharing on public `/c/` links | **M** | `v0.13.0` | Existing Chronicle timeline & Vault collections |
| **4E** | Freemium Upgrade Triggers & Social Graph | `#3`, `#7`, `#16`, `#18` | Convert engaged Free users with personalized teaser cards | **L** | `v0.14.0` | Entitlement gate helpers + existing character slugs |
| **4F** | Power-User Analytics & Living Guild History | `#4`, `#8`, `#17` | Maximize long-term LTV for min-maxers, completionists & guilds | **M** | `v0.15.0` | Waves 4B & 4E data foundations |

> **PM Sequencing Rationale:** Waves `4A`–`4C` ship the entire **Top 5 Highest-Conversion Bundle** (plus `#13` pulled forward into `4C` so gold cashflow and AH/consumables launch as one coherent "Azeroth Finance Suite" marketing story). Wave `4D` widens the top of the funnel with rich Free storytelling before `4E` places high-intent freemium upgrade triggers directly inside those growing pages. Wave `4F` closes out deep-LTV retention features once core acquisition and conversion loops are instrumented and measured.

---

### Wave 4A — Living Trails & Hardcore Drama (`#1`, `#10`)

**Business Objective & Why Now:** Movement trails and Hardcore near-death moments deliver the highest visual differentiation per line of Lua. Launching them first immediately upgrades the perceived value of **Journey Posters**, **Solo Pro**, and `/hall-of-the-fallen` right after the `v0.9.6` CurseForge release.

**Included Features:** `#1` Distance-Gated Movement Breadcrumbs, `#10` Hardcore "Brushes with Death" (Close Calls)

#### Track 1: In-Game Addon (`addon/HearthAndTrail/`)
- [x] Create `addon/HearthAndTrail/Breadcrumbs.lua` (register in `HearthAndTrail.toc` between `Vault.lua` and `Events.lua`).
- [x] Sample `C_Map.GetPlayerMapPosition` on a lightweight `45s` `C_Timer.NewTicker` (paused in combat via `InCombatLockdown()` and skipped inside restricted/secret instances).
- [x] Gate inserts by minimum Euclidean distance (`~80 yds` / zone-normalized delta) and quantize `(x, y)` to 4 decimals (`0.0001`).
- [x] Add a rolling ring-buffer cap (e.g., `2,500` breadcrumb points per character, compacting oldest intra-zone points first) inside `entry.breadcrumbs` in `Database.lua`.
- [x] In `Events.lua`, register `PLAYER_REGEN_ENABLED` (combat exit, when `"player"` health is safe to read under Patch 12.0).
- [x] Guard `UnitHealth("player")` / `UnitHealthMax("player")` with `HT.SafeCall` + `HT.IsSecretValue`; when `isHardcore == true` (or optional general setting `trackCloseCalls ~= false`) and `hpPct > 0 and hpPct <= 15`, emit a `CLOSE_CALL` event with `hpPct`, `hp`, `maxHp`, `zone`, `subzone`, last hostile target (`UnitName("target")` safe read), and optional clean auto-screenshot (`30s` cooldown).

#### Track 2: Shared Contracts (`packages/shared/`)
- [x] Extend `@hearth-and-trail/shared/lua-parser` to parse optional `entry.breadcrumbs` compact arrays (`[mapId, x, y, ts, level]`) without breaking legacy v2 SavedVariables.
- [x] Add `CLOSE_CALL` to the canonical event enum in `@hearth-and-trail/shared/canonical` and `packages/shared/src/schemas/sync.ts` (`@hearth-and-trail/shared/vault`).
- [x] Add a pure Douglas-Peucker trail-simplification helper in `@hearth-and-trail/shared/coords` so Leaflet and Satori Journey Posters share identical path rendering.
- [x] Add unit tests covering breadcrumb quantization, ring-buffer decoding, and `CLOSE_CALL` event validation.

#### Track 3: Database, RLS & API (`apps/web/src/db/`, `apps/web/src/app/api/`)
- [x] Add `character_breadcrumbs` table in `apps/web/src/db/schema.ts` (keyed by `character_id`, `map_id`, `recorded_at`, `x`, `y`, `level`, unique `(character_id, recorded_at, map_id)` for idempotent upsert).
- [x] Enable RLS on `character_breadcrumbs`: explicit `TO authenticated` owner read/write using `(select auth.uid())`, and `TO anon` read only when linked character `is_public = true`.
- [x] Update sync ingestion pipeline (`/api/sync/events`, `/api/import`) to bulk-insert breadcrumbs cleanly with `ON CONFLICT DO NOTHING` and persist `CLOSE_CALL` events.
- [x] Enforce server-side tier gating on Chronicle/poster API responses: return summary `closeCallCount` & simplified milestone route for Free; return full `breadcrumbs[]` and `closeCalls[]` for Solo Pro / Keepsake-entitled requests.

#### Track 4: Web UI, Tier Gating & Growth Hooks (`apps/web/`)
- [x] Add a **Breadcrumb Trail** polyline & heatmap toggle in `map-layer-hud.tsx` / `azeroth-map.tsx` with a locked-preview blur state for Free users ("Unlock full road-traced trail with Solo Pro").
- [x] Render the road-traced route directly in `render-poster.tsx` for Journey Poster Keepsakes (both preview watermarked and paid HD exports).
- [x] Build the **"Brushes with Death" Survival Reel** component on Hardcore Chronicles and a **Survival Luck Index** badge on `/hall-of-the-fallen`.
- [x] Free tier shows the teaser pill (*"Survived 7 close calls — unlock your Survival Reel"*); Solo Pro renders full cards + screenshots + map jump links.

#### Track 5: QA, Release & Success Metrics
- [ ] Verify Patch 12.0 combat safety in `G:\World of Warcraft\_forever_` (zero taint/blocked-action popups on login, combat exit, and `/reload`).
- [ ] Benchmark `HearthAndTrail.lua` growth after 2 hours of movement (target `< 120 KB` uncompressed per 2,500 breadcrumbs).
- [ ] Run full pre-release gate (`typecheck`, `test`, `lint`, `build`, `addon:package`, `watcher:package`, `test:rls`, `luac -p`) and tag `v0.10.0`.
- [ ] **SaaS KPIs:**
  - Keepsake checkout conversion rate from poster preview views (target `+25%` vs. baseline).
  - Hardcore Chronicle share clicks per active HC user.
  - Free → Solo Pro click-through rate on the Breadcrumb / Close Call teaser pills.

---

### Wave 4B — Raid Progression & Guild Utility Suite (`#5`, `#6`, `#14`, `#15`)

**Business Objective & Why Now:** Solo players churn when they hit level cap; guilds pay every month when Hearth and Trail becomes operational infrastructure. This wave turns **Guild Museum** from a gallery into an officer cockpit (progression history + crafter directory + attunement tracker).

**Included Features:** `#5` Boss Wipe & Pull-Count Telemetry, `#6` Dungeon & Raid Clear-Time Splits, `#14` Known Profession Recipes & Masterwork Crafts, `#15` Reputation Velocity & Raid Attunement Matrix

#### Track 1: In-Game Addon (`addon/HearthAndTrail/`)
- [ ] In `Events.lua`, register `ENCOUNTER_START` (cache start uptime, `encounterId`, `encounterName`, `difficultyId`, `groupSize`, `party`) and update `OnEncounterEnd` to record **both** kills (`success == 1`) and wipes (`success == 0`) with `durationSeconds` and monotonic `pullIndex` per night/instance reset.
- [ ] Emit `INSTANCE_RUN_START` and `INSTANCE_RUN_END` markers (tracking entry/exit timestamps, death count during run, and boss split timestamps per active `instanceId`).
- [ ] Extend `Vault.lua` to scan known recipes safely when the profession frame opens (`TRADE_SKILL_SHOW` / `C_TradeSkillUI` with Classic fallback), storing compact `{ recipeId, itemId, name, profession, category }` arrays capped against bloat.
- [ ] Log `CRAFT_MASTERWORK` events when `CHAT_MSG_LOOT` matches a player-created Rare/Epic (`quality >= 3`) immediately after a craft event window.
- [ ] Track discrete `UPDATE_FACTION` deltas and standing rank-ups (`REPUTATION_RANK_UP` events) plus attunement completion flags via quest completion checks (`C_QuestLog.IsQuestFlaggedCompleted` on a curated Classic/Forever attunement ID list in a data table).

#### Track 2: Shared Contracts (`packages/shared/`)
- [ ] Add `BOSS_WIPE`, `INSTANCE_SPLIT`, `CRAFT_MASTERWORK`, and `REPUTATION_RANK_UP` event schemas to `@hearth-and-trail/shared/canonical` and `@hearth-and-trail/shared/vault`.
- [ ] Add compact `recipes[]` and `attunements[]` arrays to the Vault payload schema with strict backwards compatibility for v0.9–v0.10 uploads.
- [ ] Extend the Guild Event deduplication engine with a `mergeEncounterAttempts` helper matching `(region, faction, guildName, encounterId, startedAt ± 60s)` across overlapping party rosters.
- [ ] Add unit tests for out-of-order wipe uploads, split duration math, recipe deduplication, and attunement flag merging.

#### Track 3: Database, RLS & API (`apps/web/src/db/`, `apps/web/src/app/api/`)
- [ ] Add `encounter_attempts`, `instance_runs`, `character_recipes`, `reputation_snapshots`, and `character_attunements` tables in `apps/web/src/db/schema.ts`.
- [ ] Enable RLS on every new table using `(select auth.uid())` and explicit `TO authenticated` / `TO anon` policies; scope guild directory reads to verified guild membership or public Guild Museums.
- [ ] Add guild-level server-side aggregations (gated by `guild_museums.plan_tier = 'guild_museum'`):
  - `/api/guilds/[region]/[faction]/[guild_slug]/progression` (pull curves, kill-time PBs, farm speed)
  - `/api/guilds/[region]/[faction]/[guild_slug]/crafters` (searchable recipe index)
  - `/api/guilds/[region]/[faction]/[guild_slug]/attunements` (readiness matrix)
- [ ] Enhance the Discord raid-night webhook payload with wipe counts, fastest kill PBs, and run clear time while preserving existing 429 rate-limit handling.

#### Track 4: Web UI, Tier Gating & Growth Hooks (`apps/web/`)
- [ ] Build **Progression Curves & Split Tables** tab on Guild Halls (`/g/[region]/[faction]/[guild_slug]`) and personal dungeon cards on Solo Pro Chronicles.
- [ ] Build the searchable **Guild Crafter Directory** (*"Who can craft Crusader / Flasks?"*) with profession filters, quality badges, and online/last-synced indicators.
- [ ] Build the **Guild Attunement & Readiness Matrix** (color-coded grid across Onyxia / MC / BWL / Forever raids) plus **Exalted ETA** calculators on Solo Pro Vault reputation bars.
- [ ] Show read-only preview counts on unclaimed/Free Guild Halls (*"42 shared raid recipes & 3 boss progression logs synced — Upgrade to Guild Museum"*).

#### Track 5: QA, Release & Success Metrics
- [ ] Test `TRADE_SKILL_SHOW` scanning in-game for zero frame hitching on professions with `300+` recipes.
- [ ] Validate multi-player raid wipe deduplication with fixture tests simulating 5 guildmates uploading out of order.
- [ ] Run full pre-release gate and tag `v0.11.0`.
- [ ] **SaaS KPIs:**
  - Guild Museum conversion rate among guilds with `>= 3` synced characters.
  - Monthly active Guild Officers viewing Crafters or Attunements tabs.
  - 90-day Guild Museum subscription retention rate.

---

### Wave 4C — Azeroth Personal Finance Suite (`#12`, `#13`)

**Business Objective & Why Now:** Pairing `#12` (Categorized Gold Cashflow) with `#13` (AH Flips & Consumable Spend) creates a cohesive **"Azeroth Finance Suite"** that gives Solo Pro subscribers a compelling reason to sync and check their web dashboard multiple times per week.

**Included Features:** `#12` Categorized Gold Cashflow Ledger, `#13` Auction House Flip & Consumable Spend Tracker

#### Track 1: In-Game Addon (`addon/HearthAndTrail/`)
- [ ] Add a lightweight context state machine in `Events.lua` (or `Economy.lua`, loaded before `Events.lua` in `.toc`) tracking open UI frames via pairs of safe events:
  - `MERCHANT_SHOW` / `MERCHANT_CLOSED` (`vendor` / `repair`)
  - `AUCTION_HOUSE_SHOW` / `AUCTION_HOUSE_CLOSED` (`auction_house`)
  - `MAIL_SHOW` / `MAIL_CLOSED` (`mail`)
  - `TRADE_SHOW` / `TRADE_CLOSED` (`trade`)
  - `TRAINER_SHOW` / `TRAINER_CLOSED` (`trainer`)
  - `QUEST_TURNED_IN` (`quest`)
  - Fallback: `loot_or_other`
- [ ] Tag `MONEY_DELTA` events with `{ category, subCategory, zone, sessionId }` and add a small repair-cost detector when `MERCHANT_SHOW` is active (comparing `GetRepairAllCost` delta before/after).
- [ ] Capture AH sale/win/bid/deposit system outcomes safely without scanning or automating the AH (strictly passive logging of player actions via safe `CHAT_MSG_SYSTEM` patterns and `AUCTION_HOUSE_*` confirmation signals).
- [ ] Tag consumable usage/purchase deltas (flasks, elixirs, potions, food) when purchased at vendor/AH or consumed inside raid/dungeon `instanceId` sessions using a curated item-category map.

#### Track 2: Shared Contracts (`packages/shared/`)
- [ ] Extend `MONEY_DELTA` payload schema with optional `category` and `subCategory` enums (`vendor`, `repair`, `auction_sale`, `auction_buy`, `mail`, `trade`, `trainer`, `quest`, `loot`, `other`).
- [ ] Add `AH_TRANSACTION` and `CONSUMABLE_SPEND` event types to `@hearth-and-trail/shared/canonical` and `@hearth-and-trail/shared/vault`.
- [ ] Write pure aggregation helpers for Sankey flows, Gold/hr per zone, and net raid-night burn calculations (with unit tests covering negative/positive copper rounding and uncategorized legacy events).

#### Track 3: Database, RLS & API (`apps/web/src/db/`, `apps/web/src/app/api/`)
- [ ] Add `economy_ledger_entries` (rolling bucketed/indexed rows for fast time-series queries) and `auction_transactions` tables in `apps/web/src/db/schema.ts`.
- [ ] Enable RLS on both tables: **strictly owner-only** (`TO authenticated` with `(select auth.uid())` — never expose raw gold ledgers to `anon` or public Chronicle pages).
- [ ] Add server-gated `/api/vault/economy` endpoint returning only net-worth sparkline for Free users and full categorized Sankey, AH flip P/L, Gold/hr, and raid-night consumable burn for Solo Pro.

#### Track 4: Web UI, Tier Gating & Growth Hooks (`apps/web/`)
- [ ] Add a dedicated **Ledger** tab inside `/vault` (preserving private account-only positioning).
- [ ] For **Solo Pro**, render:
  - Monthly Income vs. Sinks Sankey chart
  - Gold/Hour by Zone table
  - AH Flip P/L ledger & Biggest Single Sale callout
  - **"Cost of Raiding"** breakdown linked to Wave 4B raid runs
  - Cross-alt net-worth stacked area chart
- [ ] For **Free**, show the real current net-worth curve plus a clean teaser preview card (*"You spent Xg across 4 categories this week — unlock your Azeroth Finance Suite"*).

#### Track 5: QA, Release & Success Metrics
- [ ] Verify AH/Merchant/Mail/Trade context tags in-game with zero UI taint and zero automation warnings.
- [ ] Confirm private ledger data never leaks in public `/c/[region]/[slug]` payloads or `/u/[username]` rosters.
- [ ] Run full pre-release gate and tag `v0.12.0`.
- [ ] **SaaS KPIs:**
  - Weekly active Vault sessions per Solo Pro user (target `>= 2.5x/wk`).
  - Solo Pro 60-day churn delta post-launch.
  - AH/Finance-attributed upgrade clicks from `/vault`.

---

### Wave 4D — Viral Free Chronicle Polish & Trophy Shelf (`#2`, `#9`, `#11`, `#19`, `#20`)

**Business Objective & Why Now:** With the Top 5 monetization bundle live (`4A`–`4C`), Wave `4D` dramatically upgrades the **Free** public Chronicle so every player who links `/c/[region]/[slug]` in Discord or Reddit shares something richer, funnier, and more nostalgic than any static armory.

**Included Features:** `#2` Hearthstone "Chapters of Home" & Flight Path Log, `#9` Iconic Spell & Weapon Skill Milestones, `#11` Corpse Run, Ghost Time & Nemesis Ledger, `#19` 1v1 Duel & Rivalry Ledger, `#20` Timestamped Mount, Pet & Title Trophy Case

#### Track 1: In-Game Addon (`addon/HearthAndTrail/`)
- [ ] **#2:** Track `GetBindLocation()` diffs on login and `PLAYER_BIND_POINT_UPDATE` (`HEARTH_BIND_CHANGE`); detect taxi rides via `UnitOnTaxi("player")` transitions to capture start/end `mapId` + `(x, y)` (`FLIGHT_PATH`).
- [ ] **#9:** Watch `LEARNED_SPELL_IN_TAB` (filtered to Riding/Mount unlocks and a curated iconic class-spell list) and `SKILL_LINES_CHANGED` (weapon skills crossing `100`, `200`, `300`) to emit `MILESTONE_SKILL`.
- [ ] **#11:** Pair `PLAYER_DEAD` with `PLAYER_ALIVE` / `PLAYER_UNGHOST` (measuring `ghostSeconds` and straight-line corpse-run distance) and persist `entry.nemesis` counters per killer name/NPC ID.
- [ ] **#19:** Capture `DUEL_REQUESTED` opponent metadata (name, class, level) and parse safe `CHAT_MSG_SYSTEM` win/loss lines (`DUEL_RESULT`) with `zone` and `opponentClass`.
- [ ] **#20:** Upgrade `ScanCollections()` in `Vault.lua` from integer counts to collected ID arrays + hook `NEW_MOUNT_ADDED`, `NEW_PET_ADDED`, and `PLAYER_TITLES_UPDATE` to stamp drop zone, timestamp, and level.

#### Track 2: Shared Contracts (`packages/shared/`)
- [ ] Add `HEARTH_BIND_CHANGE`, `FLIGHT_PATH`, `MILESTONE_SKILL`, `CORPSE_RUN`, `DUEL_RESULT`, and `COLLECTION_EARNED` event types to `@hearth-and-trail/shared/canonical`.
- [ ] Extend collection schema in `@hearth-and-trail/shared/vault` with optional `mounts[]`, `pets[]`, `titles[]` while keeping legacy `mountsCount` / `petsCount` working.
- [ ] Add unit tests for duel system-message parsing (including locale-safe guards), nemesis counter rollups, and corpse-run distance calculations.

#### Track 3: Database, RLS & API (`apps/web/src/db/`, `apps/web/src/app/api/`)
- [ ] Add `character_collections` and `character_duels` tables (plus `ghost_seconds` / `corpse_run_yards` columns on death event records) in `apps/web/src/db/schema.ts`.
- [ ] Enable RLS on all new tables (`(select auth.uid())`, explicit `TO authenticated` / `TO anon` respecting `is_public`).
- [ ] Compute lightweight platform-wide **collection rarity percentiles** via a cached scheduled rollup (`collection_rarity_stats`) so Solo Pro queries remain fast.
- [ ] Gate Pro extras server-side: Free returns full Hearth ribbon, milestone stamps, Top Nemesis + ghost-time headline, duel W/L + streak badge, and basic Trophy list; Pro unlocks flight-path map arcs/air-miles, Skull Heatmap, class-matchup matrix, Guild Duel Leaderboard, and collection rarity percentiles.

#### Track 4: Web UI, Tier Gating & Growth Hooks (`apps/web/`)
- [ ] Add **"Homes of Your Journey"** horizontal ribbon and **Trophy Case** section to `/c/[region]/[slug]` (100% visible in Free to maximize shares).
- [ ] Surface **Top Nemesis** & **Duel W/L Badge** as crisp hero pills on public Chronicles and dynamic OpenGraph (`chronicle-card.tsx`) previews.
- [ ] Render **Flight Path Arcs**, **Skull Mortality Heatmap**, **Duel Matchup Matrix**, **Guild Duelist Leaderboard**, and **Rarity Percentiles** behind Solo Pro / Guild Museum entitlements.
- [ ] Add selectable Trophy Badge & Milestone Callout toggles in the **Journey Poster Keepsake** builder.

#### Track 5: QA, Release & Success Metrics
- [ ] Verify Patch 12.0 safety for `PLAYER_BIND_POINT_UPDATE`, `SKILL_LINES_CHANGED`, and collection journal APIs.
- [ ] Confirm dynamic OG image renders cleanly with zero layout overflow on long nemesis or title names.
- [ ] Run full pre-release gate and tag `v0.13.0`.
- [ ] **SaaS KPIs:**
  - Public Chronicle shares & inbound `/c/` visits per active user (target `+35%`).
  - Average time-on-page for public spectator sessions.
  - Keepsake attachment rate for users with `>= 5` Trophy entries.

---

### Wave 4E — Freemium Upgrade Triggers & Social Graph (`#3`, `#7`, `#16`, `#18`)

**Business Objective & Why Now:** With growing top-of-funnel traffic from Wave `4D`, Wave `4E` deploys four personalized **freemium teaser-to-paywall engines**—each giving away an immediately gratifying snapshot while leaving high-intent users eager to unlock the full story, history, or matchup depth.

**Included Features:** `#3` Per-Zone & Capital City Time-Budget, `#7` Full Talent Build Snapshots & Respec History, `#16` Fellowship Companion Graph, `#18` Battleground Match & World PvP War Record

#### Track 1: In-Game Addon (`addon/HearthAndTrail/`)
- [ ] **#3:** Accumulate `/played` delta seconds per `(mapId, zone, instanceId)` bucket inside `entry.zoneTime` on zone changes, periodic heartbeats, and logout.
- [ ] **#7:** Extend `InspectTalents()` in `Snapshot.lua` to capture full node/rank diffs or `C_Traits.GenerateImportString` (guarded with `HT.SafeCall`) and listen for `TRAIT_CONFIG_UPDATED` / `ACTIVE_TALENT_GROUP_CHANGED` to emit `TALENT_RESPEC` events.
- [ ] **#16:** Track grouped session intervals per teammate (`region:first-surname` / guild) via `GROUP_ROSTER_UPDATE` inside `entry.fellowship`, incrementing `groupedSeconds`, `sharedBosses`, and `sharedDungeons`.
- [ ] **#18:** Capture end-of-match scoreboard snapshots via `UPDATE_BATTLEFIELD_SCORE` / `PVP_MATCH_COMPLETE` (BG name, outcome W/L, killing blows, honorable kills, deaths, honor gained, damage/healing totals) and tag World PvP `PVP_KILL` coordinates.

#### Track 2: Shared Contracts (`packages/shared/`)
- [ ] Add `TALENT_RESPEC`, `BG_MATCH`, and updated `zoneTime` / `fellowship` structures to `@hearth-and-trail/shared/lua-parser`, `@hearth-and-trail/shared/canonical`, and `@hearth-and-trail/shared/vault`.
- [ ] Add pure helpers for calculating `"Wrapped"` share-card highlights, node-diff comparisons between two talent snapshots, and PvP K/D & win-rate rollups.
- [ ] Unit test malformed/empty trait strings, missing BG fields, and fellowship cross-character slug matching.

#### Track 3: Database, RLS & API (`apps/web/src/db/`, `apps/web/src/app/api/`)
- [ ] Add `character_zone_time`, `talent_snapshots`, `character_fellowships`, and `bg_matches` tables in `apps/web/src/db/schema.ts`.
- [ ] Enable RLS on every table using `(select auth.uid())` and explicit `TO authenticated` / `TO anon` policies.
- [ ] Resolve `fellowship` partner names to real public Hearth and Trail Chronicle URLs (`/c/[region]/[slug]`) using verified character matches (creating a built-in viral cross-link graph).
- [ ] Slice strictly on the server for Free requests:
  - `#3`: Top 3 zones only + `totalZonesTracked`
  - `#7`: Latest talent string only + `respecCount`
  - `#16`: Top 3 companions only + `totalAlliesCount`
  - `#18`: Overall BG W/L + lifetime HKs + `totalMatches`

#### Track 4: Web UI, Tier Gating & Growth Hooks (`apps/web/`)
- [ ] **#3:** Add **"Where You Spent Azeroth"** bar card (Top 3 Free) + Solo Pro **"Level-60 / Year-in-Review Wrapped"** shareable card generator.
- [ ] **#7:** Add 1-click **Copy Build String** button on every Chronicle (Free) + interactive **1→60 Build Evolution Diff Timeline** and respec-gold total (Solo Pro).
- [ ] **#16:** Add **Top 3 Fellowship Partners** cards linking straight to friends' Chronicles (Free viral loop) + full interactive **Fellowship Network Graph** & duo breakdowns (Solo Pro).
- [ ] **#18:** Add compact **PvP War Badge** (Free) + full **Per-BG Splits (WSG/AB/AV), K/D Curve, Honor Climb & World PvP Hotspot Map** (Solo Pro).

#### Track 5: QA, Release & Success Metrics
- [ ] Confirm `C_Traits.GenerateImportString` gracefully returns `nil` without errors if unavailable on any Forever build variant.
- [ ] Test cross-character fellowship link resolution ensures private/unshared partner Chronicles are never leaked.
- [ ] Run full pre-release gate and tag `v0.14.0`.
- [ ] **SaaS KPIs:**
  - Free → Solo Pro conversion rate split by trigger (`#3`, `#7`, `#16`, `#18`).
  - Viral coefficient (`k`-factor) from clickable Fellowship partner links.
  - Share completions on the "Level-60 / Year-in-Review Wrapped" card.

---

### Wave 4F — Power-User Analytics & Living Guild History (`#4`, `#8`, `#17`)

**Business Objective & Why Now:** Complete the 20-feature vision with deep, high-retention analytics tailored to completionists, stat optimizers, and long-running Guild Museums—locking in annual renewals and high-LTV cohorts.

**Included Features:** `#4` Quest Lifecycle & Abandonment Telemetry, `#8` Derived Character Stat Curve, `#17` Guild Roster Pulse & Rank Promotion History

#### Track 1: In-Game Addon (`addon/HearthAndTrail/`)
- [ ] **#4:** Register `QUEST_ACCEPTED` (record `questId`, `acceptedAt`, `level`, `zone`) and `QUEST_REMOVED` (distinguish completion vs. abandonment against recent `QUEST_TURNED_IN`) to measure duration and log `QUEST_ABANDONED`.
- [ ] **#8:** Extend `HT.CaptureSnapshot` in `Snapshot.lua` with safe derived stat reads (`UnitHealthMax`, `UnitPowerMax`, `UnitStat`, `UnitArmor`, `UnitAttackPower`, `GetSpellBonusDamage`, `GetCritChance`, `GetDodgeChance`) wrapped in `HT.SafeCall` + `HT.IsSecretValue`.
- [ ] **#17:** Diff `GetGuildRosterInfo` snapshots on `GUILD_ROSTER_UPDATE` (throttled `>= 5 min` to stay lightweight), recording joins, leaves, rank promotions, peak online counts, and guild level-60 dings in a bounded log.

#### Track 2: Shared Contracts (`packages/shared/`)
- [ ] Add `QUEST_ACCEPTED`, `QUEST_ABANDONED`, and `GUILD_ROSTER_DIFF` event schemas plus optional `stats` object on snapshots in `@hearth-and-trail/shared/canonical` and `@hearth-and-trail/shared/vault`.
- [ ] Add pure helpers for zone quest-completion %, stat-curve normalization across levels 1–60, and weekly guild-digest summaries.
- [ ] Unit test missing/secret stat fields, quest abandon vs. turn-in race conditions, and duplicate roster diffs across multiple guildmates.

#### Track 3: Database, RLS & API (`apps/web/src/db/`, `apps/web/src/app/api/`)
- [ ] Add `character_quest_lifecycle`, `character_stat_history`, and `guild_roster_events` tables in `apps/web/src/db/schema.ts`.
- [ ] Enable RLS on every table using `(select auth.uid())` and explicit `TO authenticated` / `TO anon`.
- [ ] Deduplicate `guild_roster_events` across uploading guildmates by `(guild_id, event_type, target_name, event_bucket_hour)` so officers get one clean history regardless of how many members sync.
- [ ] Gate `/api/characters/[region]/[slug]/stats`, `/api/characters/[region]/[slug]/quests`, and `/api/guilds/[region]/[faction]/[guild_slug]/pulse` strictly on the server for Solo Pro / Guild Museum entitlements.

#### Track 4: Web UI, Tier Gating & Growth Hooks (`apps/web/`)
- [ ] **#4:** Add **"Quest Speed & Abandoned Graveyard"** panel on Solo Pro Chronicles (longest carried quest, zone lore %, abandon count).
- [ ] **#8:** Add **"1→60 Power Curve"** Recharts panel (HP, Spell Power, Crit %, Armor, iLvl) and wire historical stat overlays into `/compare` for Solo Pro.
- [ ] **#17:** Add **"Living Guild History"** feed on Guild Museums (member tenure cards, promotion milestones, peak online curve, guild level-60 feed) plus an optional **Weekly Discord Guild Digest** schedule.

#### Track 5: QA, Release & Success Metrics
- [ ] Verify throttled `GUILD_ROSTER_UPDATE` causes zero frame drops in `100+` member guilds.
- [ ] Verify `/compare` handles characters with mixed legacy (pre-`v0.15.0` no-stat) and new snapshots gracefully.
- [ ] Run full pre-release gate and tag `v0.15.0`.
- [ ] **SaaS KPIs:**
  - Annual plan upgrade share among Solo Pro and Guild Museum subscribers.
  - `/compare` repeat usage rate among Solo Pro accounts.
  - 6-month retention rate for guilds enabling Weekly Discord Digests.

---

## 4. Cross-Wave Engineering Standards & Schema Evolution

### Additive `HearthAndTrailDB` Evolution
- Preserve full backwards compatibility with `schemaVersion = 2` exports in `@hearth-and-trail/shared/lua-parser` so older SavedVariables and archived exports continue to import cleanly.
- Add new optional tables (`breadcrumbs`, `zoneTime`, `fellowship`, `nemesis`) and event payload keys rather than breaking or renaming existing fields.
- Update `packages/shared/src/compat.ts` (`PLATFORM_COMPAT`) and `CHANGELOG.md` with each wave's addon release (`v0.10.0` → `v0.15.0`).
- Keep `addon/HearthAndTrail/HearthAndTrail.toc` load order clean and make every new Lua module follow the `Utils.lua` → `Database.lua` → feature modules → `Events.lua` → `Export.lua` → `Core.lua` hierarchy.

### `SavedVariables` & `/hat export` Payload Budget
- **Target hard ceiling:** Keep typical Level-60 character `HearthAndTrail.lua` entries under `500 KB` uncompressed (so `LibDeflate` + Base64 `/hat export` strings remain fast to copy-paste and parse in browser memory).
- **Mitigations baked into collection:**
  - Distance-gate and quantize `(x, y)` coordinates to 4 decimal places.
  - Cap high-frequency collections with ring buffers (e.g., `2,500` breadcrumbs, throttled `5 min` guild roster diffs).
  - Compact repetitive arrays (tuples instead of verbose key-value objects for breadcrumbs).
  - Sync Watcher (`apps/sync-watcher`) handles incremental delta uploads and screenshot correlation seamlessly without requiring manual exports.

### Browser-Safe Shared Imports Rule
- Never import root `@hearth-and-trail/shared` inside `"use client"` components or browser-bundled modules.
- Always import via subpaths: `@hearth-and-trail/shared/lua-parser`, `/canonical`, `/screenshots`, `/coords`, `/combat-log`, `/compat`, `/vault`, or `/export-codec`.

### Pre-Release Verification Gate (Per Wave)
Before tagging or shipping any wave (`v0.10.0`–`v0.15.0`), execute the full verification gate:
1. `pnpm -r typecheck`
2. `pnpm -r test`
3. `pnpm --filter @hearth-and-trail/web lint`
4. `pnpm --filter @hearth-and-trail/web build`
5. `pnpm addon:package` (syncs `dist/HearthAndTrail.zip` and `apps/web/public/downloads/HearthAndTrail.zip`, plus `luac -p addon/HearthAndTrail/*.lua` syntax verification)
6. `pnpm watcher:package` (whenever `apps/sync-watcher/` or bundled `addon/` files change)
7. `pnpm test:rls` (every wave adding tables/columns or RLS policies)
8. In-game verification in `G:\World of Warcraft\_forever_` via `scripts/install-addon.ps1`, `/reload`, and `/hat status` before CurseForge tag release (`v*`).
