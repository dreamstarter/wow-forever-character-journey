# Hearth and Trail Repository Instructions

## Project and workspace

- Hearth and Trail is a pnpm monorepo for a WoW: Forever character Chronicle:
  - `addon/HearthAndTrail/`: Lua addon that writes `HearthAndTrailDB` SavedVariables and milestone screenshots.
  - `apps/web/`: Next.js 15 App Router application, Supabase auth/storage, and Drizzle/PostgreSQL APIs.
  - `apps/sync-watcher/`: Windows Node.js watcher for SavedVariables and screenshots.
  - `packages/shared/`: browser-safe parser, schemas, hashing, screenshot correlation, coordinate, and combat-log utilities.
- Brand/package names are locked: `HearthAndTrail`, `/hat`, `HearthAndTrailDB`, `@hearth-and-trail/shared`, `hat_sync_` sync tokens, and `.hearth-and-trail-backups/`.
- Run pnpm commands from the repository root on Windows PowerShell. Before invoking pnpm, prepend the pnpm global bin directory:
  ```powershell
  $env:PATH = "$env:APPDATA\npm;$env:PATH";
  ```
- Use Windows PowerShell 5.1 syntax: chain independent commands with `;`, check `$LASTEXITCODE` after native commands, and do not use `&&` or `||`.
- Run Vercel CLI commands from the web application directory:
  ```powershell
  Push-Location apps/web; npx --yes vercel@latest ...; Pop-Location
  ```
- This repository has strict Windows, monorepo, and WoW: Forever conventions in `AGENTS.md`; follow `AGENTS.md` for workspace-wide changes.

## Build, test, lint, and database commands

```powershell
pnpm install
pnpm dev                         # Next.js web app
pnpm build                       # Web production build
pnpm start                       # Run the built web app
pnpm typecheck                   # All workspace packages
pnpm test                        # All workspace test suites
pnpm lint                        # Web ESLint only
pnpm verify:env                  # Verify web environment and service connections
pnpm test:rls                    # Live rolled-back Postgres RLS isolation tests
pnpm db:generate                 # Generate Drizzle migrations
pnpm db:migrate                  # Apply migrations
pnpm db:studio                   # Open Drizzle Studio
pnpm addon:package               # Package and sync the addon zip
pnpm watcher:package             # Package the Windows sync-watcher release
pnpm watcher:start               # Run the watcher
pnpm watcher:once                # Run one watcher sync pass
```

Run one Vitest file directly:

```powershell
pnpm --filter @hearth-and-trail/web exec vitest run src/lib/battlenet/client.test.ts
pnpm --filter @hearth-and-trail/shared exec vitest run src/lua-parser/lua-parser.test.ts
pnpm --filter @hearth-and-trail/sync-watcher exec vitest run src/backup.test.ts
```

Before committing or pushing:

1. `pnpm -r typecheck`
2. `pnpm -r test`
3. `pnpm --filter @hearth-and-trail/web lint`
4. `pnpm --filter @hearth-and-trail/web build`
5. `pnpm addon:package` for changes under `addon/`
6. `pnpm watcher:package` for changes under `apps/sync-watcher/` or when bundled addon files change
7. `pnpm test:rls` when schema, migrations, or RLS policies change

When a Lua addon file changes, package with `pnpm addon:package`. If `luac` is available, syntax-check with `luac -p addon/HearthAndTrail/*.lua`. The active local client and SavedVariables paths are documented in `AGENTS.md`.

## Architecture

### Sync and ingestion pipeline

The data flow is: Lua SavedVariables and screenshots -> shared parser/correlation -> sync API -> Drizzle/Supabase; Battle.net API enrichment can run separately.

- `addon/HearthAndTrail/` records events and snapshots in `HearthAndTrailDB`, including defensive cold-start initialization, `/played` calibration, zone and combat data, equipment, and `/reload` or logout snapshots.
- `packages/shared/src/lua-parser/` contains a tokenizer and recursive-descent parser for literal SavedVariables Lua tables. It is intentionally not `eval`-based. Parsed data is validated through Zod schemas in `packages/shared/src/schemas/`.
- Browser sync lives in `apps/web/src/lib/sync/browser/`; the background sync implementation lives in `apps/sync-watcher/src/`.
- Both sync clients produce the same normalized payload and use deterministic SHA-256 `eventHash` and snapshot hashes for idempotency.
- `apps/web/src/app/api/sync/events/route.ts` and `apps/web/src/lib/sync/ingest-service.ts` append history using character-plus-hash uniqueness. Empty or partial local input must never truncate cloud history.
- Screenshots are correlated to events by `screenshotRequestedAt` within roughly +/-5 seconds, resized/transcoded to WebP, uploaded through signed storage URLs, and committed as screenshot metadata.

