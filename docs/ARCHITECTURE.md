# System Architecture — Hearth and Trail

This document defines the technical architecture, data contracts, storage model, and platform workarounds for **Hearth and Trail** (the multi-user *WoW: Forever* character journey platform).

> **As-Built Revision (`v0.9.0`):** Deployed live at `https://hearth-and-trail.vercel.app` (`web v0.9.0`, `addon v0.4.1` / Interface `16001`, `watcher v0.4.0`), backed by `17` RLS-protected PostgreSQL tables across migrations `0001`–`0008` (`0008_guild_and_community_privacy`), Battle.net + Google + Discord SSO, and automated CurseForge publishing (`#1877080`).

---

## 1. System Overview & Topology

Because Blizzard's Battle.net Forever API only reflects post-logout state (and returns `404` below Level 10), the platform combines a **local event engine** (a lightweight Lua addon + local sync bridge) with **Battle.net Armory hydration** inside a Next.js + Supabase stack.

```mermaid
flowchart LR
    Game["WoW: Forever Client"] --> Addon["HearthAndTrail Addon (Lua)"]
    Addon -->|"Flush on /reload or logout"| SV["SavedVariables/HearthAndTrail.lua"]
    Addon -->|"Screenshot() on milestones / HC death"| Shots["Screenshots/WoWScrnShot_*.jpg"]

    SV --> Sync{"Local Sync Bridge"}
    Shots --> Sync

    Sync -->|"MVP: Browser FSA / Dropzone"| Parser["@hearth-and-trail/shared Parser & Correlator"]
    Sync -->|"Phase 4: Node.js Watcher (.bak)"| Parser

    Parser -->|"JSON Batch + eventHash"| ApiIngest["Next.js API (/api/sync/*)"]
    Parser -->|"Client WebP + Signed PUT"| Storage["Supabase Storage (screenshots)"]

    ApiIngest -->|"Idempotent Append"| DB["Supabase PostgreSQL (Drizzle + RLS)"]
    WebUI["Next.js App Router UI"] --> DB
    WebUI --> Storage
    WebUI -->|"Refresh / Hydrate"| BnetSvc["Battle.net Hydration Service"]
    BnetSvc -->|"profile-forever / dynamic-forever / static-build"| BnetAPI["Blizzard Battle.net API"]
    BnetSvc -->|"Cache items, rulesets, snapshots"| DB
```

### Core Architectural Invariants

1. **Append-Only History:** WoW: Forever has suffered from client cold-start bugs where `SavedVariables` fail to load (`nil`) and get overwritten on exit. Sync endpoints must **never** delete or truncate cloud records when receiving an empty or partial local file; ingestion is strictly `INSERT ... ON CONFLICT (character_id, event_hash) DO NOTHING`.
2. **Dual-Source Time Machine:** Addon snapshots provide immediate Level 1–60 gear/talent/gold history (including Level 1–9 where Blizzard API returns `404`, and during the 20–40 minute post-logout Armory sync lag). Blizzard API enriches snapshots with character renders, icons, tooltips, reputations, professions, and achievements.
3. **Realmless Identity:** WoW: Forever has no realms. Every character is uniquely identified across a region by `{region}:{firstname}-{surname}` (normalized lowercase `{firstname}-{surname}` for Battle.net slugs), linked to a ruleset (`Normal`, `PvP`, `RP`, `RP-PvP`, `Hardcore`).

---

## 2. Proposed Monorepo Layout

A clean pnpm workspace keeps shared parsing logic, Zod schemas, and coordinate math synchronized across the web app, browser sync client, and Phase 4 background CLI watcher.

