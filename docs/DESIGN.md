# UX & Visual Design Specification — Hearth and Trail

This document defines the visual identity, information architecture, interactive component behaviors, Hardcore memorial experience, public read-only Chronicle sharing, and accessibility standards for **Hearth and Trail**.

---

## 1. Design Philosophy & Visual Identity

### Aesthetic Direction: *"Archival Azerothian Atlas meets Modern Telemetry"*

The interface should feel like a living cartographer's ledger paired with crisp, legible game analytics—never generic neon SaaS, and never cluttered 2005 skeuomorphic borders.

* **Warm Obsidian & Cartographic Slate Surfaces:** Deep low-glare backgrounds make vibrant class colors, item quality tooltips, map polylines, and in-game screenshots pop cleanly.
* **Restrained Antique Brass Accents:** Used strictly for active states, timeline milestones, and chapter dividers—evoking Classic Azeroth without hurting scannability.
* **Tabular Telemetry:** Every coordinate (`56.42, 47.18`), `/played` duration (`18h 42m`), gold delta, and item level uses `tabular-nums` monospace typography so values never jitter while scrubbing the Time Machine.

### Typography System

| Role | Font Family | Usage |
| :--- | :--- | :--- |
| **Display / Chronicle Headers** | `Cinzel` (or `Cormorant Garamond`) | Character names (`Aldric Stormwind`), level-bracket chapter headings, region/ruleset banners. |
| **UI & Narrative Body** | `Inter` (or `Plus Jakarta Sans`) | Navigation, Story Feed descriptions, tooltip body copy, buttons, forms. |
| **Telemetry & Coordinates** | `JetBrains Mono` | `(x, y)` map coordinates, `/played` timestamps, `G / S / C` coin counts, sync diagnostics. |

### Color & Semantic Token Palette

| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#0B0E14` | Primary page canvas (obsidian slate) |
| `--bg-surface` | `#131822` | Cards, panels, Story Feed entries, Paper-Doll backdrop |
| `--bg-elevated` | `#1A2130` | Popovers, WoW item tooltips, modals, sticky Time Machine dock |
| `--border-subtle` | `#263044` | Hairline dividers and card outlines |
| `--border-brass` | `#A68246` | Active tab indicators, milestone highlights, level-up frames |
| `--text-primary` | `#F1EDE4` | Warm off-white primary text (WCAG AA+ on `#0B0E14` and `#131822`) |
| `--text-secondary` | `#9CA7B8` | Muted metadata, timestamps, zone sublabels |
| `--accent-gold` | `#E5B85C` | Primary CTA highlights, ding stars, active scrubber playhead |
| `--faction-alliance` | `#3B82F6` | Alliance crest badges & subtle border tints |
| `--faction-horde` | `#EF4444` | Horde crest badges & subtle border tints |
| `--ruleset-hardcore` | `#DC2626` | Hardcore skull pill, "Hall of the Fallen" death markers |

#### Authentic WoW Item Quality & Coin Tokens

| Item Quality | Hex | Coin / Ruleset Badge | Hex |
| :--- | :--- | :--- | :--- |
| Poor (Gray) | `#9D9D9D` | Gold Coin (`G`) | `#F5C451` |
| Common (White) | `#FFFFFF` | Silver Coin (`S`) | `#C5CDD8` |
| Uncommon (Green) | `#1EFF00` | Copper Coin (`C`) | `#C87D4B` |
| Rare (Blue) | `#0070DD` | Hardcore Badge | `#B91C1C` bg / `#FECACA` text |
| Epic (Purple) | `#A335EE` | PvP / RP-PvP Badge | `#9A3412` bg / `#FED7AA` text |
| Legendary (Orange) | `#FF8000` | Normal / RP Badge | `#1E3A5F` bg / `#BFDBFE` text |

---

## 2. Information Architecture & Route Map

### Route Structure

