# v0.5.0 Visual Redesign & Beautification Plan — Hearth and Trail

> **Basis:** Live Chrome visual audit (`1440×900`) comparing [hearth-and-trail.vercel.app](https://hearth-and-trail.vercel.app) against three flagship **WoW: Forever** companion apps: [Polestar](https://polestar.guide/), [Journey](https://getjourney.gg/), and [Azeroth Forever](https://azerothforever.info/localisation/en/).
>
> **Status:** ✅ Complete & live at [hearth-and-trail.vercel.app](https://hearth-and-trail.vercel.app) (Batches A, B, C, and post-deploy Chrome QA polish shipped in `f015308`, `b9c2f2b`, `7214298`, `26e1400`, and `dd8b186`).

---

## 1. Visual Direction: *"Illuminated Azerothian Cartographer's Tome"*

Preserve **Hearth and Trail's** warm obsidian-slate identity (`#0B0E14` / `#131822` / `#1A2130` with `Cinzel`, `Inter`, and `JetBrains Mono`) while elevating atmosphere, hierarchy, framing, and finish so the site feels like a flagship World of Warcraft: Forever showcase rather than a flat dark-slate SaaS dashboard.

---

## 2. Live Chrome Audit Takeaways

### What the Reference Sites Do Exceptionally Well

| Reference Site | Standout Visual Craft to Adapt |
| :--- | :--- |
| **Polestar** (`polestar.guide`) | Full-bleed celestial backdrop with subtle texture/constellation line art; **one solid warm-gold primary CTA** paired with translucent secondary actions; edge-to-edge UI/map previews; **floating translucent HUD pills overlaid directly on parchment maps** (zero black pillarboxes). |
| **Journey** (`getjourney.gg`) | Environmental Warcraft storytelling; **ornamental horizontal section dividers with a centered diamond gem**; connected **Roman numeral progression badges (`I — II — III`)**; grounded multi-column footer with a subtle oversized compass watermark and Blizzard disclaimer. |
| **Azeroth Forever** (`azerothforever.info`) | 2-column hero pairing clear copy + solid primary CTA with a **live sample preview card framed in delicate gold L-bracket corners (`┌ ┐ └ ┘`)**; **thin class-colored top-edge accent bars** on every character/build card; active gold bottom underline in navbar; crisp structured footer. |

### 5 Specific Visual Gaps Observed on Hearth & Trail

1. **Flat `#0B0E14` Void & Boxed Hero:** The hero sits inside a plain rounded card on an untextured dark background. Three outline buttons wrap onto 2 rows, none reads as the primary CTA, and ~2/3 of `/` sits empty when signed out with 1 showcase character.
2. **Roster Card Wrapping & Raw Metadata:** Character names wrap awkwardly onto two large `Cinzel` lines (`LUNICIDE / MOONWEAVER`), cards lack class/faction color accents, and counts (`72 events • 7 gear snapshots • 0 screenshots`) read like raw unstyled text.
3. **Map Chrome & Black Pillarboxes:** Three stacked filter/pill bars sit above the Kalimdor map inside `Chronicle Split`, and the parchment map sits inside a black container with thick black side pillarboxes. The sticky bottom Time Machine dock also feels vertically heavy.
4. **Paper-Doll Center Stage & Repetitive Diffs:** The central Battle.net 3D render looks small/dim inside a plain dark box with no pedestal lighting, and `"Newly Equipped"` repeats in bright green on every item when `previousSnapshot` has empty `equipment` (e.g., after a `LOGOUT` teardown snapshot).
5. **Missing Active Nav State & Site Footer:** Navbar links lack an active route indicator, and pages end abruptly without a grounded footer.

---

## 3. Five-Workstream Implementation Plan

### Workstream 1 — Atmospheric Canvas, CTA Tokens & Ornamental Primitives — ✅ Complete

* **Target Files:**
  * [`apps/web/src/app/globals.css`](../apps/web/src/app/globals.css)
  * New [`apps/web/src/components/ui/ornaments.tsx`](../apps/web/src/components/ui/ornaments.tsx)
* **Changes:**
  * **Atmospheric Canvas (`globals.css`):** Layer a warm top-center hearth radial glow (`rgba(229, 184, 92, 0.08)` fading to transparent), subtle secondary steel-blue peripheral depth (`rgba(59, 130, 246, 0.05)`), and a faint cartographic coordinate dot/grid pattern (`background-size: 28px 28px`, subtle `rgba(166, 130, 70, 0.06)`) over `--bg-canvas` so panels float naturally.
  * **Primary Luminous Gold CTA Utility (`.hat-btn-gold`):** Solid burnished-gold gradient button (`#f3cb74` -> `#d4a243`) with dark obsidian ink (`#0b0e14`), crisp top specular highlight, and subtle warm shadow glow so primary actions immediately anchor the eye.
  * **Reusable Ornamental Components (`ornaments.tsx`):**
    * `<CornerBrackets />` — Delicate antique-gold L-bracket corner flourishes (`┌ ┐ └ ┘`) for hero preview frames and the Paper-Doll 3D stage.
    * `<SectionDivider />` — Hairline brass gradient rule with a centered rotated compass diamond gem (`─── ◆ ───`).

---

### Workstream 2 — 2-Column Atmospheric Hero & Signed-Out Feature Showcase — ✅ Complete

* **Target Files:**
  * [`apps/web/src/components/roster/roster-hub-client.tsx`](../apps/web/src/components/roster/roster-hub-client.tsx)
* **Changes:**
  * **2-Column Hero Stage:** Replace the plain bordered box with an atmospheric hero header featuring our subtle glowing emblem backdrop on the right (when no public showcase exists) or a **live Featured Chronicle Preview Card** framed in `<CornerBrackets />` showcasing the top public character (*avatar, class-colored accent bar, Lv + Zone, `/played`, Gold, Mini Stat Badges*, and `"Open this Chronicle →"`).
  * **Single-Row CTA Hierarchy:** Keep CTAs aligned cleanly (`flex-wrap` with balanced padding and compact labels) with **one solid luminous `.hat-btn-gold` primary CTA** (`Open Sync Center`), paired with crisp dark-glass secondary actions (`Hall of the Fallen`, `Sign In`).
  * **Signed-Out Workflow & Feature Bento (Eliminates Empty `/` Viewport):**
    * **Roman Numeral Quick-Start Strip (`I — II — III`):** Connected gold badges: **I. Install Addon** *(CurseForge or Standalone Watcher)* → **II. Play WoW: Forever** *(Zero-UI `SavedVariables` capture)* → **III. Share Your Chronicle** *(Atlas, Paper-Doll & Memorials)*.
    * **4-Card Feature Bento:** Compact showcase cards highlighting *Cartographic Azeroth Atlas*, *19-Slot Paper-Doll & Armory Sheet*, *Hardcore Hall of the Fallen*, and *Zero-Click Windows Sync Watcher*.

---

### Workstream 3 — Class-Accented Character Cards & Chronicle Header — ✅ Complete

* **Target Files:**
  * [`apps/web/src/components/roster/roster-hub-client.tsx`](../apps/web/src/components/roster/roster-hub-client.tsx)
  * [`apps/web/src/components/chronicle/chronicle-header.tsx`](../apps/web/src/components/chronicle/chronicle-header.tsx)
* **Changes:**
  * **Class & Hardcore Top Accent Bar:** Add a crisp `2px` top-edge border highlight tinted by the character's Classic class color (`getClassColor(char.classFile)`)—or glowing crimson (`#DC2626`) for Hardcore heroes—plus gentle card lift (`hover:-translate-y-0.5`) and brass shadow on hover.
  * **Clean Single-Line Name Scale:** Tune card titles (`text-base sm:text-[17px] leading-snug truncate`) so `"Lunicide Moonweaver"` sits cleanly on a single line next to the portrait without awkward 2-line wrapping.
  * **Structured Stat Chips:** Replace raw inline text (`72 events • 7 gear snapshots • 0 screenshots`) with compact, high-contrast telemetry pills.
  * **Chronicle Header Wash:** Add a soft radial class/faction ambient glow behind the hero portrait in `ChronicleHeader` plus a `<SectionDivider />` transition into the workspace tabs.

---

### Workstream 4 — Map Framing, Floating HUD Controls, Slimmer Time Machine & Heroic Paper-Doll — ✅ Complete

* **Target Files:**
  * [`apps/web/src/components/chronicle/azeroth-map.tsx`](../apps/web/src/components/chronicle/azeroth-map.tsx)
  * [`apps/web/src/components/chronicle/time-machine-dock.tsx`](../apps/web/src/components/chronicle/time-machine-dock.tsx)
  * [`apps/web/src/components/chronicle/paper-doll.tsx`](../apps/web/src/components/chronicle/paper-doll.tsx)
  * [`apps/web/src/components/chronicle/chronicle-workspace-client.tsx`](../apps/web/src/components/chronicle/chronicle-workspace-client.tsx)
  * [`apps/web/src/lib/chronicle/snapshot-fallback.ts`](../apps/web/src/lib/chronicle/snapshot-fallback.ts) & [`snapshot-fallback.test.ts`](../apps/web/src/lib/chronicle/snapshot-fallback.test.ts)
* **Changes:**
  * **Slim Map Header & Floating HUD Controls:** Collapse the 3 stacked bars above `AzerothMap` into one crisp breadcrumb/continent/visited-zones header (`EK / Kalimdor / Zone`), move layer filter pills into a compact floating frosted-glass HUD bar overlaid inside the map canvas (collapsing into a compact `Layers (6/6)` toggle button on `< sm` mobile), and match Leaflet container framing (`zoomSnap: 0` / `fitMapToCanvas` / `maxBoundsViscosity: 1.0` / warm dark-parchment fill `#13100c`) so stark black side pillarboxes are eliminated.
  * **Compact Time Machine Dock:** Tighten vertical padding (`py-2`) and arrange controls, scrubber, readout, and Paper-Doll trigger cleanly onto a single slim bottom strip on `lg+` desktop while stacking neatly on mobile.
  * **Heroic Paper-Doll Stage & Smart Diffs:**
    * Add `<CornerBrackets />` + a soft class/faction radial pedestal glow + `scale-110` framing behind the central Battle.net 3D render so the character model stands out prominently.
    * Guard gear upgrade diffs cleanly via `findPreviousPopulatedEquipmentSnapshot()` (with unit tests in `snapshot-fallback.test.ts`) + in-component `hasComparablePrevious` guard, skipping empty teardown snapshots so slots never flash green `"Newly Equipped"` spuriously.
    * Add quality-tinted hover glow around equipped item icons.

---

### Workstream 5 — Active Navbar Indicator & Grounded Multi-Column Site Footer — ✅ Complete

* **Target Files:**
  * [`apps/web/src/components/top-nav.tsx`](../apps/web/src/components/top-nav.tsx)
  * New [`apps/web/src/components/top-nav-links.tsx`](../apps/web/src/components/top-nav-links.tsx)
  * New [`apps/web/src/components/site-footer.tsx`](../apps/web/src/components/site-footer.tsx)
  * [`apps/web/src/app/layout.tsx`](../apps/web/src/app/layout.tsx)
* **Changes:**
  * **Active Route Underline (`TopNavLinks`):** Small `"use client"` component using `usePathname()` so the active route displays bright gold text + a crisp `2px` bottom brass indicator bar (crimson accent on `/hall-of-the-fallen`).
  * **Grounded `SiteFooter`:** Clean 3–4 column footer anchored across all pages in `layout.tsx` featuring:
    * Hearth & Trail emblem (`/brand/hearth-and-trail-icon.png`), subtle compass background motif, tagline, and version badge.
    * Navigation links (`Roster`, `Hall of the Fallen`, `Compare Alts`, `Combat Logs`, `Sync Center`).
    * Community & Addon links (`GitHub Repo`, `Standalone Sync Watcher (.zip)`, `MIT License`, CurseForge slot).
    * Standard World of Warcraft / Blizzard Entertainment non-affiliation disclaimer.

---

## 4. Rollout Order & Verification Gate

### Completed Rollout & QA History

1. **Batch A (`f015308`) — ✅ Complete:** Foundation & Global Chrome (`globals.css`, `ornaments.tsx`, `top-nav-links.tsx`, `top-nav.tsx`, `site-footer.tsx`, `layout.tsx`).
2. **Batch B (`b9c2f2b`) — ✅ Complete:** Landing Hub, Featured Chronicle Preview, Roman Numeral Strip, 4-Card Bento & Class-Tinted Cards (`roster-hub-client.tsx`, `chronicle-header.tsx`).
3. **Batch C (`7214298`) — ✅ Complete:** Edge-to-Edge Map Framing (`zoomSnap: 0`), Floating Translucent Layer HUD, Single-Row Desktop Time Machine Dock, Heroic Paper-Doll Pedestal & Smart Diff Guard (`azeroth-map.tsx`, `time-machine-dock.tsx`, `paper-doll.tsx`, `chronicle-workspace-client.tsx`, `snapshot-fallback.ts`).
4. **Batch C.1 Chrome QA Polish (`26e1400`, `dd8b186`) — ✅ Complete:** Fixed SSR/client timezone React hydration error `#418` (`suppressHydrationWarning`), added collapsible mobile `Layers (6/6)` map toggle, eliminated `390px` `TopNav` clipping & native scrollbar with explicit `aria-label`s, fixed desktop `TimeMachineDock` zone truncation, added `.hat-scrollbar-dark` on `StoryFeed`, aligned Paper-Doll `CornerBrackets` on `rounded-md`, kept `Chronicle Split` Layer HUD single-row at `1440×900`, and cleaned mobile Home section stacking.

### Verification Results (Observed)

1. `pnpm -r typecheck` — **PASS** (`packages/shared`, `apps/sync-watcher`, `apps/web`)
2. `pnpm -r test` — **PASS** (`31 test files, 137/137 tests passed`: `shared` 34, `sync-watcher` 11, `web` 92)
3. `pnpm --filter @hearth-and-trail/web lint` — **PASS** (`0` errors, `0` warnings)
4. `pnpm --filter @hearth-and-trail/web build` — **PASS** (`Next.js 15.5.29`, 19/19 routes)
5. Live Chrome QA (`1440×900` desktop & `390×844` mobile on `https://hearth-and-trail.vercel.app` and `/c/us/lunicide-moonweaver`) — Verified zero console/hydration errors, zero black map pillarboxes, aligned markers, unobstructed mobile map HUD, and clean Paper-Doll diff guard (`26e1400` verified live; final 3-file `dd8b186` tweak verified via typecheck, test, lint, build, and Vercel `● Ready`).