### Web application and database

- The Next.js UI and API routes are in `apps/web/src/app/`.
- Feature/domain logic is primarily in `apps/web/src/lib/`; keep route handlers thin and reusable.
- Drizzle configuration is in `apps/web/src/db/index.ts` and the table definitions are in `apps/web/src/db/schema.ts`. PostgreSQL access uses `postgres(connectionString, { prepare: false })` for Supabase Transaction Pooler compatibility.
- Schema migrations are SQL files under `apps/web/src/db/migrations/`.
- Public Chronicle routes use `apps/web/src/app/c/[region]/[slug]/` for verified public characters and `apps/web/src/app/c/s/[share_id]/` for sub-Level-10 or unverified sharing.
- Community & owner-only routes include `/vault` (strictly owner-only Account Vault), `/u/[handle]` (opted-in public rosters), `/g/[region]/[faction]/[guild_slug]` (realmless Guild Chronicles), `/leaderboards` (moderated opt-in boards), `/combat-logs`, and `/api/og/milestone`.
- API character routes are nested under `apps/web/src/app/api/characters/[region]/[slug]/`; do not introduce sibling routes using `[id]` or another slug parameter name.

### Battle.net and character identity

- WoW: Forever is realmless: character identity is region plus slug, normalized from `{FirstName}-{Surname}`.
- The Battle.net integration distinguishes profile, dynamic ruleset, and static namespaces and caches static item/ruleset data. Read `.agents/skills/wow-forever-platform/references/battlenet-forever-api.md` before changing Forever API hydration or static namespace behavior.
- Ruleset normalization must check `"roleplay" + "pvp"` before standalone `"roleplay"` or `"pvp"` so Roleplay PvP remains `rp-pvp`.
- Nameless dynamic ruleset index entries must be resolved by ruleset ID; preserve the seeded Hardcore ruleset and replace only conflicting ruleset rows.

## Key conventions

- Do not import the root `@hearth-and-trail/shared` package in `"use client"` components. It re-exports Node hashing code. Use the browser-safe subpaths:
  - `@hearth-and-trail/shared/lua-parser`
  - `@hearth-and-trail/shared/canonical`
  - `@hearth-and-trail/shared/screenshots`
  - `@hearth-and-trail/shared/coords`
  - `@hearth-and-trail/shared/combat-log`
  - `@hearth-and-trail/shared/compat`
  - `@hearth-and-trail/shared/vault`
- Public Chronicle & directory behavior is gated by decoupled privacy flags (`is_public` for direct links, plus `allow_directory_listing`, `guild_opt_in`, and `leaderboard_opt_in`), Battle.net owner verification, region/slug uniqueness, and share IDs. Spectator views must not expose owner-only editing, refresh/hydration, privacy, or sync controls.
- Hardcore is represented by `is_hardcore`, `hc_status` (`alive | fallen`), and `fallen_*` metadata. A `DEATH` event on a Hardcore character is first-death metadata and must not overwrite an existing death record.
- Supabase RLS is required on public tables. Server auth must use `supabase.auth.getClaims()`; do not use `getSession()` as an authentication check. Auth lookups should use `(select auth.uid())`; never use `auth.role()`.
- Any `SECURITY DEFINER` function or trigger belongs in `private`, with `SET search_path = ''`, revoked execution, and explicit non-exposed schema placement.
- Never commit or log `apps/web/.env.local` secrets.
- For addon work, read `.agents/skills/wow-forever-platform/SKILL.md` and `.agents/skills/wow-forever-platform/references/addon-12-0-safety.md`. Preserve defensive `SavedVariables` initialization and never wipe existing character data on a cold-start or partial file.
- If route names or Next.js dynamic segments are removed or renamed, delete `apps/web/.next` before running `tsc --noEmit` because stale generated route types can otherwise break validation.
