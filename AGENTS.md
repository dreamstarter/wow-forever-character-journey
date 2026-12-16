# Hearth and Trail — Workspace Rules

## Project Identity & Locked Decisions

- **Brand & Naming:** **Hearth and Trail** (`@hearth-and-trail/shared`, `HearthAndTrail` Lua addon with `/hat` commands and `HearthAndTrailDB`, sync tokens prefixed `hat_sync_`, Phase 4 backups in `.hearth-and-trail-backups/`).
- **Sharing & Auth:** Multi-user with public read-only Chronicles (`/c/[region]/[slug]` for Battle.net-verified characters, `/c/s/[share_id]` for `< Level 10` or unverified sharing), enforced via Supabase RLS and `is_public`.
- **Hardcore Emphasis:** First-class Hardcore treatment (`is_hardcore`, `hc_status: alive | fallen`, `fallen_*` metadata, Final Moments Memorial Card, `/hall-of-the-fallen`).
- **Database ORM:** **Drizzle ORM** (`drizzle-orm` + `postgres.js` with `{ prepare: false }` for Supabase Transaction Pooler).
- For any task involving WoW: Forever rulesets, Battle.net Forever APIs, or the Lua addon, read `.agents/skills/wow-forever-platform/SKILL.md`.

## Windows PowerShell 5.1 & Local Environment

- **Shell Syntax:** Commands run in **Windows PowerShell 5.1**. Use `;` and check `$LASTEXITCODE` — never use `&&` or `||`.
- **`pnpm` PATH:** Always prepend `$env:PATH = "$env:APPDATA\npm;$env:PATH";` before `pnpm` commands.
- **WoW: Forever Install Path:** User's client lives at `G:\World of Warcraft\_forever_` (addons at `G:\World of Warcraft\_forever_\Interface\AddOns\HearthAndTrail`, `SavedVariables` at `G:\World of Warcraft\_forever_\WTF\Account\DREAMSTARTER\SavedVariables\HearthAndTrail.lua`). Use `scripts/install-addon.ps1` to install addon changes.
- **Standalone Sync Watcher (`apps/sync-watcher`):** Active Windows background daemon + interactive Setup Wizard (`HearthAndTrail-SyncWatcher.exe`). Use `pnpm watcher:package` (`scripts/build-watcher-release.ps1`) to bundle the standalone release zip (`dist/HearthAndTrail-SyncWatcher-win64.zip`).
- **CurseForge & Package Manager:** Live CurseForge addon at `https://www.curseforge.com/wow/addons/hearth-and-trail` (Project `#1877080`), packaged automatically on `v*` tags via root `.pkgmeta` and `.github/workflows/release-curseforge.yml`. Root `package.json` pins `"packageManager": "pnpm@12.29.0"` — run `pnpm install --lockfile-only` if updating `packageManager` so CI `--frozen-lockfile` stays in sync.
- **Vercel CLI:** Run Vercel CLI via `Push-Location apps/web; npx --yes vercel@latest ...; Pop-Location`.

## Next.js & Monorepo Guardrails

- **Browser-Safe Shared Imports:** Never import root `@hearth-and-trail/shared` inside `"use client"` components (it re-exports Node `node:crypto` hashing). Always use browser-safe subpaths:
  - `@hearth-and-trail/shared/lua-parser`
  - `@hearth-and-trail/shared/canonical`
  - `@hearth-and-trail/shared/screenshots`
  - `@hearth-and-trail/shared/coords`
  - `@hearth-and-trail/shared/combat-log`
  - `@hearth-and-trail/shared/compat`
  - `@hearth-and-trail/shared/vault`
- **Next.js Dynamic Route Segments:** Under `apps/web/src/app/api/characters/`, always use `[region]/[slug]/...` (`refresh`, `timeline`, `snapshots`). Never add sibling dynamic routes with a different slug name such as `[id]`.
- **Stale `.next` Types:** If you remove or rename Next.js routes, delete `apps/web/.next` before running `tsc --noEmit`.

## Supabase Security Invariants

- Enable **RLS on every table** in `public`. Wrap auth lookups as `(select auth.uid())` and target `TO authenticated` / `TO anon` explicitly (never use `auth.role()`).
- Verify users on the server with `supabase.auth.getClaims()` (never trust `getSession()`).
- Place any `SECURITY DEFINER` function/trigger (e.g., `handle_new_user`) in a non-exposed `private` schema with `SET search_path = ''` and `EXECUTE` revoked from `PUBLIC`, `anon`, and `authenticated`.
- Never log, echo, or commit `apps/web/.env.local` secrets.

## Pre-Commit Verification Gate

Before committing or pushing code changes, verify:
1. `pnpm -r typecheck`
2. `pnpm -r test`
3. `pnpm --filter @hearth-and-trail/web lint`
4. `pnpm --filter @hearth-and-trail/web build`
5. `pnpm addon:package` (whenever `addon/` files change; automatically syncs both `dist/HearthAndTrail.zip` and `apps/web/public/downloads/HearthAndTrail.zip`, and run `luac -p addon/HearthAndTrail/*.lua` if Lua is installed or test load in WoW: Forever)
6. `pnpm watcher:package` (whenever `apps/sync-watcher/` or bundled `addon/` files change)
7. `pnpm test:rls` (whenever database schema, migrations, or Supabase RLS policies change)
