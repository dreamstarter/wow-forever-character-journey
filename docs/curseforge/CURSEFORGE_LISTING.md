# CurseForge Submission & Listing Guide — Hearth and Trail

This document contains copy-pasteable store text, moderation notes, and step-by-step instructions to list **HearthAndTrail** under the **WoW: Forever** game flavor on CurseForge.

---

## 1. License Recommendation

**Selected License:** **MIT License** ([`LICENSE`](../../LICENSE) at repository root + bundled in `HearthAndTrail.zip`).

* **Why MIT?**
  * Publicly hosting the project on GitHub and integrating cleanly with Battle.net OAuth / Battle.net community APIs pairs naturally with a permissive open-source license.
  * **MIT** allows other WoW addon authors to read, learn from, or fork fixes while keeping your attribution (`Copyright (c) 2026 Hearth and Trail Contributors`) intact.
  * Matches CurseForge's `MIT License` dropdown cleanly and pairs cleanly with `BigWigsMods/packager`.
* **Alternatives if you ever prefer:**
  * **GPL-3.0:** Same open-source transparency, plus requires forks/derivatives to stay open-source under GPL-3.0.
  * **All Rights Reserved:** Keeps source closed/proprietary on CurseForge, though your GitHub repository is already public.

---

## 2. CurseForge Project Form Fields

* **Game:** `World of Warcraft`
* **Game Flavor (File Release):** `Forever` (`1.60.1` / Interface `16001`)
* **Project Name:** `Hearth and Trail`
* **Project Icon:** [`docs/curseforge/icon-512.png`](./icon-512.png) (must be square PNG, `>= 400×400`)
* **License:** `MIT License`
* **Primary Category:** `Map & Minimap`
* **Secondary Categories:** `Achievements`, `Miscellaneous`
* **Source Code URL:** `https://github.com/dreamstarter/wow-forever-character-journey`
* **Website / Issue Tracker URL:** `https://hearth-and-trail.vercel.app`

### Short Summary (Copy & Paste)

> Zero-UI journey recorder for WoW: Forever — captures leveling milestones, 19-slot gear, quests, loot, gold, and Hardcore deaths to SavedVariables.

---

## 3. Moderation-Safe CurseForge Description (Markdown)

> ⚠️ **CurseForge Moderation Reminder:** Never paste direct `.zip`, `.exe`, or GitHub Release installer download links inside the CurseForge description or package scripts inside the uploaded zip. Upload `dist/HearthAndTrail.zip` directly on CurseForge and link only to the web companion homepage (`https://hearth-and-trail.vercel.app`).

Copy and paste everything below into the CurseForge **Description** editor:

