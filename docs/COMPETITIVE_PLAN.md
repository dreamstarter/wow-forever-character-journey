# Hearth and Trail Competitive and Product Recommendation Plan

## Objective

Make Hearth and Trail easier to adopt and more valuable to use than a standalone chronicle website.

The recommended strategy is to make Hearth and Trail the multi-alt, historical account companion for WoW: Forever:

- Highest trust in data safety and sync.
- Best available leveling and Hardcore journey history.
- Optional inventory, currency, profession, and combat context.
- Public Chronicles and memorials that create a community loop.

Hearth and Trail should complement specialized addons. It should not replace UI replacements, boss timers, combat meters, or quest databases.

## Comparison Set

Established addon patterns reviewed:

- Questie: quest and route discovery on the world map.
- BigWigs and Deadly Boss Mods: modular encounter warnings and boss mechanics.
- Details!: encounter-aware real-time damage, healing, and death information.
- WeakAuras: configurable, low-level in-game event displays.
- Bagnon: shared bag, bank, search, and item browsing patterns.
- Altoholic/DataStore: account-wide alt, equipment, profession, currency, and inventory information.
- ElvUI and Bartender: complete UI replacement and customization.
- CurseForge and other addon managers: discovery, installation, update, and compatibility workflows.

The relevant insight is not that Hearth and Trail should reproduce these addons. Their most useful patterns are account-wide awareness, low-friction installation, clear status, shareable data, and repeated-use dashboards.

## Current Product Strengths

- The addon is zero-UI and captures events, location, equipment, talents, quests, loot, gold, `/played`, and screenshot-request anchors into `HearthAndTrailDB`; screenshot image files are written separately to `_forever_\Screenshots`.
- SavedVariables parsing is deterministic and browser-safe.
- Sync is append-only and idempotent by character and event or snapshot hash.
- The Windows watcher provides rolling backups, offline retries, screenshot correlation, and addon installation.
- The web app provides Chronicles, an Azeroth map, story feed, paper-doll, Time Machine, leveling and gold charts, alt comparison, local combat-log analysis, public sharing, and Hardcore memorials.
- Distribution is prepared for CurseForge and GitHub Releases.
- The product already has a strong anti-loss story for the WoW: Forever cold-start and SavedVariables reset problem.

## Recommended Priorities

### 1. Adoption and Sync Trust

The first-run workflow should turn install and login into a visible success state instead of requiring users to discover the addon, browser sync, watcher, token settings, and public Chronicle independently.

Build a "five-minute setup" flow:

1. Install the addon or standalone watcher.
2. Log in and confirm addon identity and tracking with `/hat status`.
3. Choose browser sync or the background watcher.
4. Select a starter character.
5. Confirm that the first Chronicle data is visible in the web app.

Use a compact in-game status signal with:

- addon version;
- last successful SavedVariables write;
- pending screenshot count;
- last known cloud sync state;
- wipe, backup, or prune warning state;
- links to available slash-command help.

The web Sync Center should distinguish:

- watcher stopped;
- offline queue pending;
- sync token expired or revoked;
- addon not found;
- no SavedVariables changes;
- successful sync;
- empty or partial SavedVariables input with retained cloud history.

The cold-start recovery experience should show retained backup counts and offer a suggested restore action. Sync results must never imply success when cloud history was preserved only because the local file was empty or partial.

**Exit condition:** a new player can install, capture, sync, and open a Chronicle without reading architecture documentation or discovering setup options by trial and error.

### 2. Account-Data Hub

Hearth and Trail should add repeat-use account features after setup reliability is complete.

Phase one account data should include:

- bags and bank;
- key currencies;
- professions and skill ranks;
- reputation thresholds;
- mount or pet counts only where APIs or events provide reliable data;
- dungeon or raid lockout state only where it can be captured safely.

Add an owner-only Account Vault view with:

- character and alt summary;
- shared item search;
- duplicate item and gear browsing;
- bag and bank gaps;
- profession and currency timelines.

Keep account capture additive and privacy-aware:

- poll or snapshot only at meaningful intervals;
- store only fields needed for Chronicle or Account Vault features;
- keep inventory and account state owner-only;
- preserve Chronicle-safe public fields only in spectator views.

**Exit condition:** users return to compare alts, locate gear or items, and inspect currencies even when no leveling or Hardcore event occurred recently.

### 3. Quest, Route, and Progression Depth