```text
hearth-and-trail/
├── .pkgmeta                         # Root BigWigsMods/packager manifest for CurseForge (#1877080)
├── .github/workflows/               # ci.yml, release-watcher.yml, release-curseforge.yml
├── docs/
│   ├── ARCHITECTURE.md
│   ├── BLUEPRINT.md
│   ├── COMPETITIVE_PLAN.md
│   ├── COMPETITIVE_ROADMAP.md
│   ├── DESIGN.md
│   ├── ROADMAP.md
│   ├── TODO.md
│   ├── VISUAL_POLISH_PLAN_V05.md
│   └── curseforge/
├── addon/
│   └── HearthAndTrail/
│       ├── HearthAndTrail.toc
│       ├── Core.lua
│       ├── Events.lua
│       ├── Snapshot.lua
│       ├── Vault.lua                # Account Vault scanner (/hat vault, bags, bank, currencies, profs, reps, lockouts)
│       └── Utils.lua
├── packages/
│   └── shared/                      # @hearth-and-trail/shared
│       ├── package.json
│       └── src/
│           ├── compat.ts            # Single-source PLATFORM_COMPAT matrix (/api/health)
│           ├── combat-log/          # Streaming WoWCombatLog.txt analyzer
│           ├── coords/              # Zone 0-100 to continent pixel transforms
│           ├── hash/                # Canonical eventHash generator
│           ├── lua-parser/          # Deterministic SavedVariables lexer & AST parser
│           ├── schemas/             # Zod contracts for sync, vault & API responses
│           ├── screenshots/         # Timestamp correlation & .tga/.jpg helpers
│           └── sync/                # Deterministic hashed batch builder
├── apps/
│   ├── web/                         # Next.js 15 (App Router, TypeScript, Tailwind, Drizzle)
│   │   ├── public/downloads/        # Synced HearthAndTrail.zip direct download
│   │   └── src/
│   │       ├── app/
│   │       ├── components/
│   │       ├── db/                  # Drizzle schema, migrations (0001-0008), RLS verification
│   │       ├── lib/                 # Battle.net client, Supabase auth, OG cards, community/chronicle loaders
│   │       └── workers/             # Web Worker for WoWCombatLog.txt
│   └── sync-watcher/                # Standalone Windows Sync Watcher + Setup Wizard (HearthAndTrail-SyncWatcher.exe)
│       └── src/
└── pnpm-workspace.yaml
```

---

## 3. In-Game Lua Addon Specification (`HearthAndTrail`)

### 3.1 `.toc` Metadata & `SavedVariables`

```ini
## Interface: 16001
## Title: Hearth and Trail
## Notes: Zero-UI chronological journey recorder for WoW: Forever
## Author: Dreamstarter
## Version: 0.4.1
## SavedVariables: HearthAndTrailDB
## X-Category: Map & Minimap
## X-License: MIT
## X-Website: https://hearth-and-trail.vercel.app
## X-Curse-Project-ID: 1877080

Utils.lua
Snapshot.lua
Vault.lua
Events.lua
Core.lua
```

> [!NOTE]
> Verify the exact `## Interface` TOC version number against the active WoW: Forever client build before packaging Phase 1; load-out-of-date fallback should remain compatible.

### 3.2 Cold-Start Resilience & Defensive Initialization

On `ADDON_LOADED`, `HearthAndTrailDB` may be `nil` on first install or if the Forever client encounters a cold-start `SavedVariables` read failure:

* Always initialize missing nested keys defensively without wiping existing keys:
  `HearthAndTrailDB = HearthAndTrailDB or {}`
  `HearthAndTrailDB.schemaVersion = HearthAndTrailDB.schemaVersion or 1`
  `HearthAndTrailDB.characters = HearthAndTrailDB.characters or {}`
* Compute the character key using `GetCVar("portal")` (or region helper) + full character name (`UnitFullName("player")` / Forever surname-aware API) normalized to `{REGION}:{FirstName}-{Surname}`.
* Keep a local `lastKnownPlayedSeconds` field per character so interpolated `/played` remains monotonic across sessions.

### 3.3 Event Hook Matrix

| Game Event / Trigger | Captured Data | Throttling / Deduplication | Forever Caveats & Guards |
| :--- | :--- | :--- | :--- |
| `PLAYER_LOGIN` | Ruleset ID/name, class, race, faction, level, gold copper, session start `GetTime()`, trigger `RequestTimePlayed()` | Once per login/reload | Wrap name/ruleset getters in safe helpers; suppress chat output for initial `TIME_PLAYED_MSG` if desired. |
| `TIME_PLAYED_MSG` | `totalTimePlayed`, `levelTimePlayed`, `uptimeAtSample = GetTime()` | Stored as calibration anchor | Asynchronous response; never spam `RequestTimePlayed()` on every movement event. |
| `PLAYER_LEVEL_UP` | `newLevel`, zone/subzone, `uiMapID`, `(x, y)`, interpolated `playedSeconds`, optional `Screenshot()` + `screenshotRequestedAt` | Once per level | Trigger `RequestTimePlayed()` to re-anchor total played hours; log snapshot immediately after. |
| `ZONE_CHANGED_NEW_AREA` | `uiMapID`, zone name, subzone, `(x, y)` or `instanceInfo`, `level` | Minimum 15s cooldown or zone ID change | Inside instances `C_Map.GetPlayerMapPosition()` returns `nil`; call `GetInstanceInfo()` and store `instanceId`, `instanceName`, `difficultyId`. |
| `PLAYER_DEAD` | Zone, `uiMapID`, `(x, y)` or instance, `level`, `killerName` (from recent `COMBAT_LOG_EVENT_UNFILTERED` cache if readable); for **Hardcore** (`isHardcore == true`), immediately captures a `DEATH` snapshot and triggers `Screenshot()` (`screenshotRequestedAt`) | Once per death | Forever combat restrictions may mask unit/combat fields (`issecretvalue` / `pcall`); fall back cleanly to `killerName = "Unknown"`. |
| `QUEST_TURNED_IN` | `questId`, `xpReward`, `moneyReward`, zone, `(x, y)`, `level` | Once per quest ID | Ignore repeatable zero-value quests unless explicitly enabled. |
| `CHAT_MSG_LOOT` | `itemId`, item link, `quality`, zone, `level` | Filter to player's own loot & quality `>= 2` (Uncommon+) or configurable `>= 3` (Rare+) | Parse item ID safely via `string.match(link, "item:(%d+)")`; skip currency/junk noise. |
| `PLAYER_MONEY` | `copper = GetMoney()`, `deltaCopper`, zone, `level` | Debounce 10s OR log immediately if `abs(delta) >= 10000` (1g) | Store exact integer copper (`bigint` in DB) to preserve precision. |
| `PLAYER_EQUIPMENT_CHANGED` | Full 19-slot gear map (`slotId -> itemId, enchantId`) + talent summary | Debounce 30s after last slot swap | Ensures Level 1–60 gear history exists independently of Blizzard API lag or `< Level 10` 404s. |
| `PLAYER_LOGOUT` | Final snapshot (gear, gold, location, interpolated `playedSeconds`), session end marker | Once per logout/reload | Guarantees clean boundary for timeline interpolation. |

