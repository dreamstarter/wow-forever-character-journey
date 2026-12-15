# HearthAndTrail (WoW: Forever Addon)

Zero-UI chronological journey recorder for **World of Warcraft: Forever**. Captures leveling milestones, zone transitions, quest turn-ins, Uncommon+ loot, gold changes, deaths (with automatic Hardcore `DEATH` snapshots and `Screenshot()` triggers), and 19-slot gear/talent snapshots into `SavedVariables\HearthAndTrail.lua`.

## Local Installation

### Option 1 — PowerShell Helper (Windows)

From the repository root:

```powershell
# Auto-detect your World of Warcraft _forever_ folder and install:
powershell -ExecutionPolicy Bypass -File scripts/install-addon.ps1

# Or pass your World of Warcraft root directory explicitly:
powershell -ExecutionPolicy Bypass -File scripts/install-addon.ps1 -WowPath "C:\Program Files (x86)\World of Warcraft"

# Or build a distributable zip at dist/HearthAndTrail.zip:
pnpm addon:package
```

### Option 2 — Manual Copy

Copy this `HearthAndTrail` folder into:

```text
<World of Warcraft>\_forever_\Interface\AddOns\HearthAndTrail\
```

Verify the folder directly contains `HearthAndTrail.toc`, `Utils.lua`, `Snapshot.lua`, `Events.lua`, and `Core.lua`.

If the client flags out-of-date interface versions on patch day, enable **Load out of date AddOns** on the character select AddOns screen.

## Slash Commands

| Command | Action |
| :--- | :--- |
| `/hat` or `/hat status` | Print version, `{REGION}:{FirstName}-{Surname}`, ruleset tag, level, gold, `/played`, and counts. |
| `/hat screenshot [note]` | Trigger `Screenshot()` and record a timestamped anchor event for cloud correlation. |
| `/hat autoshot [on\|off]` | Toggle or set automatic `Screenshot()` on level-up (default: `ON`). |
| `/hat loot [2\|3\|4\|uncommon\|rare\|epic]` | Set minimum loot quality recorded in `SavedVariables` (default: `Uncommon+`). |
| `/hat ruleset [normal\|pvp\|rp\|rp-pvp\|hardcore]` | Override auto-detected ruleset for the current character. |
| `/hat snapshot` | Force an immediate 19-slot equipment + talent snapshot. |
| `/hat prune-synced [confirm]` | Trim older local `SavedVariables` events/snapshots while preserving monotonic sequence IDs. |
| `/hat help` | List all available commands. |

## Verification Checklist Inside WoW: Forever

1. Log into a character and run `/hat status` — verify no Lua errors occur and character identity is `{REGION}:{FirstName}-{Surname}`.
2. Move across a zone boundary, loot an Uncommon+ item, equip/swap a piece of gear, and run `/hat screenshot testing`.
3. `/reload` or log out to flush `WTF\Account\<ACCOUNT>\SavedVariables\HearthAndTrail.lua` and check that `_forever_\Screenshots\` contains the `.jpg` file.
