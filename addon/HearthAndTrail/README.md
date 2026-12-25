# HearthAndTrail (WoW: Forever Addon — v0.10.0 / Interface 16001)

Zero-UI chronological journey recorder for **World of Warcraft: Forever (`1.60.1`)**. Captures leveling milestones, zone transitions, quest turn-ins, Uncommon+ loot, gold changes, guild name/rank (`PLAYER_GUILD_UPDATE`), deaths (with automatic Hardcore `DEATH` snapshots and `Screenshot()` triggers), 19-slot gear/talent snapshots, and Account Vault telemetry (equipped bags, cached bank tabs, currencies, professions, reputations, lockouts, and mount/pet counts) into `SavedVariables\HearthAndTrail.lua`.

## Installation

### Option 1 — CurseForge App or Website (Recommended)

Install and keep updated directly from CurseForge (Project `#1877080`):
- **CurseForge:** https://www.curseforge.com/wow/addons/hearth-and-trail

### Option 2 — PowerShell Helper (Windows)

From the repository root:

```powershell
# Auto-detect your World of Warcraft _forever_ folder and install:
powershell -ExecutionPolicy Bypass -File scripts/install-addon.ps1

# Or pass your World of Warcraft root directory explicitly:
powershell -ExecutionPolicy Bypass -File scripts/install-addon.ps1 -WowPath "C:\Program Files (x86)\World of Warcraft"

# Or build a distributable zip at dist/HearthAndTrail.zip:
pnpm addon:package
```

### Option 3 — Manual Copy

Copy this `HearthAndTrail` folder into:

```text
<World of Warcraft>\_forever_\Interface\AddOns\HearthAndTrail\
```

Verify the folder directly contains `HearthAndTrail.toc`, `Utils.lua`, `Database.lua`, `Migration.lua`, `Screenshot.lua`, `Snapshot.lua`, `Vault.lua`, `Events.lua`, `Export.lua`, `ExportUI.lua`, `Core.lua`, and `Libs/`.

If the client flags out-of-date interface versions on patch day, enable **Load out of date AddOns** on the character select AddOns screen.

## Slash Commands

| Command | Action |
| :--- | :--- |
| `/hat` or `/ht` (`status`) | Print version, `{REGION}:{FirstName}-{Surname}`, `<Guild>`, ruleset tag, level, gold, `/played`, pending screenshots, last `SavedVariables` write time, Vault summary, and cold-start warnings. |
| `/ht export` | Open the compressed Chronicle export modal (`HT1:` JSON + `LibDeflate` Zlib + Base64) for pasting into `/import`. |
| `/hat vault` | Immediately scan equipped bags, cached bank (when open), currencies, professions, reputations, and lockouts. |
| `/hat screenshot [note]` | Trigger a combat-safe clean screenshot and record a timestamped anchor event for cloud correlation. |
| `/hat autoshot [on\|off\|clean\|boss\|epic]` | Toggle or configure automatic screenshots on level-up, boss kills, epic+ drops, and clean HUD alpha hiding. |
| `/hat loot [2\|3\|4\|uncommon\|rare\|epic]` | Set minimum loot quality recorded in `SavedVariables` (default: `Uncommon+`). |
| `/hat ruleset [normal\|pvp\|rp\|rp-pvp\|hardcore]` | Override auto-detected ruleset for the current character. |
| `/hat snapshot` | Force an immediate 19-slot equipment + talent snapshot. |
| `/hat prune-synced [confirm]` | Trim older local `SavedVariables` events/snapshots while preserving monotonic sequence IDs. |
| `/hat help` | List all available commands. |

## Verification Checklist Inside WoW: Forever

1. Log into a character and run `/hat status` — verify no Lua errors occur and character identity is `{REGION}:{FirstName}-{Surname}`.
2. Move across a zone boundary, loot an Uncommon+ item, equip/swap a piece of gear, and run `/hat screenshot testing`.
3. `/reload` or log out to flush `WTF\Account\<ACCOUNT>\SavedVariables\HearthAndTrail.lua` and check that `_forever_\Screenshots\` contains the `.jpg` file.