### 3.4 Concrete `SavedVariables` Lua Table Schema

```lua
HearthAndTrailDB = {
  schemaVersion = 1,
  characters = {
    ["US:Aldric-Stormwind"] = {
      meta = {
        region = "us",
        firstName = "Aldric",
        surname = "Stormwind",
        slug = "aldric-stormwind",
        classFile = "PALADIN",
        raceFile = "Human",
        faction = "Alliance",
        ruleset = "Normal", -- Normal | PvP | RP | RP-PvP | Hardcore
        isHardcore = false,
        lastPlayedSync = { totalSeconds = 48210, uptimeAtSample = 1240.5 },
      },
      events = {
        {
          seq = 104,
          type = "LEVEL_UP",
          ts = 1797281400, -- UTC epoch seconds (time())
          level = 14,
          played = 48210,
          money = 18450,   -- integer copper (1g 84s 50c)
          mapId = 1436,    -- Westfall
          x = 56.42,
          y = 47.18,
          zone = "Westfall",
          subzone = "Sentinel Hill",
          instance = nil,
          screenshotRequestedAt = 1797281400,
          payload = { previousLevel = 13 },
        },
      },
      snapshots = {
        {
          seq = 29,
          ts = 1797281402,
          reason = "LEVEL_UP", -- LEVEL_UP | GEAR_CHANGE | DEATH | LOGOUT
          level = 14,
          played = 48212,
          money = 18450,
          mapId = 1436,
          x = 56.42,
          y = 47.18,
          zone = "Westfall",
          talents = { summary = "5/0/0", points = { 5, 0, 0 } },
          equipment = {
            [16] = { itemId = 2042, enchantId = 0 }, -- Main Hand
          },
        },
      },
    },
  },
}
```

### 3.5 Deterministic Idempotency Key (`eventHash`)

To make repeated syncs, partial files, and multi-device uploads completely idempotent, `packages/shared` computes a SHA-256 hash for every parsed event and snapshot using canonical fields:

```text
eventHash = sha256(
  `${characterKey}|${type}|${ts}|${seq}|${level}|${mapId ?? instanceId ?? 0}|${x ?? 0}|${y ?? 0}|${canonicalJson(payload)}`
)
```

If `seq` is unavailable in legacy fixtures, the tuple `(ts, type, level, mapId, payload)` still uniquely separates events within the same second.

---

## 4. Local Sync Bridge & Shared Lua Parser

### 4.1 Deterministic Lua `SavedVariables` Parser (`packages/shared`)

WoW `SavedVariables` files are a restricted subset of Lua containing global assignments, nested tables (both positional arrays and string/number-keyed maps), strings (with escape sequences), numbers, booleans, and `nil`.

* **Never use fragile regexes.** Implement a small, zero-dependency **tokenizer + recursive-descent parser** in `packages/shared/src/lua-parser/` that strictly parses literal Lua tables without executing code (`eval` is never used).
* Support `--` single-line comments, `[=[ ... ]=]` or quoted strings, `[index] = value` explicit keys, mixed array/map tables, and trailing commas.
* Validate the parsed output immediately against **Zod schemas** (`HearthAndTrailDbSchema`) before emitting sync payloads.

