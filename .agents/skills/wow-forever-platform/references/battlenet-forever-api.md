# Battle.net Forever API Reference

Verified behavior against live US **WoW: Forever (`1.60.1`)** endpoints.

## 1. Namespaces & Required Pattern

| Purpose | Namespace | Endpoint | Notes |
| :--- | :--- | :--- | :--- |
| Ruleset Index | `dynamic-forever-{region}` | `/data/wow/ruleset/index` | Returns `{ rulesets: [{ id, key }] }` **without `name`/`slug`**. |
| Ruleset Detail | `dynamic-forever-{region}` | `/data/wow/ruleset/{id}` | Resolve each ID to get `name` (`PvP`, `Normal`, `Roleplay`, `Roleplay PvP`). |
| Account Roster | `profile-forever-{region}` | `/profile/user/wow` | Requires user OAuth token (`wow.profile`). Characters include `surname` and `character.href` (`/profile/wow/character/{first}-{surname}`) — read both so real surnames don't get replaced with a fallback. Sets `bnet_verified_owner = true`. |
| Character Summary | `profile-forever-{region}` | `/profile/wow/character/{slug}` | `404` if `< Level 10`, never logged out, or privacy disabled. |
| Character Media | `profile-forever-{region}` | `.../character-media` | Live Forever assets: `avatar`, `avatar-sd`, `main-raw`, `main-sd-raw`. |
| Equipment | `profile-forever-{region}` | `.../equipment` | **Omits `item_level`** — hydrate via `static_items` cache. |
| Specs / Profs / Rep / Ach | `profile-forever-{region}` | `.../specializations`, `.../professions`, `.../reputations`, `.../achievements` | Store in `character_snapshots.bnet_extras` (`source = 'blizzard_api'`). |
| Static Item & Media | `static-1.60.1_70399-forever-{region}` | `/data/wow/item/{id}`, `/data/wow/media/item/{id}` | **Must be version-pinned** (`BNET_FOREVER_STATIC_NAMESPACE_*`); generic `static-forever-{region}` returns `403`. |

## 2. Known Forever API Quirks & Handling

1. **Missing Static Item IDs (`404`):** Live Forever equipment (e.g., Forever-custom or upgraded items) can occasionally `404` on `/data/wow/item/{id}` even with the active version-pinned namespace (observed 10/17 hydrated, 7 failed on Lv 51 test character). Always use `Promise.allSettled` and degrade gracefully to item name/ID rather than failing character hydration.
2. **404 Diagnostics (`< Level 10` vs Privacy):**
   - Local `current_level < 10` -> set `bnet_sync_status = 'under_level_10'` and show calm badge (`"Armory unlocks at Level 10"`).
   - Local `current_level >= 10` -> set `bnet_sync_status = 'privacy_or_404'` and show 3-step checklist (logged out completely, "Community Sites and Apps" enabled, 20–40 min Armory delay).
3. **20–40 Min Armory Sync Lag:** Never downgrade local progress from a lagged Blizzard response. Use `GREATEST(current_level, profile.level)`, store Blizzard payloads as `source = 'blizzard_api'` snapshots stamped by `last_login_timestamp`, and enforce a 5-minute manual refresh cooldown unless `force: true`.
4. **Classic 19-Slot Mapping:** Map Blizzard `slot.type` to addon numeric slot strings (`HEAD -> "1"`, ..., `MAIN_HAND -> "16"`, `OFF_HAND -> "17"`, `RANGED/RELIC -> "18"`, `TABARD -> "19"`) so Paper-Doll diffs compare addon and Armory snapshots uniformly.