| Route | View Name | Primary Purpose |
| :--- | :--- | :--- |
| `/` | **Roster & Chronicle Hub** | Grid of synced & Battle.net-discovered characters (name + surname, ruleset badge, Hardcore alive/fallen status, level, `/played`, last zone, quick "Open Chronicle", "Share", & "Sync" CTAs, plus a **Hardcore Only** filter toggle) and opted-in community showcase. |
| `/c/[region]/[slug]` | **Character Chronicle Workspace** | Core experience combining the **Interactive Azeroth Map**, **Semantic Route & Story Feed**, **Progression & Velocity Charts**, **Sticky Time Machine Scrubber + 19-Slot Paper-Doll & Armory Sheet**, Shareable Milestone Cards, and (for fallen Hardcore heroes) the **Final Moments Memorial Card**. |
| `/c/s/[share_id]` | **Unverified / `< Level 10` Public Chronicle** | Read-only shareable route using an unguessable `share_id` for characters under Level 10 or not yet Battle.net-verified, preventing canonical slug squatting in a multi-user environment. |
| `/u/[handle]` | **Public Player Roster** | Permanent public profile and directory-listed alt showcase at a user's opted-in handle with custom bio. |
| `/g/[region]/[faction]/[guild_slug]` | **Guild Chronicle** | Realmless region+faction guild hub showing opted-in living members, class breakdown, Hardcore fallen guild memorials, and shared guild milestones. |
| `/leaderboards` | **Community Leaderboards** | Opt-in Battle.net-verified progression & Hardcore survival rankings (`Fastest 1–60`, `Fastest Pace 20+`, `Longest Hardcore Survival`, `Active Hardcore Streaks`) with anomaly reporting. |
| `/hall-of-the-fallen` | **Hall of the Fallen (Hardcore Memorial)** | Dedicated memorial gallery of fallen Hardcore heroes (personal + opted-in public chronicles) displaying final level, zone, killer, survival `/played`, final moments screenshot, survival percentiles, and epitaphs. |
| `/compare` | **Alt Velocity Comparator** | Overlay `/played` vs Level curves, death counts, `Gold/hr`, saved comparison presets, and optional `k`-anonymous public cohort medians across multiple selected characters. |
| `/vault` | **Owner-Only Account Vault** | Authenticated private cross-alt hub for bags, cached bank tabs, cross-alt item search, duplicate gear finder, bag/bank capacity gap alerts, currencies, professions, reputations, and raid/dungeon lockouts. |
| `/combat-logs` | **Local Combat Log Analyzer** | Client-side streaming `WoWCombatLog.txt` Web Worker extracting encounter durations, boss kills/wipes, DPS/HPS timelines, and death recaps without uploading raw files. |
| `/sync` | **Sync Center & Setup Wizard** | Five-minute guided setup checklist, Browser File System Access folder connector, Drag-and-Drop & `.bak` recovery fallback, 7-state sync diagnostics, screenshot matching preview, sync run history, and CurseForge / Windows Sync Watcher links. |
| `/settings` | **Account & Privacy Settings** | Battle.net OAuth link/unlink, public handle/roster settings, decoupled per-character privacy controls (`is_public`, directory listing, guild & leaderboard opt-ins), Personal Sync Token management (`hat_sync_...`), and CurseForge / addon download links. |
| `/login` | **Sign In / Create Account** | Email/password sign-in plus Battle.net, Google, and Discord SSO buttons. |

### Public Read-Only Visitor Mode (`/c/[region]/[slug]` & `/c/s/[share_id]`)

* **Clean Spectator Chrome:** Unauthenticated visitors (and non-owners) viewing a character with `is_public = true` see the full interactive Map, Time Machine Scrubber, Paper-Doll, Charts, Story Feed, and Lightbox in read-only mode.
* **Owner-Only Controls Hidden:** Journal `"Add Note"` editors, Battle.net `"Refresh"` buttons, privacy toggles, and Sync Center alerts are hidden from visitors.
* **Visitor Header & CTA Actions:** Displays a **"Copy Chronicle Link"** button, shareable milestone card actions, and the **`PublicChronicleCta`** banner offering **Install via CurseForge**, **Download Windows Sync Watcher + Addon (.zip)**, **Addon Only (.zip)**, and **Open Sync Center**.

### Character Workspace Layout (`/c/[region]/[slug]`)

```text
+------------------------------------------------------------------------------+
| Top Nav: [Hearth & Trail] Roster  Hall of the Fallen  Compare  Sync   [User] |
+------------------------------------------------------------------------------+
| Character Banner: [Avatar] Aldric Stormwind • Lvl 34 Human Paladin           |
| [Normal Ruleset] [Alliance] [21h 14m /played] [14g 22s 10c] [Share] [Refresh]|
+------------------------------------------------------------------------------+
| Workspace Tabs: [ Chronicle Split ]  [ Map Full ]  [ Analytics ]  [ Gear ]   |
+-----------------------------------+------------------------------------------+
| LEFT PANE (Map / Analytics)       | RIGHT PANE (Story Feed / Paper-Doll)     |
|                                   |                                          |
|  Interactive Azeroth Map          |  Chapter: Levels 30–39 (Stranglethorn)   |
|  [EK] [Kalimdor]  Layers: [v]     |  * Ding! Level 34 — Nesingwary's Camp    |
|  • Level-bracket travel polyline  |    [Screenshot Thumb]  21h 14m /played   |
|  • Ding / Death / Dungeon pins    |  * Notable Loot: [Ravager] (Rare)        |
|  • Live Time Machine cursor pin   |  * Killed by: Bhag'thera (Lvl 40)        |
+-----------------------------------+------------------------------------------+
| STICKY TIME MACHINE DOCK (Bottom)                                            |
| [Play/Pause] Mode: [Level 1..60 | Date | /played]  0=====(●)=========60      |
| Active Snapshot: Level 24 • Duskwood • 11h 08m • 4g 15s • [Open Paper-Doll]  |
+------------------------------------------------------------------------------+
```

