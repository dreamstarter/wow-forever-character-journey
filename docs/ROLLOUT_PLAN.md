# Hearth and Trail — "Forever Chronicle" Product & Rollout Plan

## 1. Vision & Market Positioning
Transform **Hearth and Trail** from a local WoW: Forever character logger into a **free in-game telemetry collector + monetizable companion web platform** ("The Museum").

### Core Differentiators (vs. Hearthtale & Local Diaries)
- **Visual Map Trails:** Interactive Azeroth coordinate replay showing a character's physical route from Level 1 to 60.
- **Clean Automated Photography:** Zero-clutter milestone screenshots taken with the HUD hidden for a single frame.
- **Shared Guild Museums:** Automatic merging of party/raid logs from multiple guildmates into a single shared Guild Timeline.

### Blizzard ToS Compliance Guardrails
- **In-Game Addon (100% Free):** No paywalls, no "Pro" locked Lua features, no in-game ads, no donation nags, and no external URLs soliciting payment inside the WoW client.
- **External Platform (Monetized):** All paid features live strictly on the web platform (cloud hosting, HD media storage, guild portals, Discord bots, and high-res keepsake exports).

---

## 2. Phase 1 — Lua Schema Refactor & Manual Web MVP
**Goal:** Validate demand and ship a shareable web viewer with zero backend friction (no user accounts or desktop sync client required yet).

### 2.1 In-Game Addon Upgrades (`HearthAndTrail`)
- **Structured `SavedVariables` Schema (`HearthAndTrailDB`):**
  - Store numeric IDs alongside metadata so the web app can resolve icons, tooltips, and localized names:
    - `meta`: `{ schemaVersion, addonVersion, realm, name, class, race, faction, guild }`
    - `events[]`: `{ id, ts, type, lvl, mapID, x, y, targetID, itemID, note, party[] }`
    - `eventType` enum: `LEVEL_UP`, `BOSS_KILL`, `RARE_DROP`, `DEATH`, `ZONE_FIRST`, `PVP_KILL`, `QUEST_MILESTONE`
  - **Co-Op / Party Tagging:** On `BOSS_KILL` or dungeon completion, record `party[]` (array of `{ name, class, guild }`) to support future Guild Museum merging.
- **Clean Auto-Screenshot Hook:**
  - Trigger on configurable milestones (`LEVEL_UP`, first `BOSS_KILL`, epic `RARE_DROP`).
  - Execution flow: `UIParent:Hide()` -> `Screenshot()` -> `C_Timer.After(0.1, function() UIParent:Show() end)`.
  - Log the screenshot filename/timestamp in `events[]` for future sync matching.
- **Zero-Friction Export (`/ht export`):**
  - Serialize `HearthAndTrailDB` -> compress with `LibDeflate` -> Base64 encode.
  - Display in a clean copy-paste edit box so players can paste directly into the web app.

### 2.2 Companion Web App MVP (Next.js + TypeScript)
- **Import & Parse Route (`/import`):** Accepts the Base64 export string, decompresses client-side or via API, and generates a shareable URL (`/c/[realm]/[character]`).
- **Interactive Trail Map:**
  - Render Azeroth zone maps with plotted `(x, y)` breadcrumbs and milestone pins.
  - Include a **Level 1–60 Timeline Scrubber** to replay the character's journey chronologically.
- **Shareable OpenGraph Cards:** Dynamic OG images showing character level, total deaths, boss kills, and top loot so links look rich when pasted in Discord or Reddit.

### Phase 1 Exit Criteria
- Addon update live on CurseForge with stable schema v1.
- Players can paste an export string and share a public character timeline link in under 30 seconds.

---

## 3. Phase 2 — Accounts, Desktop Sync & First Monetization
**Goal:** Introduce persistent cloud profiles, automated screenshot uploads, and validate willingness to pay via one-time keepsakes and Solo Pro subscriptions.

### 3.1 Platform Infrastructure
- **Authentication:** Discord OAuth and/or Battle.net OAuth.
- **Database & Media Storage:**
  - Relational DB (PostgreSQL / Supabase) for characters, normalized events, and user tiers.
  - Object Storage (Cloudflare R2 or AWS S3) for milestone screenshots.
- **Lightweight Desktop Sync Client (Optional for Users):**
  - Watches `WTF/Account/<ACCOUNT>/SavedVariables/HearthAndTrail.lua` and `_classic_/Screenshots/`.
  - Automatically diffs new events and uploads matching milestone screenshots in the background after the user logs out.

### 3.2 Monetization Launch (Solo & Keepsakes)
| Product | Pricing | Included Features |
|---|---|---|
| **Free Tier** | $0 | 1 active character, manual/auto sync, up to 20 cloud screenshots, standard theme, public profile link. |
| **Solo Pro** | $4–$6 / mo | Unlimited characters, unlimited HD screenshot storage, full-res map replays, custom profile themes (parchment, dark fantasy, class-themed). |
| **Journey Poster (Keepsake)** | $8–$15 one-time | High-res downloadable PNG/PDF **"Level 1–60 Journey" infographic** (map route, top allies, total deaths, boss kills, iconic loot). |

### Phase 2 Exit Criteria
- Stripe checkout integrated for both one-time keepsakes and recurring Solo Pro plans.
- Desktop syncer reliably pairs `SavedVariables` events with local screenshot files.

---

## 4. Phase 3 — Guild Museums & Social Growth Engine
**Goal:** Shift from solo retention to high-retention, word-of-mouth guild subscriptions.

### 4.1 Guild Event Merging Engine
- **Deduplication Logic:** When multiple guildmates upload logs, match shared encounters using `(realm, guildName, bossID, timestamp ± 120s)` and overlapping `party[]` rosters.
- **Merged Guild Timeline:** Combine individual player perspectives and auto-screenshots from the same boss kill into a single **Raid Night Album**.

### 4.2 Guild Features & Discord Integration
- **Guild Hall Page (`/g/[realm]/[guild]`):** Public or private museum featuring roster progression, raid-night galleries, and a **"Hall of Fallen Heroes"** (for Hardcore/death logs).
- **Automated Discord Recaps:** Webhook/Bot that posts a formatted summary card to a guild's Discord channel after raid night (bosses downed, notable drops, deaths, and a link to the photo album).

### 4.3 Guild Monetization
- **Guild Museum Plan ($10–$15 / month, paid by GM or officer):**
  - Shared guild timeline & unlimited raid-night photo albums.
  - Custom guild branding/banner and Discord recap bot.
  - Roster-wide screenshot pooling.

---

## 5. Immediate Next Steps for Antigravity
1. Audit the current `HearthAndTrail` Lua codebase and map existing `SavedVariables` fields to the Phase 1 `HearthAndTrailDB` schema.
2. Implement `LibDeflate` + Base64 serialization and the `/ht export` UI frame.
3. Scaffold the Phase 1 Next.js web viewer (`/import` and `/c/[realm]/[character]`) with a mock export payload to test the map trail and timeline scrubber.
