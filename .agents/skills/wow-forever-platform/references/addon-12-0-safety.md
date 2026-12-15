# WoW: Forever 1.60.1 (Patch 12.0 Security Architecture) Addon Safety

Verified live in-game on WoW: Forever (`1.60.1`) with `US:Lunicide-Moonweaver`.

## 1. Hard Forbidden APIs & Patterns (Taint / Blocked Action Popups)

WoW: Forever runs on Patch 12.0's hardened UI security model:

- **NEVER register `COMBAT_LOG_EVENT_UNFILTERED` or call `CombatLogGetCurrentEventInfo()`.** Doing so triggers `"HearthAndTrail has been blocked from an action only available to the Blizzard UI"` on login/combat — even when wrapped inside `pcall()`.
- **NEVER overwrite Blizzard FrameXML globals** (e.g., `ChatFrame_DisplayTimePlayed`). Tainting global chat/UI functions triggers secure-call blocks.
- **Keep Lua 5.1 safe:** Wrap potentially nil/secret Classic vs 12.0 calls in `HT.SafeCall` and check `HT.IsSecretValue` / `HT.SafeNumber` / `HT.SafeString`.

## 2. Observed 1.60.1 Runtime Quirks

1. **Killer Attribution on `PLAYER_DEAD`:** Without CLEU, read `UnitExists("target")`, `UnitCanAttack("player", "target")`, `UnitName("target")` safely via `pcall`/`SafeString`, falling back cleanly to `"Unknown"`.
2. **Legacy Talents API Returns `nil`:** On Forever `1.60.1`, `GetNumTalentTabs()` returns `nil`. Treat addon `talents` as optional and rely on Battle.net `/specializations` (with optional future `C_ClassTalents` / `C_Traits` support).
3. **Mixed Lua Table Serialization:** WoW serializes `snapshots[n].equipment` with positional entries (`1..16`) followed by explicit indices (`[19] = { ... }`). Parsers in `@hearth-and-trail/shared/lua-parser` must preserve 1-based positional indices when explicit keys are also present.
4. **Cold-Start Wipe Protection:** WoW: Forever can fail to load `SavedVariables` on cold start (`nil`) and overwrite on logout. Both addon initialization (`HT.EnsureDatabase`) and backend ingestion (`ON CONFLICT DO NOTHING` + empty-file guard) must be strictly non-destructive.

## 3. Packaging & Live Local Verification

- Install locally via `scripts/install-addon.ps1` (auto-detects `G:\World of Warcraft\_forever_\Interface\AddOns\HearthAndTrail`, note PowerShell 5.1 requires `[System.IO.Path]::Combine` + drive existence check instead of `Join-Path`).
- Build distributable zip via `$env:PATH = "$env:APPDATA\npm;$env:PATH"; pnpm addon:package` (`dist/HearthAndTrail.zip`).
- Verify in-game with `/reload` and `/hat status` cleanly producing events/snapshots in `G:\World of Warcraft\_forever_\WTF\Account\DREAMSTARTER\SavedVariables\HearthAndTrail.lua`.