### 4.2 Unified Sync Contract (Two Clients, One API)

Both sync clients produce identical normalized batches for `/api/sync/events`:

1. **MVP — Browser File System Access API + Drag-and-Drop Fallback:**
   * Chromium browsers (Chrome, Edge): User selects their `_forever_` folder once. The directory handle (`FileSystemDirectoryHandle`) is saved in **IndexedDB** so subsequent visits only require a quick permission re-grant + click on **"Sync Now"**.
   * The browser reads `WTF/Account/*/SavedVariables/HearthAndTrail.lua` across all accounts, parses locally in a Web Worker, computes `eventHash` values, and submits only new or unconfirmed batches.
   * Non-Chromium browsers (Firefox, Safari): Fall back cleanly to a multi-file **Drag & Drop** zone accepting `HearthAndTrail.lua` plus optional `WoWScrnShot_*.jpg` files.
2. **Phase 4 — Optional Node.js Background Watcher (`apps/sync-watcher`):**
   * Lightweight Windows CLI daemon using `chokidar` watching `_forever_\WTF\Account\*\SavedVariables\HearthAndTrail.lua` and `_forever_\Screenshots\`.
   * **Rolling Local Backup:** Before parsing on file change, if the file is non-empty and valid, copies it to a local `.hearth-and-trail-backups/` folder (retaining the last 10 versions) to directly mitigate WoW: Forever's cold-start `SavedVariables` reset bug.
   * Authenticates using a revocable **Personal Sync Token** (`Bearer hat_sync_...`) and queues failed uploads locally when offline.

### 4.3 Screenshot Correlation & Upload Pipeline

Because Lua's `Screenshot()` writes `WoWScrnShot_MMDDYY_HHMMSS.jpg` into `_forever_\Screenshots\` (not inside `SavedVariables`), correlation happens during sync:

1. Scan `_forever_\Screenshots\` for filenames matching `WoWScrnShot_(\d{2})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})\.(jpg|jpeg|png|tga)`.
2. Parse the local capture timestamp from the filename (with fallback to `file.lastModified`).
3. Match against synced events that have `screenshotRequestedAt` within a **±5 second window** (choosing the closest timestamp). Unmatched screenshots near session windows can still be surfaced in the Sync Center for manual attachment.
4. Resize (max width `1920px`) and transcode to **WebP** (`quality: 0.84`) client-side via `<canvas>` / `OffscreenCanvas` (or `sharp` in the Node watcher) to cut storage size by ~70–85%.
5. Request a pre-signed upload URL from `POST /api/sync/screenshots/sign`, upload directly to Supabase Storage (`screenshots/{user_id}/{character_id}/{event_hash}.webp`), and commit metadata.

---

## 5. Blizzard Battle.net API Integration & Hydration

### 5.1 OAuth2 & Authentication Flows

* **App-Level Client Credentials (`client_credentials`):** Used for public character lookups, ruleset indexes, and static item metadata hydration (`static-{build}-forever-{region}`).
* **User OAuth2 Authorization Code (`authorization_code`, scope `wow.profile`):** Used in `/settings` to auto-discover all Forever characters on the player's Battle.net account via:
  `GET /profile/user/wow?namespace=profile-forever-{region}`

### 5.2 Namespaces & Endpoints

| Purpose | Namespace | Endpoint | Notes |
| :--- | :--- | :--- | :--- |
| Ruleset Index | `dynamic-forever-{region}` | `/data/wow/ruleset/index` | Replaces realms (`Normal`, `PvP`, `RP`, `RP-PvP`, `Hardcore`). |
| Account Roster | `profile-forever-{region}` | `/profile/user/wow` | Requires user OAuth token; lags 20–40 min behind gameplay. |
| Character Summary | `profile-forever-{region}` | `/profile/wow/character/{firstname}-{surname}` | Lowercase slug; returns `404` if `< Level 10`, logged in for first time, or privacy disabled. |
| Character Render | `profile-forever-{region}` | `/profile/wow/character/{firstname}-{surname}/character-media` | Provides official bust/avatar/main-raw render URLs. |
| Equipment | `profile-forever-{region}` | `/profile/wow/character/{firstname}-{surname}/equipment` | Omits `item_level`; enrich via `static_items` cache. |
| Specs / Profs / Rep / Ach | `profile-forever-{region}` | `.../specializations`, `.../professions`, `.../reputations`, `.../achievements` | Cached in `character_snapshots` (`source = 'blizzard_api'`). |
| Static Item & Icon | `static-{build}-forever-{region}` | `/data/wow/item/{id}`, `/data/wow/media/item/{id}` | **Must be version-pinned** (e.g., `static-1.60.1_70399-forever-us`); generic `static-forever-{region}` can return `403`. |

### 5.3 Handling Known Forever API Quirks

* **Version-Pinned Static Namespace Management:** Store the active static namespace string in environment config (`BNET_FOREVER_STATIC_NAMESPACE_US`, etc.) with an automatic fallback/discovery lookup and persistent caching in `static_items` so existing items never break during a game patch.
* **404 Diagnostics (`< Level 10` vs Privacy):** When `/profile/wow/character/{slug}` returns `404`:
  * If local addon data shows `level < 10`, label the character `"Armory Unlocks at Level 10"` and render the Paper-Doll purely from addon snapshots + `static_items`.
  * If `level >= 10`, surface an actionable banner explaining Battle.net's **"Community Sites and Apps"** privacy toggle and the 20–40 minute post-logout sync delay.
* **Lag Reconciliation:** Never overwrite a newer addon snapshot with an older Blizzard snapshot. Compare timestamps (`last_modified` from Blizzard vs `occurred_at` from addon) and store Blizzard payloads as `source = 'blizzard_api'` snapshots linked by timestamp.

---

## 6. Database Schema (Supabase PostgreSQL + Drizzle ORM)

### 6.1 Entity Relationship Diagram

```mermaid
erDiagram
    profiles ||--o{ characters : owns
    profiles ||--o{ sync_tokens : issues
    profiles ||--o{ sync_runs : executes
    characters ||--o{ journey_events : records
    characters ||--o{ character_snapshots : captures
    characters ||--o{ screenshots : attaches
    journey_events ||--o| screenshots : illustrates
    static_rulesets ||--o{ characters : categorizes
    static_maps ||--o{ journey_events : locates
    static_items ||--o{ journey_events : enriches

    profiles {
        uuid id PK
        text display_name
        text bnet_battletag
        timestamptz created_at
    }

    characters {
        uuid id PK
        uuid user_id FK
        uuid share_id
        text region
        text first_name
        text surname
        text slug
        text ruleset_slug
        boolean is_hardcore
        text hc_status
        timestamptz fallen_at
        int fallen_level
        text fallen_zone
        text fallen_killer
        text class_file
        text race_file
        text faction
        int current_level
        bigint current_money_copper
        int total_played_seconds
        boolean is_public
        boolean bnet_verified_owner
        text avatar_url
        text render_url
        timestamptz last_addon_sync_at
        timestamptz last_bnet_sync_at
    }

    journey_events {
        uuid id PK
        uuid character_id FK
        text event_hash
        text event_type
        timestamptz occurred_at
        int level
        int played_seconds
        bigint money_copper
        int map_id
        numeric coord_x
        numeric coord_y
        text zone_name
        text subzone_name
        int instance_id
        jsonb payload
        text note
    }

    character_snapshots {
        uuid id PK
        uuid character_id FK
        text snapshot_hash
        text source
        timestamptz captured_at
        int level
        int played_seconds
        bigint money_copper
        int map_id
        text zone_name
        jsonb equipment
        jsonb talents
        jsonb stats
        jsonb bnet_extras
    }

    screenshots {
        uuid id PK
        uuid character_id FK
        uuid event_id FK
        text storage_path
        text original_filename
        timestamptz captured_at
        int width
        int height
        text caption
    }
```

### 6.2 Core Tables & Postgres Best Practices

All tables follow Supabase PostgreSQL best practices: `uuid` primary keys, `timestamptz` timestamps, `bigint` for copper currency, `numeric(5,2)` for `0–100` map coordinates, targeted composite B-tree indexes, and strict RLS policies wrapping `auth.uid()` in `(select auth.uid())` for optimal query planning.

#### `profiles`
* `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
* `display_name text`
* `bnet_battletag text`
* `bnet_token_encrypted text` (AES-256-GCM encrypted user OAuth token for roster discovery, nullable)
* `created_at timestamptz NOT NULL DEFAULT now()`

#### `sync_tokens`
* `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
* `user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`
* `label text NOT NULL` (e.g., `"Home Windows PC"`)
* `token_hash text NOT NULL UNIQUE` (SHA-256 hex of `hat_sync_...` token)
* `last_used_at timestamptz`
* `revoked_at timestamptz`
* `created_at timestamptz NOT NULL DEFAULT now()`

#### `characters`
* `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
* `user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`
* `share_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()` (unguessable share token for `/c/s/[share_id]`, useful for `< Level 10` or unverified public chronicles)
* `region text NOT NULL CHECK (region IN ('us', 'eu', 'kr', 'tw'))`
* `first_name text NOT NULL`
* `surname text NOT NULL`
* `slug text NOT NULL` (`lower(first_name || '-' || surname)`)
* `ruleset_slug text NOT NULL DEFAULT 'normal'`
* `is_hardcore boolean NOT NULL DEFAULT false`
* `hc_status text NOT NULL DEFAULT 'alive' CHECK (hc_status IN ('alive', 'fallen'))`
* `fallen_at timestamptz`
* `fallen_event_id uuid` (references the `DEATH` row in `journey_events` once ingested)
* `fallen_level int`, `fallen_zone text`, `fallen_killer text`
* `class_file text NOT NULL`
* `race_file text NOT NULL`
* `faction text NOT NULL`
* `current_level int NOT NULL DEFAULT 1`
* `current_money_copper bigint NOT NULL DEFAULT 0`
* `total_played_seconds int NOT NULL DEFAULT 0`
* `is_public boolean NOT NULL DEFAULT false`
* `bnet_verified_owner boolean NOT NULL DEFAULT false` (set `true` when matched via authenticated `/profile/user/wow`)
* `avatar_url text`, `render_url text`
* `bnet_sync_status text NOT NULL DEFAULT 'pending'` (`pending | synced | under_level_10 | privacy_or_404 | error`)
* `last_addon_sync_at timestamptz`, `last_bnet_sync_at timestamptz`
* `created_at timestamptz NOT NULL DEFAULT now()`
* **Constraints & Indexes:**
  * `UNIQUE (user_id, region, slug)`
  * `CREATE UNIQUE INDEX characters_public_canonical_slug_idx ON characters (region, slug) WHERE is_public = true AND bnet_verified_owner = true;` — prevents unverified users from squatting canonical `/c/[region]/[slug]` public URLs in a multi-user environment; `< Level 10` or unverified characters share cleanly via `/c/s/[share_id]`.
  * `CREATE INDEX characters_user_id_idx ON characters (user_id);`
  * `CREATE INDEX characters_public_lookup_idx ON characters (region, slug) WHERE is_public = true;`
  * `CREATE INDEX characters_hardcore_fallen_idx ON characters (fallen_at DESC) WHERE is_hardcore = true AND hc_status = 'fallen';`

#### `journey_events`
* `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
* `character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE`
* `event_hash text NOT NULL`
* `event_type text NOT NULL` (`LEVEL_UP | ZONE_CHANGE | DEATH | QUEST_TURN_IN | LOOT | MONEY_DELTA | LOGIN | LOGOUT`)
* `occurred_at timestamptz NOT NULL`
* `level int NOT NULL`
* `played_seconds int`
* `money_copper bigint`
* `map_id int`
* `coord_x numeric(5,2)`, `coord_y numeric(5,2)`
* `zone_name text`, `subzone_name text`
* `instance_id int`, `instance_name text`
* `payload jsonb NOT NULL DEFAULT '{}'::jsonb`
* `note text` (user-editable journal caption)
* **Constraints & Indexes:**
  * `UNIQUE (character_id, event_hash)` — guarantees append-only idempotency
  * `CREATE INDEX journey_events_char_time_idx ON journey_events (character_id, occurred_at DESC);`
  * `CREATE INDEX journey_events_char_type_time_idx ON journey_events (character_id, event_type, occurred_at DESC);`
  * `CREATE INDEX journey_events_char_level_idx ON journey_events (character_id, level, occurred_at);`

#### `character_snapshots`
* `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
* `character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE`
* `snapshot_hash text NOT NULL`
* `source text NOT NULL CHECK (source IN ('addon', 'blizzard_api'))`
* `captured_at timestamptz NOT NULL`
* `level int NOT NULL`
* `played_seconds int`
* `money_copper bigint`
* `map_id int`, `zone_name text`
* `equipment jsonb NOT NULL DEFAULT '{}'::jsonb`
* `talents jsonb NOT NULL DEFAULT '{}'::jsonb`
* `stats jsonb NOT NULL DEFAULT '{}'::jsonb`
* `bnet_extras jsonb NOT NULL DEFAULT '{}'::jsonb` (reputations, professions, achievements on Blizzard snapshots)
* **Constraints & Indexes:**
  * `UNIQUE (character_id, snapshot_hash)`
  * `CREATE INDEX snapshots_char_time_idx ON character_snapshots (character_id, captured_at DESC);`
  * `CREATE INDEX snapshots_char_level_idx ON character_snapshots (character_id, level, captured_at DESC);`

#### `screenshots` & `sync_runs`
* `screenshots`: `id`, `character_id`, `event_id` (`ON DELETE SET NULL`), `storage_path`, `original_filename`, `captured_at`, `width`, `height`, `caption`. Indexed on `(character_id, captured_at DESC)`.
* `sync_runs`: `id`, `user_id`, `source` (`browser_fsa | drag_drop | node_watcher`), `events_inserted`, `snapshots_inserted`, `screenshots_uploaded`, `status`, `error_message`, `created_at`.

#### Shared Static Cache Tables (`static_items`, `static_maps`, `static_rulesets`)
* `static_items`: `item_id int PRIMARY KEY`, `region text NOT NULL`, `namespace text NOT NULL`, `name text NOT NULL`, `quality text NOT NULL`, `item_level int`, `inventory_type text`, `icon_url text`, `tooltip_data jsonb NOT NULL`, `updated_at timestamptz NOT NULL`.
* `static_maps`: `map_id int PRIMARY KEY`, `continent text NOT NULL` (`eastern_kingdoms | kalimdor | instance`), `name text NOT NULL`, `bounds jsonb NOT NULL` (zone-to-continent calibration rect), `entrance_coords jsonb` (for dungeons/raids).
* `static_rulesets`: `ruleset_id int PRIMARY KEY`, `slug text NOT NULL UNIQUE`, `name text NOT NULL`, `is_hardcore boolean NOT NULL DEFAULT false`.

### 6.3 Row-Level Security (RLS) Policy Pattern

RLS is **enabled on every table**. Authenticated users read/write only their own data; public Chronicle links read only characters with `is_public = true`:

```sql
ALTER TABLE characters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "characters_select_own_or_public"
ON characters FOR SELECT
USING (
  is_public = true
  OR user_id = (select auth.uid())
);

CREATE POLICY "characters_insert_own"
ON characters FOR INSERT
TO authenticated
WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "characters_update_own"
ON characters FOR UPDATE
TO authenticated
USING (user_id = (select auth.uid()))
WITH CHECK (user_id = (select auth.uid()));
```

Child tables (`journey_events`, `character_snapshots`, `screenshots`) check ownership/public visibility via an indexed `EXISTS (SELECT 1 FROM characters c WHERE c.id = character_id AND (c.is_public = true OR c.user_id = (select auth.uid())))` policy, while `static_*` cache tables allow public `SELECT` and restrict writes to the server service role.

---

## 7. API Surface & Security

### 7.1 Next.js App Router Endpoints

| Route | Method | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | Returns service health and `PLATFORM_COMPAT` matrix (`webVersion`, `addonVersion`, `watcherVersion`, `wowForeverBuild`, `dbSchemaRevision`). |
| `/api/sync/events` | `POST` | Session cookie OR `Bearer hat_sync_...` | Validates Zod batch, resolves/upserts character (updating Hardcore `hc_status = 'fallen'`, `fallen_*`, and guild metadata), inserts events & snapshots idempotently (`ON CONFLICT DO NOTHING`), schedules static item hydration via Next.js `after()`, logs `sync_runs`. |
| `/api/sync/vault` | `POST` | Session cookie OR `Bearer hat_sync_...` | Validates and stores owner-only `AccountVaultBatch` inventory, bank, currencies, professions, reputations, and lockouts. |
| `/api/sync/screenshots/sign` | `POST` | Session cookie OR `Bearer hat_sync_...` | Validates screenshot metadata & event ownership, returns a short-lived signed Supabase Storage upload URL. |
| `/api/sync/screenshots/commit` | `POST` | Session cookie OR `Bearer hat_sync_...` | Records finalized WebP dimensions and links `screenshots` row to `journey_events`. |
| `/api/vault` | `GET` | Owner session | Aggregates strictly owner-only cross-alt inventory, duplicate search, bag/bank gaps, currencies, professions, lockouts, and reputations. |
| `/api/profile` | `GET` / `PATCH` | Session cookie | Manages `public_handle`, `public_roster_enabled`, and `public_bio` for `/u/[handle]`. |
| `/api/characters` | `GET` | Session cookie | Lists user's tracked characters + Battle.net discovered characters. |
| `/api/characters/[region]/[slug]` | `PATCH` / `DELETE` | Owner session | Updates decoupled privacy flags (`is_public`, `allow_directory_listing`, `guild_opt_in`, `leaderboard_opt_in`, `leaveGuild`) or deletes a character from the roster. |
| `/api/characters/[region]/[slug]/timeline` | `GET` | Session OR `is_public` | Paginated `journey_events`, `screenshots`, and chart series (leveling & gold curves). Also supports lookup via `share_id` for `/c/s/[share_id]`. |
| `/api/characters/[region]/[slug]/snapshots` | `GET` | Session OR `is_public` | Returns time-ordered `character_snapshots` + hydrated `static_items` map for Time Machine scrubbing. |
| `/api/characters/[region]/[slug]/refresh` | `POST` | Owner session | Pulls fresh Battle.net `profile-forever-{region}` data, stores a `blizzard_api` snapshot if newer, and handles `< Level 10` / `404` gracefully. |
| `/api/events/[id]/note` | `PATCH` | Owner session | Saves or edits journal notes attached to Chronicle milestone events. |
| `/api/compare` | `GET` | Public / Session | Returns normalized multi-alt leveling pace, `/played` benchmarks, and gold trajectories across selected character IDs. |
| `/api/compare/presets` & `[id]` | `GET` / `POST` / `DELETE` | Owner session | Manages owner-only `compare_presets` saved comparison sets. |
| `/api/hall-of-the-fallen` | `GET` | Public / Session | Returns paginated Hardcore fallen heroes (`is_public = true` + `allow_directory_listing = true` for public gallery, plus owner's private fallen characters when authenticated). |
| `/api/leaderboards/report` | `POST` | Session cookie | Submits anomaly/moderation reports (`leaderboard_reports`) for moderated community leaderboard entries. |
| `/api/og/milestone` | `GET` | Public / `is_public` | Renders dynamic `next/og` milestone, Hardcore survival, and Fallen Memorial share cards with cache headers. |
| `/api/auth/battlenet/login`, `connect` & `callback` | `GET` | Public / Session | Battle.net OAuth2 SSO login + account linking, automatic BattleTag matching, character roster discovery, and `bnet_verified_owner = true`. |
| `/auth/callback` | `GET` | Public | Supabase PKCE OAuth callback handling Google & Discord SSO redirects and session exchange. |
| `/api/tokens` | `GET` / `POST` / `DELETE` | Session cookie | Creates or revokes Personal Sync Tokens for `apps/sync-watcher`. |

### 7.2 Security Controls

* **Input Validation:** Every ingest payload is parsed by `@hearth-and-trail/shared` Zod schemas with strict array size caps (e.g., max 500 events per batch; larger histories are chunked automatically by the sync client).
* **Token Hashing:** Personal Sync Tokens are displayed once on creation and stored exclusively as SHA-256 digests in `sync_tokens.token_hash`.
* **Storage Isolation:** Supabase Storage bucket `screenshots` uses private object paths (`{user_id}/{character_id}/{event_hash}.webp`) served through authenticated signed URLs or public character proxy routes respecting `characters.is_public`.
* **Rate Limiting:** Throttle Battle.net manual refresh calls (e.g., max 1 refresh per character every 5 minutes) and ingest bursts per user/token.

---

## 8. Deployment, Observability & Phase 4 Combat Log Architecture

### 8.1 Deployment Topology & Environment Variables

* **Web & API:** Deployed on **Vercel** (Next.js App Router).
* **Database, Auth & Storage:** Hosted on **Supabase**.
* **Required Environment Variables:**
  * `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY`
  * `NEXT_PUBLIC_APP_URL` (canonical web origin, e.g., `https://hearth-and-trail.vercel.app`)
  * `DATABASE_URL` (Supabase pooled Postgres connection string for Drizzle)
  * `BNET_CLIENT_ID`, `BNET_CLIENT_SECRET`, `BNET_REDIRECT_URI`
  * `BNET_FOREVER_STATIC_NAMESPACE_US`, `BNET_FOREVER_STATIC_NAMESPACE_EU` (version-pinned namespaces)
  * `TOKEN_ENCRYPTION_KEY` (32-byte key for encrypting stored Battle.net OAuth tokens)
  * GitHub Actions Secrets/Variables: `CF_API_KEY`, `CURSEFORGE_PROJECT_ID=1877080`

### 8.2 Phase 4: Local-Chunked Combat Log Architecture (`WoWCombatLog.txt`)

Raw `WoWCombatLog.txt` files routinely exceed 100–500 MB and must **never** be uploaded raw to Next.js API routes. In Phase 4:

1. A streaming line-by-line parser (Web Worker in Browser FSA or Node stream in `apps/sync-watcher`) reads `WoWCombatLog.txt` sequentially using byte-offset checkpoints.
2. It detects `ENCOUNTER_START` / `ENCOUNTER_END` boundaries and aggregates per-encounter metrics locally: duration, success/wipe status, boss name, player DPS/HPS/damage taken, and death recap events (last 5 hits before `UNIT_DIED`).
3. Only compact JSON encounter summaries (~2–5 KB per boss fight) are posted to `/api/sync/encounters`, keeping bandwidth and database footprint minimal.