```markdown
# Hearth and Trail — WoW: Forever Journey & Hardcore Chronicle

**HearthAndTrail** is a lightweight, zero-UI, zero-taint chronological journey recorder purpose-built for **World of Warcraft: Forever (`1.60.1`)**.

Every time you level up, cross a zone border, enter a dungeon, turn in a quest, loot Uncommon+ gear, gain/spend gold, or equip an upgrade, Hearth and Trail quietly writes a compact timestamped record into `SavedVariables\HearthAndTrail.lua`—with **zero screen clutter during combat or leveling**.

---

## What It Captures Automatically

- **Leveling Milestones & `/played` Velocity:** Records every `PLAYER_LEVEL_UP` alongside exact zone coordinates (`C_Map.GetPlayerMapPosition` + `GetInstanceInfo()` dungeon fallback) and `/played` timestamps.
- **19-Slot Equipment & Talent Snapshots:** Scans your equipped gear (including Forever custom item names, qualities, and item levels) and Patch 12.0 talent specializations. Preserves your last known equipped set across `PLAYER_LOGOUT` teardown.
- **Notable Loot & Quest Turn-Ins:** Logs configurable loot quality drops (`Uncommon+` by default) and resolved quest titles (`QUEST_TURN_IN`).
- **Hardcore Mode Emphasis:** Auto-detects Hardcore characters, triggers a final `Screenshot()` on `PLAYER_DEAD` (with combat-lockdown-safe `pcall` killer capture), and records a dedicated `DEATH` snapshot for Memorial cards.
- **Monotonic Sync Sequences:** Safe against empty/cold-start `SavedVariables` overwrites, with built-in pruning (`/hat prune-synced`) that keeps sequence numbers continuous.
- **Account Vault Telemetry (`v0.4.0`):** Safely records equipped bags, cached bank contents (when visiting a bank), currencies, professions, faction standings, dungeon/raid lockouts, and mount/pet counts for the private cross-alt Account Vault on the web companion.

---

## Slash Commands (`/hat`)

| Command | Action |
| :--- | :--- |
| `/hat` or `/hat status` | Display addon version, realmless `{REGION}:{FirstName}-{Surname}` ID, ruleset, level, gold, `/played`, pending screenshots, last `SavedVariables` write, Vault summary, and any cold-start/buffer warnings. |
| `/hat vault` | Immediately scan bags, cached bank, currencies, professions, reputations, and lockouts. |
| `/hat screenshot [note]` | Trigger `Screenshot()` and record a timestamped anchor event. |
| `/hat autoshot [on\|off]` | Toggle automatic `Screenshot()` on level-up (default: `ON`). |
| `/hat loot [2\|3\|4\|uncommon\|rare\|epic]` | Set minimum loot quality threshold (default: `Uncommon+`). |
| `/hat ruleset [normal\|pvp\|rp\|rp-pvp\|hardcore]` | Override auto-detected WoW: Forever ruleset for the current character. |
| `/hat snapshot` | Capture an immediate 19-slot gear and talent snapshot. |
| `/hat prune-synced [confirm]` | Trim older local `SavedVariables` entries once backed up while preserving monotonic sequence IDs. |
| `/hat help` | Print all slash commands in chat. |

---

## Optional Web Chronicle Companion

Visit **[hearth-and-trail.vercel.app](https://hearth-and-trail.vercel.app)** to turn your local `SavedVariables\HearthAndTrail.lua` and `_forever_\Screenshots\` into:
- An interactive **Azeroth Trail Map** color-coded by level bracket
- A **Milestone Story Feed** with correlated Screenshot Lightbox & personal journal notes
- A **Time Machine** gear & treasury scrubber across every level
- Battle.net Forever Armory enrichment (Professions, Talents, Reputations, Achievements)
- A dedicated **Hall of the Fallen** Memorial gallery for Hardcore heroes

---

## Performance & Combat Safety

- Zero persistent frames, zero `OnUpdate` polling loops, and `pcall`-guarded event handlers during Forever combat lockdown.
- Minimal memory footprint (`SavedVariables` pruning supported via `/hat prune-synced`).
```

---

## 4. Recommended Screenshot Gallery (Upload 3–4 Shots)

1. **In-Game `/hat status` Chat Output:** Clean screenshot showing `[Hearth & Trail] v0.4.0 | US:Character-Surname [Ruleset] (Lv ...)` and sync telemetry in WoW: Forever.
2. **Chronicle Split View (Azeroth Map + Story Feed):** Show your traveled route pins alongside milestone cards and screenshot thumbnails.
3. **19-Slot Paper-Doll & Character Sheet Tab:** Showcase equipped Forever items, Armory talents, professions, and reputations.
4. **Hardcore Memorial Card / Hall of the Fallen** *(optional if showcasing Hardcore support)*.

---

## 5. Step-by-Step CurseForge Portal & CI Setup

### Initial Submission

1. Sign in at `https://authors.curseforge.com/` and click **Start a Project** → **World of Warcraft** → **Addons**.
2. Paste the fields and description above, upload [`icon-512.png`](./icon-512.png), and set License to **MIT License**.
3. Upload **`dist/HearthAndTrail.zip`** (built by `pnpm addon:package`, containing **only** `.toc`, `.lua`, and `LICENSE`).
4. Under **Game Versions**, select **WoW: Forever (`1.60.1`)**.
5. Paste the `v0.4.0` / `v0.7.0` section from [`CHANGELOG.md`](../../CHANGELOG.md) as the file changelog and submit for moderation review.

### Enable One-Click Auto-Publishing (Approved Project ID: `1877080`)
The project has been approved on CurseForge with numeric **Project ID `1877080`**:
1. [`addon/HearthAndTrail/HearthAndTrail.toc`](../../addon/HearthAndTrail/HearthAndTrail.toc) is wired with `## X-Curse-Project-ID: 1877080`.
2. GitHub repository variable `CURSEFORGE_PROJECT_ID` is configured as `1877080`.
3. Generate a CurseForge API Token in your CurseForge Account Settings → API Tokens and add it as GitHub repository secret **`CF_API_KEY`** (via `gh secret set CF_API_KEY` or **Settings → Secrets and variables → Actions**).
4. Any future `git tag v0.x.y && git push origin v0.x.y` will automatically publish the addon zip to **CurseForge** (`.github/workflows/release-curseforge.yml`) alongside the standalone Windows Sync Watcher release on **GitHub Releases** (`.github/workflows/release-watcher.yml`).
