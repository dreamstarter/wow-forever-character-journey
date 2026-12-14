# Hearth and Trail — WoW: Forever Character Journey Blueprint

## 1. Project Overview

**Hearth and Trail** is a multi-user web application designed to visualize and share the complete, chronological journey of **World of Warcraft: Forever** characters. Because Blizzard's official Armory API only provides static snapshots of a character's current state upon logout (and excludes characters under Level 10), Hearth and Trail bridges **local in-game tracking data** (`SavedVariables` + automated screenshots) with **Blizzard's Battle.net Forever APIs** to create an interactive, time-traveling chronicle of your characters from Level 1 to 60 and beyond—with first-class support for Hardcore heroes and public read-only Chronicle links.

### Documentation Index

* **[BLUEPRINT.md](BLUEPRINT.md)** — High-level product vision, brand identity, data layers, and locked product decisions.
* **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — End-to-end system topology, `HearthAndTrail` Lua addon spec, local sync bridge, Battle.net Forever API integration, Drizzle/PostgreSQL schema, RLS policies, and API contract.
* **[docs/DESIGN.md](docs/DESIGN.md)** — Visual identity, typography/color tokens, screen architecture, Leaflet Azeroth map, Time Machine paper-doll scrubber, Hardcore memorial design, Recharts analytics, and accessibility.
* **[docs/ROADMAP.md](docs/ROADMAP.md)** — Five-phase execution plan (Phases 0–4), definitions of done, risk register, and testing matrix.

---

## 2. Selected Brand & Name

* **Selected Brand:** **Hearth & Trail** (*Hearth and Trail*) — Evokes the cozy, adventurous feel of Classic/Forever leveling, pairing tavern hearthstones with the mapped trail across Azeroth.
* **Ecosystem Identifiers:**
  * Addon folder & `.toc`: `HearthAndTrail` (`SavedVariables: HearthAndTrailDB`)
  * Shared workspace package: `@hearth-and-trail/shared`
  * Slash commands: `/hat status`, `/hat screenshot`, `/hat prune-synced`

<details>
<summary>Archived naming brainstorms (kept for inspiration context)</summary>

* *Lore & Chronicle Inspired:* Azerothian Chronicles, The Forever Ledger, Path of the Eternal, Lorewalker
* *Clean & Modern:* ForeverLog, Questline, DingTrack, AzerothAtlas
* *Nostalgic & Personal:* My Forever Journey, Chronicle of Souls

</details>

---

## 3. Data Sources & Collection Strategy

To capture both *where your character is now* and *how they got there*, the app combines three data layers:

### A. Custom Lightweight Tracking Addon (`SavedVariables`) — *The Journey Engine*

A zero-UI Lua addon (`HearthAndTrail`) that listens to key game events and writes timestamped logs and lightweight state snapshots to `_forever_\WTF\Account\<ACCOUNT_ID>\SavedVariables\HearthAndTrail.lua` on `/reload` or logout.

* **Core Events to Hook:**
  * `PLAYER_LEVEL_UP` (timestamp, zone, interpolated `/played` time, optional `Screenshot()`)
  * `ZONE_CHANGED_NEW_AREA` (zone breadcrumbs and exploration history)
  * `PLAYER_DEAD` (coordinates, zone, and combat-safe killer capture — degrading gracefully to `"Unknown"` when WoW: Forever combat restrictions hide unit info; for **Hardcore** characters, automatically triggers `Screenshot()` and writes a final `DEATH` snapshot)
  * `QUEST_TURNED_IN` (quest IDs, XP, and rewards)
  * `CHAT_MSG_LOOT` (notable drops and gear upgrades)
  * `PLAYER_MONEY` (gold net-worth curve stored as integer copper)
  * `PLAYER_EQUIPMENT_CHANGED` / `PLAYER_LOGOUT` (lightweight gear/talent/gold snapshot so the Time Machine works from Level 1–60 even before Blizzard API hydration)
  * `TIME_PLAYED_MSG` (async `/played` probe on login and level-up, interpolated via session uptime to avoid chat spam)