Questie demonstrates the value of turning quest data into map and route context. Hearth and Trail should use existing quest, loot, zone, death, and screenshot events to tell a better story rather than duplicate quest guidance.

Build route chapters containing:

- quest title;
- region and zone;
- map coordinates;
- linked loot or rewards;
- nearby level-up or screenshot events;
- dungeon entrance or exit context.

Add progression benchmarks:

- actual versus comparable class/ruleset leveling pace;
- zone dwell time;
- gold per hour;
- death exposure by zone and level;
- Hardcore survival percentile.

Alt comparison should support persisted character selections, normalized ruleset/class comparisons, shareable presets, and clear notes when sample size or data quality is limited.

**Exit condition:** a Chronicle communicates a useful journey without requiring the user to interpret raw event or chart tables.

### 4. Guild and Community Loop

Public Chronicles and the Hall of the Fallen are distinctive, but distribution should give guild and community members a reason to contribute and return.

Start with opt-in guild or friend discovery:

- public character roster links;
- guild Chronicle pages;
- member status and fallen memorial discovery;
- explicit opt-in, removal, and privacy controls.

Add shareable milestone cards for:

- level milestones;
- Hardcore survival milestones;
- Fallen hero final moments;
- fastest or most efficient leveling runs;
- "this alt reached X" updates.

Extend social-card metadata beyond the character summary:

- milestone-specific cards;
- death and Fallen cards;
- level, zone, and `/played` summaries;
- cache-safe public status updates.

Moderate or quality-control public leaderboards before exposing competitive rankings.

**Exit condition:** public sharing creates a reason for guild and community members to contribute data and return regularly.

### 5. Combat-Log Integration

Keep raw combat-log analysis local and browser-side. The existing local analyzer can complement the Chronicle, but it should not attempt to match Details or a boss mod in real time.

Link parsed encounters to:

- the character Chronicle;
- dungeon or zone timeline;
- death events;
- the closest available gear snapshot;
- screenshots captured near the encounter.

Improve encounter output for Forever-specific constraints:

- unknown boss attribution;
- dungeon versus raid grouping;
- wipe and death recaps;
- normalized DPS and HPS only where timing and metadata are reliable.

Do not add real-time live meter behavior to the Lua addon.

**Exit condition:** combat logs explain Chronicle moments and improve the character timeline rather than becoming a generic meter clone.

### 6. Distribution and Compatibility Operations

Distribution is not complete until addon, watcher, web, Battle.net namespace, and WoW build compatibility are easy to diagnose.

Strengthen CurseForge and addon-manager discoverability:

- current product screenshots;
- one-line Chronicle and Hardcore value proposition;
- no realm assumptions;
- clear WoW: Forever-only compatibility;
- changelog entries tied to Interface `16001` and API namespace changes.

Maintain a compatibility matrix for:

- WoW: Forever patch or build;
- addon version;
- Battle.net static namespace or build;
- watcher release;
- web schema and migration revision.

Add release smoke tests for:

- cold-start or empty SavedVariables;
- logout teardown;
- screenshot filenames;
- offline queue retries;
- public RLS isolation;
- Battle.net namespace fallback.

**Exit condition:** addon and web releases can be correlated and diagnosed without manual user guesswork.

## Delivery Sequence

1. Adoption and sync trust.
2. Account inventory and currency.
3. Quest and route progression depth.
4. Guild and community sharing.
5. Combat-log Chronicle integration.
6. Distribution and compatibility operations.

Account and Chronicle features depend on a reliable setup and sync foundation. Community growth depends on useful account and milestone data, so it should follow the core data-hub work.

## Success Measures

- percentage of installers who record a first level-up and sync a first Chronicle;
- time from addon install to first visible cloud Chronicle;
- week-one warm activation across multiple characters;
- sync success and warning rates;
- percentage of fallen and living Hardcore characters with complete snapshots and screenshots;
- Account Vault engagement among users with two or more characters;
- public Chronicle visit-to-install conversion;
- watcher setup completion and seven-day retention;
- recovery from cold-start or empty files without cloud history loss.

## External Comparator References

- Questie: https://github.com/Questie/Questie
- WeakAuras: https://github.com/WeakAuras/WeakAuras2
- BigWigs: https://github.com/BigWigsMods/BigWigs
- Bagnon: https://github.com/Jaliborc/Bagnon
- Details!: https://www.curseforge.com/wow/addons/details
- Hearth and Trail CurseForge listing guide: [CurseForge submission guide](./curseforge/CURSEFORGE_LISTING.md)