---

## 3. Detailed Component Specifications

### 3.1 Interactive Azeroth Map (`Leaflet.js`)

* **Projection & Tiles:** Uses `L.CRS.Simple` with custom high-resolution flat tile pyramids (or crisp zoomable image layers) for **Eastern Kingdoms** and **Kalimdor**, plus a toggleable continent switcher.
* **Coordinate Projection (`@hearth-and-trail/shared`):**
  * Addon events store WoW `uiMapID` + zone-local `(x, y)` in `0–100`.
  * Each zone maps to a calibrated bounding box `[minX, minY, maxX, maxY]` on its continent canvas so points render seamlessly across zone borders.
  * Events logged inside dungeons/raids (`instance_id != null`) display a distinct **Dungeon Portal** pin at the instance's overworld entrance with a badge listing all events inside that run.
* **Visual Layers & Filtering:**
  * **Travel Breadcrumb Polyline:** Segmented and color-coded by level bracket (`1–10` Emerald, `11–20` Sky, `21–30` Amber, `31–40` Violet, `41–50` Coral, `51–60` Antique Gold).
  * **Marker Types:**
    * Gold Star (`LEVEL_UP`)
    * Crimson Skull (`DEATH` — tooltip shows level, subzone, killer if available, and date)
    * Purple Chest/Spark (`LOOT` — Rare+ items with item tooltip on hover)
    * Camera Badge (`screenshot` attached — click opens Lightbox)
    * Blue Swirl (`instance` portal)
  * **Live Scrubber Sync:** Dragging the Time Machine slider dims events *after* the active timestamp/level and moves a pulsing **Current Position Beacon** along the map path.

### 3.2 The "Time Machine" Scrubber & 19-Slot Classic Paper-Doll

* **Sticky Timeline Dock:** Always accessible at the bottom of `/c/[region]/[slug]` (collapsible on small screens).
* **Three Scrubbing Axes:**
  1. **By Level (`1` → `current_level`):** Snaps cleanly to level-up snapshots.
  2. **By Date/Time:** Smoothly interpolates across all `character_snapshots` (`addon` + `blizzard_api`).
  3. **By `/played` Hours:** Shows progression relative to active in-game time.
* **Playback Mode:** Pressing **Play** steps chronologically through snapshots at `1x / 2x / 5x`, updating the Map Beacon, Paper-Doll gear, gold counter, and Story Feed highlight simultaneously.
* **Classic 19-Slot Paper-Doll:**
  * Left column: Head, Neck, Shoulder, Back, Chest, Shirt, Tabard, Wrist.
  * Right column: Hands, Waist, Legs, Feet, Finger 1, Finger 2, Trinket 1, Trinket 2.
  * Bottom row: Main Hand, Off Hand, Ranged/Relic.
  * **Center Portrait:** Official Blizzard `character-media` render for Level 10+ characters; for **Level 1–9 characters** (or pending Armory sync), displays a stylized class/race crest silhouette with an informational badge (`"Armory portrait unlocks at Level 10"`).
  * **WoW-Style Hover Tooltips:** Authentic dark-slate tooltips with item quality title, bind status, armor/DPS stats, item level (hydrated from `static_items`), and green/red **Upgrade Diff** indicators when comparing against the previous snapshot.

### 3.3 Leveling & Gold Velocity Charts (`Recharts`)

1. **Leveling Velocity Curve (`AreaChart` / `LineChart`):**
   * X-axis: Character Level (`1–60`), Y-axis: Cumulative `/played` hours (with a toggle for Hours-per-Level bar chart to highlight steep brackets like `40–50`).
   * Hover tooltip displays zone at ding, timestamp, and comparison delta against the account average (or selected alts on `/compare`).
2. **Gold Net-Worth Curve (`AreaChart`):**
   * Plots `money_copper` over time/level, formatted cleanly as `142g 18s 05c` coin badges.
   * Automated callout pins mark steep drops (e.g., Level 40 Mount purchase `-90g`) and spikes (AH windfalls or dungeon loot).
3. **Zone Time & Death Breakdown:**
   * Horizontal stacked bar or treemap of top zones by time spent and death hotspots.

### 3.4 Milestone Story Feed & Screenshot Lightbox

