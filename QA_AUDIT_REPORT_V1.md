# CapabilityOS v1 — Complete QA & UX Audit Report

- **Audit Date:** 2026-12-26
- **Scope:** Read-only code audit, build/test verification, persistence & data-safety audit, full live browser end-to-end QA (`1280×800` desktop + `390×844` mobile), and 2-Second Glance UX audit against `CLAUDE.md` and `SPEC_V1.md`.
- **Files Modified During Audit:** None (codebase untouched; temporary QA item and showcase created during live tests were deleted afterward so starter data remains clean).
- **Final Verdict:** **`FIX BEFORE V1.1`**

> **Bottom line:** Core engineering, type safety, tests, atomic local persistence, backups, drawer navigation, and all 4 views are solid with **zero console errors** and **zero failed `/api` calls**. There are **4 concrete UX/logic defects** (mobile Daily Radar row truncation, clipped mobile segmented scrollbars, wrong Blueprint leverage summary tool selection, and a wrapped Inventory filter bar at `1280px`) plus 5 polish items worth addressing before starting v1.1 Radar.

---

## 1. Executive Pass / Fail Summary

| Area | Status | Summary |
| --- | --- | --- |
| **TypeScript (`npx tsc --noEmit`)** | **PASS** | Exit code `0`, zero errors |
| **Production Build (`npm run build`)** | **PASS** | Exit code `0`, 2,270 modules transformed, built in `1.69s` |
| **Automated Tests (`npm test`)** | **PASS** | Exit code `0`, **2/2 test files, 28/28 tests passed** (`1.40s`) |
| **Atomic File Writes** | **PASS** | Sibling temp file + `handle.sync()` + Windows lock retry + atomic rename, serialized via queue |
| **Daily Backups (`./data/backups/`)** | **PASS** | Created `inventory-2026-12-26.json` (`24,364` bytes) cleanly on first mutation; retains last 30 daily snapshots |
| **Corrupted `inventory.json` Protection** | **PASS** | Throws clear error on `SyntaxError`/`ValidationError`; never silently overwrites |
| **Export JSON & Import JSON** | **PASS (note)** | `GET /api/export` verified (`200 OK`, 14 items, 4 showcases). Import validates + snapshots first, and **replaces** the full DB (not merge) |
| **View 1: Find My Stack** | **PASS (defect #3)** | Raw query + Quick Intent Chips render `Model → Agent → Skill` blueprints and `$0 Local swap`; summary bar picks the wrong lead tool |
| **View 2: Visual Inventory** | **PASS (defect #4)** | `By Domain`, `By Type`, `Flat Grid`, `Compact Table`, filters, and 3-item Compare tray/modal all work; filter bar wraps to 2 rows at `1280px` |
| **Slide-Over Drawer & Breadcrumbs** | **PASS** | Scroll preserved (`-132.8px`), `Works best with` navigation + `← Back to ...` breadcrumb work, `Copy Skill` toasts cleanly, `ESC` closes |
| **View 3: Daily Radar** | **PASS (defects #1, #2)** | Chronological grouping and `Superseded` lineage work cleanly on desktop; `390px` mobile truncates rows and clips segmented bar |
| **View 4: Showcase Wall** | **PASS** | Clickable stack chips open Slide-Over Inspector; `+ New Showcase` creation and 2-click deletion work and persist |
| **Quick Add (`N` / `+ Quick Add`) & Persistence** | **PASS** | Modal opens via shortcut & button; test item persisted across reload, then deleted cleanly |
| **Global Search (`Cmd+K` / `/`)** | **PASS** | `/` opens palette, filters `"Claude"` to 3 matches, `ArrowDown` navigates, `ESC` closes |
| **Console Errors & Failed `/api` Calls** | **PASS** | None |
| **2-Second Glance UX (`CLAUDE.md`)** | **PASS** | Strict card density respected; dark-mode palette contrast, type colors, and unlock pills are sharp and scannable |

---

## 2. Code, Build & Test Verification

Exact command results captured from PowerShell in the project root:

| Command | Exit Code | Key Output |
| --- | --- | --- |
| `npx tsc --noEmit` | `0` | Clean, no diagnostics |
| `npm run build` | `0` | `vite v8.4.6` — `2270 modules transformed`, `dist/index.html` (`0.51 kB`), `dist/assets/index-DZeLb5h9.css` (`28.64 kB`), `dist/assets/index-YGMNtG5K.js` (`220.82 kB`), built in `1.69s` |
| `npm test` | `0` | `tests/matcher.test.ts` (**13 passed**, `36ms`), `tests/data.test.ts` (**15 passed**, `473ms`) — **28 passed (28)** in `1.40s` |

---

## 3. Data Safety & Persistence Audit

### 3.1 Atomic Writes (`server/store.ts:21-45`)
- Writes to a sibling temp file: ``${target}.${process.pid}.tmp``.
- Opens with `fs.open(temp, 'w')`, writes UTF-8 contents, calls `await handle.sync()`, closes in `finally`.
- Renames over the target with retry backoff (`attempt * 40`, up to 6 attempts) for transient Windows file locks (`EPERM`, `EACCES`, `EBUSY`).
- Removes the temp file on failure (`fs.rm(temp, { force: true })`).
- All store operations are serialized via `enqueue()` (`server/store.ts:58-62`) so concurrent writes cannot clobber each other.

### 3.2 Daily Backups (`server/store.ts:90-102`)
- Before the day's first mutation, `update()` calls `backupDaily()` which snapshots the **pre-change** `inventory.json` to `./data/backups/inventory-YYYY-MM-DD.json`.
- Keeps the newest `30` daily backups (`DAILY_BACKUPS_KEPT = 30`).
- Live verification confirmed `./data/backups/inventory-2026-12-26.json` (`24,364` bytes, timestamp `26-12-2026 12:15:15`) was created automatically during the Quick Add persistence test.

### 3.3 Corrupted `inventory.json` Handling (`server/store.ts:64-83`)
- Only seeds when `ENOENT` is returned (file does not exist).
- On `SyntaxError` or `ValidationError`, throws: `Cannot read <file>: <reason>. Fix the file or restore one from <backupDir>.`
- Never silently overwrites or replaces a damaged file; `update()` calls `load()` first so mutations fail safely.
- **Minor edge case found:** In `replace()` (`server/store.ts:127`), `backupDaily()` runs unconditionally before saving an imported file. If `inventory.json` is currently corrupted and no daily backup exists yet for today, importing copies the corrupted file into today's daily backup slot (in addition to `before-import-<stamp>.json`).

### 3.4 Export / Import & Validation (`server/app.ts`, `server/validate.ts`, `src/components/BackupPopover.tsx`)
- `GET /api/export` verified live:
  - Status: `200`
  - `Content-Type`: `application/json; charset=utf-8`
  - `Content-Disposition`: `attachment; filename=capability-os-2026-12-26.json`
  - Payload: `version=1`, `items=14`, `showcases=4`
- `POST /api/import` calls `store.replace(req.body)`:
  - Validates full schema (`parseDatabase`), strips/normalizes links (`normalizeLinks`), enforces HTTP/HTTPS URLs (rejects `javascript:` URLs), rejects duplicate IDs, rejects missing fields.
  - Snapshots the existing file to `before-import-<timestamp>.json` (keeps newest `5`) before replacing.
  - **Important behavior note:** Import **replaces** the entire database rather than merging into existing items. `BackupPopover.tsx:42-46` explicitly warns the user (*"Replace your X items and Y showcases with A items and B showcases... Your current data is saved to the backups folder first."*).
- API binds strictly to loopback (`127.0.0.1`, port `8787`), rejecting external network exposure (`server/index.ts:14`).
- `server/operations.ts` keeps `pairsWith` links mutual, prevents self-superseding, prevents clients from overwriting `id`/`dateAdded`, and strips dangling references on delete.

### 3.5 Final Starter Data Integrity Check
After live QA creation & deletion tests:
- `./data/inventory.json`: **14 items, 4 showcases** (exact starter state restored).
  - Items: `Claude Opus 5.6`, `Claude Sonnet 5.6`, `Qwen3-Coder 30B`, `Gemma 3 4B`, `Claude Code`, `n8n (self-hosted)`, `Wan 2.2 (ComfyUI)`, `Runway Gen-3 Alpha`, `Marble by World Labs`, `Hunyuan3D 2.1`, `Unity URP Mobile Toon & Juice`, `Idea-to-MVP Spec Generator`, `Cinematic Video Shot-List`, `Local Research Synthesizer`.
  - Showcases: `Playable 3D Cartoon World Prototype in One Weekend`, `30-Second Cinematic Product Launch Video Solo`, `$0/Month Automated Daily Market & Research Radar`, `Idea-to-Working Local Web Tool in 2 Hours`.
- `./data/backups/inventory-2026-12-26.json`: Present (`24,364` bytes).

---

## 4. Live Browser End-to-End Verification

App served via `npm run dev` at `http://127.0.0.1:5173/` (proxying `/api` to `http://127.0.0.1:8787`).

1. **Initial Load (`1280×800`) — PASS**
   - HTTP `200`, `GET /api/data` `200`.
   - All 4 sidebar views present: `Find My Stack`, `Inventory`, `Daily Radar`, `Showcase`.
   - Below-the-fold rails populated: `Recent breakthroughs` (4 cards), `Top adopted stack` (4 cards).
2. **View 1: Find My Stack — PASS (with logic defect #3)**
   - Raw idea `"cinematic launch video"` → `Wan 2.2 (ComfyUI)` (`Video`, `$0 Local`) → `n8n (self-hosted)` (`Agent`, `$0 Local`) → `Cinematic Video Shot-List` (`Skill`, `$0 Local`). No swap banner needed (already `$0 Local`).
   - Quick Intent Chip `Build a 3D World / Game` → `Marble by World Labs` (`3D World`, `Free Tier`) → `Claude Code` (`Agent`, `Paid`) → `Unity URP Mobile Toon & Juice` (`Skill`, `$0 Local`). Shows `$0 Local swap`: `Marble by World Labs → Hunyuan3D 2.1` (`1 of 3 tools cost money`).
   - Quick Intent Chip `Ship Code & Apps Fast` → `Claude Sonnet 5.6` (`Paid Model`, `API`) → `Claude Code` (`Agent`, `Paid`) → `Idea-to-MVP Spec Generator` (`Skill`, `$0 Local`). Shows `$0 Local swap`: `Claude Sonnet 5.6 → Qwen3-Coder 30B`. Clicking `Use free version` swaps in place and updates cost summary from `2 of 3 tools cost money` to `1 of 3 tools cost money`.
3. **View 2: Visual Inventory — PASS (with layout defect #4)**
   - All 4 layouts tested: `By Domain` (6 domain headings), `By Type` (`Skills 4`, `Paid Models 2`, `Free Local LLMs 2`, `Agents 2`, `Generators 4`), `Flat Grid` (14 cards), `Compact Table` (14 rows).
   - Superseded item `Runway Gen-3 Alpha` displays muted opacity with `Replaced by Wan 2.2 (ComfyUI)`.
   - Filters verified: `$0 Local & Free` → `10` items; reset `All` → `14` items; `Impossible Before Only` → `3` items (`Marble by World Labs`, `Wan 2.2 (ComfyUI)`, `Qwen3-Coder 30B`); toggled off → `14` items.
   - Compare flow verified: selected 3 cards (`Marble by World Labs`, `Wan 2.2 (ComfyUI)`, `Claude Sonnet 5.6`), sticky bottom tray appeared (`Compare 3 items`), Compare modal rendered side-by-side rows (`Type`, `Cost`, `Runs`, `Unlock`, `Best ideas`, `Pairs with`), closed cleanly, selection cleared.
4. **Slide-Over Drawer & Breadcrumbs — PASS**
   - Scrolled down in `Flat Grid` (`h1` Y `-132.8px`), opened `Unity URP Mobile Toon & Juice` → scroll position preserved (`-132.8px`).
   - Clicked `Marble by World Labs` under **Works best with** → drawer transitioned cleanly and displayed `← Back to Unity URP Mobile Toon & Juice`.
   - Clicked breadcrumb → returned to `Unity URP Mobile Toon & Juice`.
   - Clicked **Copy Skill** → `"Skill copied"` toast displayed.
   - Pressed `Escape` → drawer closed cleanly, scroll position still `-132.8px`.
5. **View 3: Daily Radar — PASS (with mobile defects #1, #2)**
   - Chronological groups verified: `Today`, `This Week`, `This Month`, `Earlier` across all 14 items.
   - Lineage tags verified: `Wan 2.2 (ComfyUI)` shows `Replaces Runway Gen-3 Alpha`; `Runway Gen-3 Alpha` shows `Replaced by Wan 2.2 (ComfyUI)`.
   - Top filters verified: `Impossible Before` (`3`), `New Local/Free Models` (`5`), `All Inventions` (`14`).
6. **View 4: Showcase Wall — PASS**
   - 4 starter showcases rendered cleanly with `Before / Now` impact strips and collapsible workflow steps.
   - Clicked stack chip (`Marble by World Labs`) → opened Slide-Over Inspector; `Escape` closed it.
   - Created `"QA Test Showcase"` (`Coding`, 2 tools) → `"Showcase saved"` toast (`4 → 5`); deleted via 2-click Delete confirm → `"Showcase deleted"` toast (`5 → 4`).
7. **Quick Add & Persistence — PASS**
   - Pressed `N` outside inputs → opened Quick Add modal; `Escape` closed it.
   - Added `QA Test Item` (`Skill`, `Coding`, `Temporary QA audit verification item`, `Impossible Before`) via `+ Quick Add` → count `14 → 15`.
   - Reloaded page → `QA Test Item` persisted (`15` items).
   - Edited & deleted `QA Test Item` via 2-click confirmation, reloaded → restored to `14` items.
8. **Global Search, Backup Popover & Responsive (`390×844`) — PASS (with mobile defects)**
   - Pressed `/` → Command Palette opened; typing `"Claude"` filtered to 3 items; `ArrowDown` moved selection; `Escape` closed.
   - Opened Backup popover in sidebar footer → `Export JSON` (`/api/export`), `Import JSON`, and 30-day `data/backups` notice all visible.
   - At `390×844`: zero document-level horizontal overflow (`body` width `390.4px`), sidebar collapses to `56px` icon rail, Slide-Over Drawer expands full-screen (`390px`), cards stack cleanly in Inventory & Showcase.

- **Console Errors:** None
- **Failed Network / `/api` Requests:** None

---

## 5. Strict UX Audit ("2-Second Glance Rule" vs `CLAUDE.md`)

- **Card Density (`ItemCard.tsx`):** **PASS.** At rest, cards show strictly:
  1. Top row: color-coded Type pill + Cost pill + Status dot
  2. Middle: bold 16px Name + single-line truncated tagline
  3. Highlight strip: Unlock pill (`Impossible Before` / `Time Compression` / `Quality Jump`) or `Replaced by ...` lineage pill
  4. Footer: max 2 domain tags (`Pairs with N` + `Compare` checkbox swap in on hover/focus)
- **Dark-First Palette & Contrast:** **PASS.** `#09090B` canvas, `#121216` cards, `#1E1E24` elevated panels, `#27272A` borders, `#FAFAFA` primary text, `#A1A1AA` secondary text match `CLAUDE.md`.
- **Type Color & Icon Consistency:** **PASS.** Emerald Skill, Violet Paid Model, Cyan Local LLM, Amber Agent, Rose Video, Orange 3D World, Blue Media stay uniform across cards, blueprints, chips, drawer, radar, and compare modal.
- **Unlock Badge Scannability:** **PASS.** Amber glow (`✨ Impossible Before`), Emerald (`⚡ [time delta]`), and Violet (`▲ Pro Quality`) read immediately in under 2 seconds. Superseded card dimming (`opacity-60`) makes retired tools unmistakable.

---

## 6. Issues Found

### Must Fix

1. **Mobile Daily Radar rows severely truncate title + description (`390px`)**
   - *Where:* `src/views/DailyRadarView.tsx:47-50`
   - *Issue:* `item.name` and `item.unlockDelta.now` sit on the same horizontal flex line on mobile (`Marble by World Labs` + `Describe a pl...`, `Cinematic Video Sho...` + `One consist...`).
   - *Impact:* Descriptions and long tool names are unreadable on phones.

2. **Mobile segmented controls render a thick native scrollbar clipping button bottoms (`390px`)**
   - *Where:* `src/components/pills.tsx:127`
   - *Issue:* `overflow-x-auto` causes Windows Chromium to display a thick horizontal scrollbar directly over the bottom edge of `All Inventions | Impossible Before | New Local` (Daily Radar) and `Group by` (Inventory).
   - *Impact:* Visibly clipped buttons and poor touch discoverability.

3. **Blueprint Leverage Summary highlights the wrong tool's `Before → Now`**
   - *Where:* `src/components/Blueprint.tsx:38`
   - *Issue:* `const lead = stack.find((item) => item.unlockDelta.type === 'time_compression') ?? stack[0]!;`
   - *Observed:*
     - `"cinematic launch video"` shows `n8n`'s `1 hr daily → 0` (*"copying data between sites and tools"*) instead of `Wan 2.2`'s `✨ Impossible Before`.
     - `Build a 3D World / Game` shows `Claude Code`'s `3 days → 2 hrs` (*"setup, boilerplate and debugging"*) instead of `Marble by World Labs`'s `✨ Impossible Before`.
   - *Impact:* Contradicts the primary engine/goal the user just asked for.

4. **Inventory Filter Bar wraps onto 2 rows with a dangling divider at `1280px`**
   - *Where:* `src/views/InventoryView.tsx:154-177`
   - *Issue:* `✨ Impossible Before Only` wraps alone onto row 2, leaving the trailing `|` vertical divider stranded after `Watching` on row 1.
   - *Impact:* Breaks `SPEC_V1.md`'s `"Single-Row Filter Bar"` requirement and adds visual noise.

### Polish Suggestions

1. **Skip `backupDaily()` if `inventory.json` is corrupt during `replace()` (`server/store.ts:127`)**
   - Still always create `before-import-<stamp>.json`, so a corrupt file never occupies today's daily backup slot.
2. **Use short domain labels inside `DomainPill` on cards (`src/components/pills.tsx:67-69`)**
   - Full domain labels truncate to `Video Generati...` / `Visuals & Desi...` in `Recent breakthroughs` rails on `1280px`; using `DOMAIN_META[domain].short` aligns cards with group headers and Quick Add.
3. **Hide `CompareTray` while `CompareModal` is open (`src/components/Compare.tsx:9-11`)**
   - Currently the sticky bottom tray remains faintly visible behind the modal backdrop.
4. **Domain tags permanently hidden on touch devices (`src/components/ItemCard.tsx:68-83`)**
   - `[@media(hover:none)]` permanently swaps out domain tags for `Pairs with N` + `Compare`, removing domain glanceability on mobile/tablet.
5. **Document Import replace-all semantics & minor mobile text polish**
   - Clarify whether v1.1 should add optional Merge import (currently replace-all with pre-import backup).
   - Shorten the `Find My Stack` input placeholder slightly so it doesn't clip at `390px` (`Describe an idea, like a prc`).

---

## 7. Exact Fix List for Claude Code

1. **`src/views/DailyRadarView.tsx` (lines 47–50):** Change the title/description wrapper from `flex min-w-0 flex-[1_1_18rem] items-baseline gap-3` to `flex min-w-0 flex-[1_1_18rem] flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3`, and use `sm:max-w-[60%]` on the name span so both name and description remain readable on mobile.
2. **`src/components/pills.tsx` (line 127 & lines 67–69):** In `Segmented`, prevent clipped native scrollbars on narrow viewports (e.g., `flex-wrap` on `< sm` or clean hidden scrollbar with overflow cue). In `DomainPill`, render `DOMAIN_META[domain].short` (with full `domain` as `title`) so card pills don't truncate mid-word.
3. **`src/components/Blueprint.tsx` (line 38):** Default `lead` to `stack[0]!` (the primary engine/model matched to the user's prompt) rather than scanning forward for any `time_compression` tool.
4. **`src/views/InventoryView.tsx` (lines 154–177):** Tighten filter bar spacing/labels or hide the dividers below `2xl` so all filter pills sit cleanly on one row at `1280px` with no dangling `|` divider.
5. **`src/components/Compare.tsx` (lines 9–11):** Return `null` from `CompareTray` when `dialog?.kind === 'compare'`.
6. **`server/store.ts` (line 127):** In `replace()`, only call `backupDaily()` if the existing `inventory.json` parses cleanly; always continue saving `before-import-<stamp>.json`.

---

## 8. Captured Screenshot Evidence

Saved by the browser QA session under:
`%USERPROFILE%\.gemini\antigravity\brain\2190a21c-66d6-4373-b685-a9af23ab1edf\browser_sandbox\screenshots\`

- **Desktop (`1280×800`):**
  - `step_6_shot_1_blueprint_cinematic.png` — Find My Stack (`"cinematic launch video"`, showing `n8n` summary mismatch)
  - `step_6_shot_2_blueprint_3d_world.png` — Find My Stack (`Build a 3D World / Game` + `$0 Local swap` + `Recent breakthroughs` rail)
  - `step_6_shot_3_blueprint_ship_code.png` — Find My Stack (`Ship Code & Apps Fast`)
  - `step_10_shot_1_inventory_by_type.png` — Inventory (`By Type`)
  - `step_10_shot_2_inventory_compact_table.png` — Inventory (`Compact Table`)
  - `step_10_shot_3_inventory_flat_grid.png` — Inventory (`Flat Grid`)
  - `step_12_shot_1_compare_modal.png` — Compare 3 items modal (showing `CompareTray` behind backdrop)
  - `step_21_shot_1_daily_radar_all.png` — Daily Radar timeline + lineage
  - `step_23_shot_1_showcase_wall.png` — Showcase Wall
  - `final_step_50.png` (under `browser_evidence/...`) — Inventory `By Domain` showing the wrapped filter bar & dangling `|` divider
- **Mobile (`390×844`):**
  - `step_40_shot_1_mobile_find_my_stack.png`
  - `step_40_shot_2_mobile_inventory.png`
  - `step_40_shot_3_mobile_daily_radar.png` — Showing clipped segmented scrollbar & row truncation
  - `step_50_shot_1_mobile_showcase_390.png`
  - `step_50_shot_2_mobile_drawer_390.png`
  - `step_50_shot_3_mobile_compact_table_390.png`
