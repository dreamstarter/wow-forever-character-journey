# Hearth and Trail

**Hearth and Trail** is a multi-user web application and in-game tracking addon for **World of Warcraft: Forever**. It bridges local in-game `SavedVariables` and milestone screenshots with Blizzard's Battle.net Forever APIs to visualize and share your character's chronological journey from Level 1 to 60 and beyond—with first-class support for Hardcore heroes and public read-only Chronicle links.

## Documentation

* **[BLUEPRINT.md](BLUEPRINT.md)** — Product vision, brand decisions, and data layers
* **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — System topology, Lua addon spec, Drizzle/PostgreSQL schema, RLS, and API contracts
* **[docs/DESIGN.md](docs/DESIGN.md)** — Visual identity, Leaflet Azeroth map, Time Machine paper-doll, Hardcore Hall of the Fallen, and accessibility
* **[docs/ROADMAP.md](docs/ROADMAP.md)** — Five-phase execution roadmap, risks, and testing matrix
* **[docs/COMPETITIVE_PLAN.md](docs/COMPETITIVE_PLAN.md)** — Competitive addon analysis and prioritized product recommendations
* **[docs/COMPETITIVE_ROADMAP.md](docs/COMPETITIVE_ROADMAP.md)** — Post-v0.5.0 development roadmap (v0.6.0–v1.1.0) and codebase overlap audit

## Monorepo Structure

```text
├── addon/HearthAndTrail/   # Zero-UI WoW: Forever Lua tracking addon
├── apps/web/               # Next.js App Router web app + Drizzle ORM API
├── apps/sync-watcher/      # Phase 4: Optional Windows background sync daemon
└── packages/shared/        # @hearth-and-trail/shared (Lua parser, Zod schemas, hashing, coords)
```

## Quick Start

1. Copy `.env.example` to `apps/web/.env.local` and fill in your Supabase and Battle.net Developer credentials.
2. Install dependencies and verify the workspace:

```powershell
pnpm install
pnpm typecheck
pnpm test
pnpm dev
```
