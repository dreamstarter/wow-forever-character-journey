---
name: wow-forever-platform
description: >-
  Use this skill whenever working on WoW: Forever rulesets (Normal, PvP, RP, RP-PvP, Hardcore),
  realmless character slugs, Hardcore survival/memorial UI, Battle.net Forever API endpoints or
  static namespace caching, or the HearthAndTrail WoW 1.60.1 (Patch 12.0) Lua addon.
---

# WoW: Forever Platform Guide

Reference this skill before modifying ruleset handling, Battle.net Forever API hydration, Hardcore lifecycle/memorial logic, or `addon/HearthAndTrail/`.

## 1. WoW: Forever Ruleset Taxonomy & Normalization

WoW: Forever has **no realms** — characters belong to a **region** + **ruleset**. Verified live `dynamic-forever-us` ruleset IDs and slugs:

| Battle.net `ruleset_id` | Battle.net `name` | Normalized `ruleset_slug` | `is_hardcore` | UI Badge Palette (`docs/DESIGN.md`) |
| :---: | :--- | :--- | :---: | :--- |
| `1` | `PvP` | `pvp` | `false` | `#9A3412` bg / `#FED7AA` text |
| `2` | `Normal` | `normal` | `false` | `#1E3A5F` bg / `#BFDBFE` text |
| `3` | `Roleplay` | `rp` | `false` | `#1E3A5F` bg / `#BFDBFE` text |
| `15` | `Roleplay PvP` | `rp-pvp` | `false` | `#9A3412` bg / `#FED7AA` text |
| `5` *(seeded fallback)* | `Hardcore` | `hardcore` | `true` | `#B91C1C` bg / `#FECACA` text |

### Ruleset Normalization & Sync Rules

- Check **both** `"roleplay"` + `"pvp"` before matching `"roleplay"` or `"pvp"` alone so `"Roleplay PvP"` normalizes to `rp-pvp` instead of `rp` or `pvp`.
- Blizzard's `/data/wow/ruleset/index` returns **nameless** ID references (`{ id: 1 }`, `{ id: 15 }`, `{ id: 3 }`, `{ id: 2 }`) and may omit `Hardcore` (`5`) when seasonal/hardcore rulesets are inactive on an index call:
  - Always resolve nameless entries with `GET /data/wow/ruleset/{id}`.
  - When updating `static_rulesets`, delete/replace **only** rows conflicting on the returned `ruleset_id` or `slug` inside a transaction — never wipe seeded `hardcore` (`5`).

## 2. Realmless Character Identity & Public URLs

- Canonical addon key: `{REGION}:{FirstName}-{Surname}` (e.g., `US:Lunicide-Moonweaver`).
- Battle.net & web slug: lowercase `{firstname}-{surname}` (`lunicide-moonweaver`). Handle Forever API names separated by `-` or spaces cleanly.
- **Public URL Gating:**
  - `/c/[region]/[slug]`: requires `is_public = true AND bnet_verified_owner = true` (enforced by unique partial index `characters_public_canonical_slug_uidx`, preventing slug squatting by unverified accounts).
  - `/c/s/[share_id]`: unguessable UUID share route for `< Level 10` characters or unverified public chronicles.
  - Spectator mode hides owner-only note editors, Refresh/Hydrate buttons, privacy toggles, and Sync Center links.

## 3. Hardcore Emphasis & Lifecycle (`is_hardcore`, `hc_status`)

- **Ingestion (`ingestSyncPayload`):** Any `DEATH` event on a Hardcore character (`isHardcore || rulesetSlug === 'hardcore'`) automatically sets `hc_status = 'fallen'` and populates `fallen_at`, `fallen_event_id`, `fallen_level`, `fallen_zone`, and `fallen_killer` (`"Unknown"` fallback) using `COALESCE` so repeat syncs **never** overwrite the original death record.
- **Living Hardcore UI:** Crimson-rimmed portrait frame, **`Hardcore • Alive`** skull badge, survival `/played` counter, and a **`Hardcore Only`** filter on `/`.
- **Fallen Hardcore UI:** Somber obsidian/crimson banner (`"Fallen at Level X in Zone"`), **Final Moments Memorial Card** (death screenshot + Lightbox, killer attribution, 1-click jump to `DEATH` snapshot, glowing crimson skull map beacon, owner epitaph), and `/hall-of-the-fallen` (`My Fallen` + `Community Memorials`).

## 4. Detailed References

- **Battle.net Forever API Quirks, Hydration & Static Namespaces:** Read [references/battlenet-forever-api.md](./references/battlenet-forever-api.md).
- **WoW: Forever 1.60.1 (Patch 12.0) Addon Security & SavedVariables Rules:** Read [references/addon-12-0-safety.md](./references/addon-12-0-safety.md).