* **Coordinate & Instance Handling:** Call `C_Map.GetBestMapForUnit("player")` and `C_Map.GetPlayerMapPosition()` on major events for `(x, y)` map plotting. Inside dungeons/raids where `GetPlayerMapPosition()` returns `nil`, capture `GetInstanceInfo()` and pin events to the instance's overworld entrance.
* **Screenshot Correlation:** Calling `Screenshot()` writes files to `_forever_\Screenshots\WoWScrnShot_MMDDYY_HHMMSS.jpg` (outside `SavedVariables`). The sync bridge matches screenshot file timestamps (±5s window) against logged milestones, compresses them to WebP, and uploads them to object storage.
* **Cold-Start Wipe Protection:** WoW: Forever has experienced client bugs where `SavedVariables` fail to load on cold start (`nil`) and get overwritten on exit. Backend ingestion is strictly **append-only and idempotent** (keyed by deterministic `eventHash`), so syncing a partial or reset local table never deletes historical database records.

### B. Blizzard Battle.net API (`profile-forever-{region}`) — *The Character Sheet*

Used to hydrate the web app with high-resolution character renders, item icons/tooltips, reputations, professions, and achievements without scraping them in-game.

* **Realmless Ruleset & Character Identity:** Forever uses region-wide **rulesets** (Normal, PvP, Roleplay, Roleplay PvP, Hardcore) exposed via `/data/wow/ruleset/index` (`dynamic-forever-{region}`) instead of realms. Characters use `{firstname}-{surname}` lowercase slugs (uniquely keyed as `{region}:{firstname}-{surname}`).
* **Key Endpoints:**
  * Account discovery (OAuth): `/profile/user/wow?namespace=profile-forever-{region}`
  * Character profile & media: `/profile/wow/character/{firstname}-{surname}`, `/equipment`, `/specializations`, `/professions`, `/reputations`, `/character-media`, and `/achievements`.
* **API Quirks to Handle:**
  * Characters under **Level 10** or without a completed logout return `404`.
  * Users must enable **"Community Sites and Apps"** in Battle.net Account Privacy Settings or endpoints return `404`.
  * Account profile sync can lag **20–40 minutes** behind live gameplay; live addon snapshots fill this gap.
  * Generic `static-forever-{region}` requests can return `403 Forbidden`; static item/icon metadata must use **version-pinned static namespaces** (e.g., `static-1.60.1_70399-forever-{region}`) backed by a persistent database item cache.
  * Forever equipment payloads omit `item_level` fields; rely on item IDs resolved against the version-pinned static namespace.

### C. Combat Logs (`WoWCombatLog.txt`) — *Optional Deep Analytics (Phase 4)*

Enabling `/combatlog` writes granular encounter data to `_forever_\Logs\WoWCombatLog.txt`. Because raw logs can grow to hundreds of megabytes, Phase 4 handles this via a **local streaming/chunked parser** that extracts encounter summaries, DPS/healing curves, and wipe breakdowns without uploading raw log files.

---

## 4. System Architecture

| Layer | Chosen Stack | Responsibility |
| :--- | :--- | :--- |
| **In-Game Collector** | Custom Lua Addon (`HearthAndTrail`) | Captures live events, open-world/instance context, lightweight gear/gold snapshots, Hardcore death snapshots, and milestone screenshots into `SavedVariables`. |
| **Shared Parser & Contracts** | TypeScript (`@hearth-and-trail/shared`) | Deterministic Lua-table lexer/parser, Zod validation schemas, coordinate projection math, and shared domain types. |
| **Local Sync Bridge** | **MVP:** Browser File System Access API (+ drag-and-drop fallback)<br>**Phase 4:** Optional Node.js CLI Watcher (`chokidar`) | **MVP:** Zero-install browser sync from `_forever_` (parses `SavedVariables`, correlates screenshots, converts to WebP).<br>**Phase 4:** Background Windows watcher with rolling `.bak` `SavedVariables` backups and automatic post-logout sync over the same ingest API. |
| **Backend & Database** | Next.js App Router API + Supabase (PostgreSQL + Auth) + Drizzle ORM | Idempotent append-only event ingestion, point-in-time character snapshots, Battle.net Forever API hydration, static item caching, and Row-Level Security (RLS). |
| **Media Storage** | Supabase Storage | Stores compressed WebP milestone screenshots linked to `journey_events` via signed upload URLs. |
| **Frontend & UI** | Next.js (TypeScript), Tailwind CSS, Leaflet.js, Recharts | Renders interactive Eastern Kingdoms & Kalimdor maps, Time Machine gear/stat scrubber, paper-doll tooltips, and leveling/gold analytics. |

---

