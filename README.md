# Hearth and Trail

**Hearth and Trail** is a multi-user web application and in-game tracking addon for **World of Warcraft: Forever** (`1.60.1`). It bridges local in-game `SavedVariables`, Account Vault telemetry, and milestone screenshots with Blizzard's Battle.net Forever APIs to visualize and share your character's chronological journey from Level 1 to 60 and beyond—with first-class support for Hardcore heroes, Guild Chronicles, and public read-only links.

* **Live Web Companion:** https://hearth-and-trail.vercel.app
* **CurseForge Addon (Project `#1877080`):** https://www.curseforge.com/wow/addons/hearth-and-trail
* **Standalone Windows Sync Watcher Releases:** https://github.com/dreamstarter/wow-forever-character-journey/releases

## Current Platform (`v0.9.0`)

* **Web Companion (`v0.9.0`):** Interactive Azeroth Trail Map, 19-Slot Time Machine Paper-Doll & Armory Sheet, `/played`-first Progression & Route Chapters, Multi-Alt `/compare` with Cohort Benchmarks, Owner-Only `/vault`, Client-Chunked `/combat-logs`, Hardcore **Hall of the Fallen**, Realmless Guild Chronicles (`/g/[region]/[faction]/[guild_slug]`), Public Player Rosters (`/u/[handle]`), Moderated `/leaderboards`, Shareable Milestone Cards (`/api/og/milestone`), and Battle.net / Google / Discord SSO.
* **`HearthAndTrail` Lua Addon (`v0.4.1`, Interface `16001`):** Zero-UI Patch 12.0 event recorder capturing levels, zones, quests, loot, gold, gear, talents, guild name/rank (`PLAYER_GUILD_UPDATE`), Hardcore `DEATH` snapshots, and `/hat vault` bag/bank/currency/profession/reputation/lockout scans.
* **Standalone Windows Sync Watcher (`v0.4.0`):** Interactive Setup Wizard (`HearthAndTrail-SyncWatcher.exe`) with folder picker, 10 rolling `.bak` anti-wipe copies in `.hearth-and-trail-backups/`, offline retry queue, and `.tga`/`.jpg` screenshot upload.

## Documentation

* **[docs/BLUEPRINT.md](docs/BLUEPRINT.md)** — Product vision, brand decisions, and data layers
* **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — System topology, Lua addon spec, Drizzle/PostgreSQL schema (`0001`–`0008`), RLS, and API contracts
* **[docs/DESIGN.md](docs/DESIGN.md)** — Visual identity, Leaflet Azeroth map, Time Machine paper-doll, Hardcore Hall of the Fallen, and accessibility
* **[docs/ROADMAP.md](docs/ROADMAP.md)** — Five-phase execution roadmap, follow-ups, risks, and testing matrix
* **[docs/COMPETITIVE_PLAN.md](docs/COMPETITIVE_PLAN.md)** — Competitive addon analysis and prioritized product recommendations
* **[docs/COMPETITIVE_ROADMAP.md](docs/COMPETITIVE_ROADMAP.md)** — Expansion roadmap (`v0.6.0`–`v1.1.0`) and codebase overlap audit
* **[docs/curseforge/CURSEFORGE_LISTING.md](docs/curseforge/CURSEFORGE_LISTING.md)** — CurseForge Project `#1877080` listing copy and automated tag release guide
* **[docs/TODO.md](docs/TODO.md)** — Project checklist and release operations status
* **[CHANGELOG.md](CHANGELOG.md)** — Release history (`v0.2.0`–`v0.9.0`)

## Monorepo Structure

```text
├── .pkgmeta                     # Root CurseForge BigWigsMods/packager manifest (move-folders)
├── .github/workflows/           # ci.yml, release-watcher.yml, release-curseforge.yml
├── addon/HearthAndTrail/        # Zero-UI WoW: Forever Lua tracking addon (v0.4.1)
├── apps/web/                    # Next.js 15 App Router web app + Drizzle ORM + Supabase RLS
├── apps/sync-watcher/           # Standalone Windows background sync daemon + Setup Wizard (v0.4.0)
└── packages/shared/             # @hearth-and-trail/shared (Lua parser, Zod schemas, hashing, coords, combat-log, compat)
```

## Quick Start

Requires Node.js 22+ and `pnpm` (`packageManager: pnpm@12.29.0`).

1. Copy `.env.example` to `apps/web/.env.local` and fill in your Supabase and Battle.net Developer credentials.
2. Install dependencies and verify the workspace:

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm lint
pnpm build
pnpm dev
```

Useful operational commands:
- `pnpm test:rls` — Rolled-back live Postgres RLS isolation tests (`anon` + cross-tenant `authenticated`).
- `pnpm addon:package` — Packages `dist/HearthAndTrail.zip` and syncs `apps/web/public/downloads/HearthAndTrail.zip`.
- `pnpm watcher:package` — Packages standalone `dist/HearthAndTrail-SyncWatcher-win64.zip`.