* **Chapter Grouping:** Groups chronological events into collapsible level chapters (`Levels 1–10: Elwynn Forest`, `Levels 11–20: Westfall & Redridge`, etc.).
* **Filter Chips:** `All`, `Level Ups`, `Screenshots`, `Deaths`, `Notable Loot`, `Dungeons`, `Quests`.
* **Personal Journal Notes:** Any event row lets the character owner click **"Add Note"** to attach a short story or memory (`"First Deadmines clear with guildies, VanCleef dropped Cruel Barb!"`).
* **Screenshot Lightbox:** Clicking any screenshot thumbnail opens a full-bleed dark modal showing the high-res WebP image paired with a clean telemetry footer: character name, level, zone + `(x, y)`, `/played`, and equipped weapon/gear summary at that moment.

### 3.5 Hardcore Ruleset Visual Emphasis & Hall of the Fallen

Characters playing on the **Hardcore** ruleset receive unmistakable visual treatment across the entire app:

* **Living Hardcore Heroes:**
  * Character card and workspace header feature a **crimson-rimmed portrait frame**, a high-contrast **`Hardcore • Alive`** skull badge, and a live survival counter (`0 Deaths • 38h 12m Survived`).
  * Roster Hub (`/`) includes a quick **`Hardcore Only`** filter pill and a top-bar link to **`Hall of the Fallen`**.
* **Fallen Hardcore Heroes (`hc_status = 'fallen'`):**
  * Character banner shifts to a **somber obsidian-and-crimson memorial header**: `"Fallen at Level 41 in Stranglethorn Vale"`.
  * **Final Moments Memorial Card:** Pinned prominently at the top of the Character Chronicle Workspace and in `/hall-of-the-fallen`, surfacing:
    1. The auto-captured **death screenshot** (from `PLAYER_DEAD`) with Lightbox expand.
    2. **Cause of Death & Location:** Killer attribution (e.g., `"Slain by King Bangalash"` or `"Unknown"` if combat-restricted), subzone, and map coordinates.
    3. **Final Gear & Survival Stats:** One-click button to jump the Time Machine directly to the `DEATH` snapshot and highlight the **glowing crimson skull beacon** on the Azeroth map.
    4. **Owner Epitaph:** Editable remembrance note displayed as an engraved quote on the memorial card.
* **Hall of the Fallen (`/hall-of-the-fallen`):**
  * Toggle between **My Fallen** and **Community Memorials** (`is_public = true`), sortable by fallen level, survival `/played`, and date.

---

## 4. Sync UX, Edge Cases & Accessibility

### 4.1 First-Run Onboarding & Sync Center (`/sync`)

* **3-Step Guided Setup:**
  1. **Install Addon:** Download `HearthAndTrail.zip` and extract to `_forever_\Interface\AddOns\HearthAndTrail\`.
  2. **Play & Log Out:** Level, explore, or `/reload` once to generate `SavedVariables`.
  3. **Connect `_forever_` Folder:**
     * *Chrome / Edge:* Click **"Select `_forever_` Folder"** (Browser File System Access API). Preview shows detected accounts, characters, new events, and matched screenshots before clicking **"Sync to Chronicle"**.
     * *Firefox / Safari Fallback:* Clear message explaining browser directory API limits + multi-file **Drag & Drop** dropzone for `HearthAndTrail.lua` and optional screenshots.
* **Empty-File Guard UX:** If a user accidentally syncs an empty/wiped `HearthAndTrail.lua` (Forever's cold-start bug), the UI warns `"Local file contains 0 events — cloud history preserved safely (0 records deleted)"`.

### 4.2 Battle.net `404` & Lag Guidance Cards

* **`< Level 10` State:** Never show an error red-screen. Display a calm info pill: `"Level 6 — Blizzard Forever Armory begins tracking at Level 10. Local addon data is active."`
* **`>= Level 10` Returning `404`:** Display a checklist card:
  1. Confirm the character has logged out completely (not currently online for the first time since hitting 10).
  2. Enable **"Community Sites and Apps"** in Battle.net Account Privacy Settings.
  3. Allow 20–40 minutes for initial Armory indexing.

### 4.3 Responsive Layout & Accessibility

* **Mobile & Tablet Viewing:** While Syncing is desktop-oriented, `/c/[region]/[slug]` is fully responsive for viewing and sharing: tabs switch cleanly between `Map`, `Story`, `Gear`, and `Charts`, and the Time Machine dock collapses into a compact level-step bar (`Prev` / `Level 34` / `Next`).
* **Keyboard Accessibility:**
  * `Left / Right Arrow` scrubs the Time Machine when focused.
  * `Space` toggles Time Machine Play/Pause.
  * `Escape` closes tooltips, modals, and the Screenshot Lightbox.
* **Contrast & Colorblind Safety:** Never convey state by color alone—pair item rarities with text labels in tooltips, pair death markers with skull icons, and enforce WCAG AA (`>= 4.5:1`) contrast on all dark surface text.