## 5. Core Visualizations & Features

1. **Interactive Azeroth Map (Leaflet.js)**
    * High-res flat map tiles of Eastern Kingdoms and Kalimdor (`L.CRS.Simple`) mapped from WoW's `0–100` zone coordinates to continent pixels.
    * Color-coded polylines tracing your character's travel path by level bracket, synchronized with the Time Machine scrubber position.
    * Custom pins for level-ups, dungeon entrance portals, notable loot drops, screenshot cameras, and skull markers for deaths.
2. **The "Time Machine" Timeline Scrubber**
    * A horizontal slider spanning Level 1 to 60 (or by date / `/played` hours).
    * Dragging the slider updates the character's 19-slot paper-doll equipment, talent summary, gold total, and active zone—working from Level 1 via local addon snapshots and enriching with Blizzard API visuals from Level 10+.
3. **Leveling & Gold Velocity Charts**
    * Plot `/played` hours against character level to compare leveling speed across your alts.
    * Net-worth line chart (`G / S / C`) highlighting gold spikes (Auction House sales) and drops (mounts, skill training).
4. **Milestone Story Feed**
    * A chronological activity feed pairing automated in-game screenshots (correlated from `_forever_\Screenshots\`) with rich item tooltips, journal captions, and achievement badges.
5. **Public Shareable Chronicles & Hardcore Memorials**
    * Read-only shareable Chronicle URLs (`/c/[region]/[slug]` for Battle.net-verified characters and `/c/s/[share_id]` for `< Level 10` characters) backed by multi-user Row-Level Security.
    * First-class **Hardcore ruleset emphasis**: alive survival badges, auto-captured final moments on death, and a dedicated **Hall of the Fallen** memorial gallery (`/hall-of-the-fallen`).

---

## 6. Suggested MVP Roadmap

See **[docs/ROADMAP.md](docs/ROADMAP.md)** for full task breakdowns, dependencies, risk mitigations, and exit criteria.

* **Phase 0: Foundations & Decisions** — Decisions locked; scaffold the `hearth-and-trail` monorepo, provision Supabase + Battle.net developer credentials, configure Drizzle ORM.
* **Phase 1: In-Game Collector & Lua Parser** — Build the `HearthAndTrail` Lua addon with combat/instance guards and Hardcore death capture, plus the fixture-tested Lua-to-JSON parser + Zod contracts in `@hearth-and-trail/shared`.
* **Phase 2: Backend, Sync Bridge & Battle.net Hydration** — Apply Drizzle schema (including Hardcore lifecycle & public share fields) and RLS migrations, ship idempotent ingest endpoints, build the Browser File System Access (+ drag-and-drop fallback) Sync Center with screenshot correlation, and integrate the Battle.net Forever API + static item cache.
* **Phase 3: Core Visualizations & MVP Release** — Ship the multi-user Roster Hub, Milestone Story Feed + Lightbox, Recharts Leveling & Gold Velocity charts, Leaflet.js Azeroth Map, Time Machine Scrubber + Paper-Doll, public read-only Chronicle links, and Hardcore Hall of the Fallen memorials.
* **Phase 4: Automation & Deep Analytics (Post-MVP)** — Add the optional Windows `apps/sync-watcher` daemon (with rolling `.bak` backups), dynamic `@vercel/og` social cards, Multi-Alt comparison, and local-chunked `WoWCombatLog.txt` encounter analytics.

---

## 7. Locked Product Decisions

All foundational product choices have been confirmed:

1. **Brand & Name:** **Hearth and Trail** (`HearthAndTrail` addon, `HearthAndTrailDB`, `@hearth-and-trail/shared`, `hat_sync_...` tokens).
2. **Audience & Sharing:** **Multi-user with public shareable read-only Chronicle URLs** (`/c/[region]/[slug]` for Battle.net-verified characters, `/c/s/[share_id]` for `< Level 10` or unverified sharing), enforced via Supabase RLS and per-character `is_public` controls.
3. **Hardcore Emphasis:** **First-class Hardcore ruleset treatment in MVP**, including `PLAYER_DEAD` auto-screenshot + final gear snapshot, alive survival badges, **Final Moments Memorial Cards**, and the **`/hall-of-the-fallen`** memorial gallery.
4. **ORM:** **Drizzle ORM** (`drizzle-orm` + `drizzle-kit`) on Supabase PostgreSQL.
