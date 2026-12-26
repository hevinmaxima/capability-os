# CapabilityOS v1.1 — Complete QA & UX Audit Report (`feat/v1.1-signals-radar`)

- **Audit Date:** 2026-12-26
- **Branch / Commit:** `feat/v1.1-signals-radar` (`8c32d26 Add v1.1 Automated Daily Signals Radar`, branched from `6b953a2 Build CapabilityOS v1`)
- **Diff Size:** 32 files changed (`+2527 / -144`)
- **Specs Audited Against:** `CLAUDE.md`, `SPEC_V1_1_RADAR.md`
- **Code Files Modified During Audit:** None (strict read-only audit). Live browser QA ran against an isolated clone of `data/` inside the scratch folder on ports `5174`/`8788`, leaving the real `./data/` files and running server on `5173`/`8787` completely untouched.
- **Final Verdict:** **`READY TO MERGE`**

> **Executive Summary:** `feat/v1.1-signals-radar` passes all typecheck, build, automated test (`131/131`), atomic persistence, data-isolation, fault-tolerance, deduplication, live triage, persistence-across-re-sync, offline Ollama, mobile responsive (`390×844`), and v1-regression checks with **zero console errors** and **zero failed `/api` calls**. All 7 findings are non-blocking polish improvements.

---

## 1. Executive Pass / Fail Matrix

| Area | Status | Exact Results / Notes |
| --- | --- | --- |
| **TypeScript (`npx tsc --noEmit`)** | **PASS** | Exit `0`, zero diagnostics |
| **Production Build (`npm run build`)** | **PASS** | Exit `0`, `2,278` modules transformed, built in `1.88s` |
| **Automated Tests (`npm test`)** | **PASS** | Exit `0`, **6/6 test files, 131/131 tests passed** (`2.76s`) |
| **Atomic Writes (`signals.json`)** | **PASS** | Reuses `writeFileAtomic()` (`temp + fsync + Windows lock retry + rename`), queue-serialized |
| **Storage Isolation** | **PASS** | Raw signals never enter `inventory.json` or `./data/backups/` (verified in isolated QA run) |
| **Corrupted `signals.json` Protection** | **PASS** | Reports clear error on `SyntaxError`/`ValidationError`; never silently overwrites; keeps Inventory working |
| **Real Data Integrity Check** | **PASS** | `78` signals (`77 new`, `1 promoted`), `0` duplicate IDs, `0` URL overlaps with Inventory, `0` empty fields, `0` HTML leftovers, max summary length `120` chars |
| **Per-Source Fault Tolerance (`POST /api/signals/sync`)** | **PASS** | `8s` timeout per source. Broken RSS (`http://127.0.0.1:19998/nope.xml`) failed gracefully (`Could not connect`) while all 10 other sources succeeded. Live GitHub 403/429 rate limits surfaced in Sources drawer without crashing sync |
| **Deduplication** | **PASS** | Canonical URL SHA-256 hashing checks `dismissedIds`, existing `signals`, and `inventory.json` `sourceUrl`s (re-checked after async fetch) |
| **Sidebar Unread Badge & Tab Toggle** | **PASS** | Numeric green badge `77` on desktop, green dot on mobile icon rail; `Incoming Signals (77)` ↔ `My Tracked Timeline` switches cleanly |
| **Filter Chips** | **PASS** | `All` `77`, `Local LLMs` `30`, `Agents & Skills` `23`, `Video` `6`, `3D World` `10`, `GitHub` `28`, `Hugging Face` `25` |
| **Triage: Watch (1-Click)** | **PASS** | `Rogue` → toast `"Added to Inventory as Watching"`, badge `77 → 76`, saved in Inventory as `Watching` with `▲ Not tried yet` |
| **Triage: Promote (Pre-filled Modal)** | **PASS** | `Microsprite` → opened `QuickAddModal` (`Promote to Inventory`) pre-filled with Name, Type, Domain, Tagline, Cost, Status, Source URL; saving marked signal `promoted`, badge `76 → 75` |
| **Triage: Dismiss + Undo** | **PASS** | Full round-trip verified on `"How I build and release Datasette plugins (Datasette Advent Day 25)"`: `74 → 73 → 74` |
| **Triage: Clear Remaining + Undo** | **PASS** | Under `Video` filter (`6` rows), cleared queue (`"6 signals cleared"` toast), clicked `Undo`, restored all `6` |
| **Persistence Across Re-Sync & Reload** | **PASS** | `Sync Now` updated timestamp to `"Synced just now"`; watched (`Rogue`), promoted (`Microsprite`), and dismissed (`Pelican brass band Christmas carols`) did **not** reappear; reload preserved badge `74` |
| **Sources Drawer & Offline Ollama** | **PASS** | Toggle `Hugging Face Blog` OFF and custom RSS (`QA Feed` / `https://example.com/qa-feed.xml`) persisted across reload. Offline Ollama (`http://127.0.0.1:19999`) failed silently with zero console/API errors or Ollama error toasts |
| **Desktop Layout (`1280×800`, `1024×768`)** | **PASS** | Zero overlap between left pill column, title/summary, and right action buttons (`Promote`, `Watch`, `X`) at both widths |
| **Mobile Layout (`390×844`)** | **PASS** | Zero horizontal overflow, no clipped native scrollbars, clean stacked action row, readable `My Tracked Timeline`, full-width scrollable `Sources` drawer |
| **v1 Regressions** | **PASS** | `Find My Stack`, `Inventory`, and `Showcase` all work cleanly; earlier v1 defects (Blueprint summary mismatch, `1280px` filter bar wrap, mobile `TrackedTimeline` rows, short domain pills) are resolved |
| **Console Errors & Failed `/api` Calls** | **PASS** | `0` console errors, `0` failed `/api` requests |

---

## 2. Build, Typecheck & Test Results

| Command | Exit Code | Key Output |
| --- | --- | --- |
| `npx tsc --noEmit` | `0` | Clean, zero errors |
| `npm run build` | `0` | `vite v8.4.6` — `2278 modules transformed`, `dist/index.html` (`0.51 kB`), `dist/assets/index-BcU9HylS.css` (`31.44 kB`), `dist/assets/index-D360iJJ3.js` (`238.77 kB`), built in `1.88s` |
| `npm test` | `0` | **6 passed (6), 131 passed (131)** in `2.76s` |

Test breakdown:
- `tests/signalClassifier.test.ts` — **33 passed** (`31ms`)
- `tests/signalsUi.test.ts` — **31 passed** (`20ms`)
- `tests/matcher.test.ts` — **15 passed** (`52ms`)
- `tests/radarFetcher.test.ts` — **19 passed** (`151ms`)
- `tests/data.test.ts` — **17 passed** (`673ms`)
- `tests/signals.test.ts` — **16 passed** (`624ms`) *(intentionally emits stderr testing damaged `signals.json` handling)*

---

## 3. Storage Isolation, Data Integrity & Sync Resilience Audit

### 3.1 Atomic Writes & Strict Separation
- **`server/signalsStore.ts:154-162`:** Imports and reuses `writeFileAtomic()` from `server/store.ts` (temp file `${target}.${process.pid}.tmp` → `handle.sync()` → retry loop for Windows `EPERM`/`EACCES`/`EBUSY` → atomic `fs.rename`). All mutations are serialized through `enqueue()`.
- **`server/signalsStore.ts:132-147`:** Missing `signals.json` returns `emptyDatabase()` (10 default zero-key sources, `autoSyncDailyOnOpen: true`, Ollama disabled). Damaged `signals.json` throws a descriptive error without overwriting the file and without affecting `inventory.json`.
- **`server/radarService.ts:41-44`:** Lock ordering is always `signals` first, `inventory` second, preventing deadlocks/interleaving when `quickWatch` or `promote` updates both files.
- **Backup Isolation Verified:** After running live `Sync Now`, `Watch`, `Promote`, `Dismiss`, `Clear Remaining`, and `Sources` edits in `qa-data`, `qa-data/backups/` still contained only the untouched `inventory-2026-12-26.json` (`24,364` bytes).

### 3.2 Real Data Verification (Read-Only Snapshot)
- **`./data/inventory.json`:** `25,127` bytes — `15` items (`11` with `sourceUrl`), `4` showcases (unchanged during QA).
- **`./data/signals.json`:** `50,987` bytes — `lastSyncedAt: 2026-12-26T07:59:37.019Z`, `autoSyncDailyOnOpen: true`, `ollamaConfig.enabled: false`, `10` sources (all enabled), `78` signals (`77 new`, `1 promoted`), `0` dismissedIds (unchanged during QA).
  - By source type: `huggingface=25`, `github=28`, `hackernews=9`, `rss=16`
  - By suggested type: `local_llm=30`, `agent=16`, `world_3d=10`, `media_gen=8`, `skill=8`, `video_gen=6`
  - Hygiene checks: `0` duplicate IDs, `0` URL overlaps between `new` signals and `inventory.json`, `0` empty title/summary/sourceUrl fields, `0` HTML/entity leftovers, true UTF-8 max summary length = `120` chars (`0` over 120).
- **`./data/backups/inventory-2026-12-26.json`:** `24,364` bytes (unchanged during QA).

### 3.3 Live Fault-Tolerance & Deduplication Test (`POST /api/signals/sync`)
Tested live against the isolated clone with both:
1. A broken custom RSS feed enabled (`http://127.0.0.1:19998/nope.xml`)
2. Offline Ollama enabled (`http://127.0.0.1:19999`)

Result: **`ADDED=0`, `TOTAL_SIGNALS=78`, `LAST_SYNCED=2026-12-26T08:04:24.461Z`**

| Source ID | `ok` | `found` | `error` |
| --- | --- | --- | --- |
| `hf-models` | `true` | `15` | — |
| `hf-spaces` | `true` | `10` | — |
| `gh-agents` | `true` | `11` | — |
| `gh-local-llm` | `true` | `13` | — |
| `gh-3d-video` | `true` | `6` | — |
| `hn-show` | `true` | `9` | — |
| `rss-ollama` | `true` | `3` | — |
| `rss-simon-willison` | `true` | `5` | — |
| `rss-hf-blog` | `true` | `5` | — |
| `rss-comfyui` | `true` | `3` | — |
| `custom-qa-bad` | `false` | `0` | `Could not connect` |

- `server/radarFetcher.ts:243-264` isolates failures per source inside `Promise.all` with `AbortSignal.timeout(8000)`.
- `server/radarFetcher.ts:41-43` catches `429` and GitHub `403` as `"Rate limit reached, try again in a few minutes"`.
- `server/ollama.ts:52-81` runs a `1.5s` health check on `/api/tags` and silently returns deterministic summaries on any failure/timeout/format mismatch.
- `server/radarService.ts:83-92` re-checks `trackedIds`, `dismissedIds`, and existing `signals` inside `signals.update()` after fetching finishes, preventing race conditions during async sync.

---

## 4. Live Browser End-to-End Verification

Isolated app tested at `http://127.0.0.1:5174/` (proxying `/api` to `http://127.0.0.1:8788`).

### 4.1 Desktop (`1280×800` & `1024×768`)
- **Initial Load & Badge:** Sidebar displays green unread badge `77` on **Daily Radar**. `Daily Radar` shows `Incoming Signals (77)` and `My Tracked Timeline`, plus `Sync Now` and `Sources`.
- **Filter Chips (exact visible counts / `Clear Remaining (N)`):**
  - `All`: **77** | `Local LLMs`: **30** | `Agents & Skills`: **23** | `Video`: **6** | `3D World`: **10** | `GitHub`: **28** | `Hugging Face`: **25**
- **Watch (`Rogue` — Local LLM):** Clicking `Watch` showed toast `"Added to Inventory as Watching"`, collapsed the row, dropped badge `77 → 76`, and created `Rogue` in Inventory with status `Watching`, cost `$0 Local`, domain `Research`, and badge `▲ Not tried yet`.
- **Promote (`Microsprite` — 3D World):** Clicking `Promote` opened `QuickAddModal` titled `"Promote to Inventory"`, pre-filled with Name (`Microsprite`), Type (`3D World`), Domain (`3D World`), Tagline (`Pixel art editor with Godot/Phaser export and MCP`), and Deep details (`Free Tier, Watching, microsprite.com`). Entered Before (`Manual`) → Now (`1 click`), saved → badge dropped `76 → 75`, signal removed from queue.
- **Dismiss + Undo:**
  - Dismissed `"Pelican brass band Christmas carols"` → `75 → 74` (left dismissed for re-sync check).
  - Verified full Dismiss + `Undo` round-trip on `"How I build and release Datasette plugins (Datasette Advent Day 25)"` → `74 → 73`, clicked `Undo` toast → restored row and badge returned to `74`.
- **Clear Remaining + Undo:** Selected `Video` filter (`6` items), clicked `Clear Remaining (6)` → emptied queue, toast `"6 signals cleared"` with `Undo`, clicked `Undo` → restored all `6`. Back on `All` = `74`.
- **Re-Sync & Reload Persistence:** Clicked `Sync Now` → spinner ran, timestamp updated to `"Synced just now"`, count remained `74`. Verified `Rogue`, `Microsprite`, and `Pelican brass band Christmas carols` did **not** reappear. Reloaded page → badge and `Incoming Signals (74)` remained `74`.
- **Sources Drawer & Offline Ollama:**
  - Post-sync counts rendered next to sources (`15 found`, `10 found`, `9 found`, `3 found`, `5 found`), while 2 GitHub sources showed `"Rate limit reached, try again ..."` and the synthetic broken feed showed `"Timed out"`.
  - Toggled `Hugging Face Blog` OFF and added custom RSS (`QA Feed` / `https://example.com/qa-feed.xml`). Reloaded page → both persisted.
  - Enabled `Clearer summaries with Ollama` pointed at `http://127.0.0.1:19999`, ran `Sync Now` → completed smoothly (`"No new signals. 3 sources could not be read"` for GitHub rate limits & `QA Feed` timeout) with zero console errors, zero `/api` errors, and zero Ollama error toasts.
  - Restored `QA Feed` removed, `Hugging Face Blog` ON, Ollama OFF.
- **v1 Regressions & Earlier v1 Fixes:**
  - **Find My Stack:** Clicking `Build a 3D World / Game` rendered the 3-card blueprint and `$0 Local swap`; **summary bar now properly shows `Marble by World Labs`'s `Impossible Before`** (*"A walkable environment needed a 3D artist and weeks of modelling → Describe a place, then walk through it and export it"*), and `Recent breakthroughs` uses short domain pills (`3D World`, `Visuals`, `Research`, `Video`).
  - **Inventory:** Shows `17` items in QA clone (15 original + `Microsprite` + `Rogue`). **All filter chips fit cleanly on a single row at `1280px`** with no dangling divider.
  - **Showcase:** 4 showcase cards rendered cleanly; clicking stack chip `"Marble by World Labs"` opened the Slide-Over Inspector.
- **SignalRow Geometry (`1280×800` & `1024×768`):** Zero overlap between left pill column (`SourceIcon + TypePill + metricBadge`), middle title/summary column, and right action buttons (`Promote`, `Watch`, `X`).

### 4.2 Mobile (`390×844`)
- **Sidebar Icon Rail:** Compact `w-14` rail displays the green unread dot cleanly on the Daily Radar icon.
- **Incoming Signals:** Zero horizontal overflow. Segmented toggle (`Incoming Signals (74) | My Tracked Timeline`) fits cleanly with no clipped scrollbar. Action buttons (`+ Promote`, `Watch`, `X`) sit cleanly on a dedicated bottom row of each card with comfortable tap targets.
- **My Tracked Timeline:** No clipped native scrollbar. Timeline rows stack cleanly with readable multi-line descriptions (`line-clamp-2`).
- **Sources Drawer:** Opens full-width (`390px`) with smooth vertical scrolling.

### 4.3 Console & Network Errors
- **Console Errors:** None (`0`).
- **Failed `/api` Requests:** None (`0`).

---

## 5. Issues Found

### Must Fix
None.

### Polish Suggestions
1. **Default GitHub queries exceed unauthenticated Search API rate limit (`10 req/min`)**
   - *Where:* `server/signalsStore.ts:20-22` and `server/radarFetcher.ts:132-158`
   - *Details:* The 3 default GitHub sources split into **7 unauthenticated searches minimum** (up to **14** if any search returns `< 5` and triggers the `wider` fallback). Observed live on a second `Sync Now` within 60 seconds: `2` of `3` GitHub sources hit `"Rate limit reached, try again in a few minutes"` (handled gracefully without crashing).
   - *Fix idea:* Skip the `wider` fallback when `githubToken` is unset, or consolidate default GitHub queries, and mention optional `GITHUB_TOKEN` inside the Sources drawer.

2. **Long source names truncate beside inline rate-limit errors in `SourcesDrawer`**
   - *Where:* `src/components/SourcesDrawer.tsx:42-58`
   - *Details:* On both `1280×800` and `390×844`, names like `GitHub Local LL...` and `GitHub 3D & Vid...` clip when `"Rate limit reached, try again ..."` renders inline.
   - *Fix idea:* Display sync error text as a sub-line below the source name.

3. **Transient `X found` counts disappear after reload**
   - *Where:* `src/state/useRadar.ts:18`
   - *Details:* `sourceResults` is only kept in client memory; reloading clears per-source health/counts until the next `Sync Now`.
   - *Fix idea:* Optionally persist last `sourceResults` in `signals.json` if you want post-reload visibility.

4. **Tight single-line truncation in `SignalRow` at `1024px` and `390px`**
   - *Where:* `src/components/SignalRow.tsx:36-63`
   - *Details:* `lg:flex-nowrap` squeezes title/summary at `1024px`, and single-line `truncate` cuts off context on `390px` mobile.
   - *Fix idea:* Switch row nowrap breakpoint from `lg:` to `xl:` and allow `line-clamp-2` on `< sm`.

5. **Minor API edge case in `promote()`**
   - *Where:* `server/radarService.ts:162-170`
   - *Details:* Unlike `quickWatch()` (`lines 136 & 140`), `promote()` does not check for an already-tracked `sourceUrl` or remove `signalId` from `dismissedIds`. Not reachable through normal UI flows (only direct API calls).

6. **Minor mobile wrapping on `My Tracked Timeline` filter bar**
   - *Where:* `src/components/TrackedTimeline.tsx:84`
   - *Details:* At `390×844`, `All Inventions | Impossible Before | New Local/Free Models` wraps onto 2 lines inside one rounded container (`53.6px` tall).
   - *Fix idea:* Use shorter labels (`All`, `Impossible`, `Local/Free`) or separate wrapped pills on `< sm`.

7. **Minor React `useEffect` dependency hygiene**
   - *Where:* `src/state/useRadar.ts:69-75`
   - *Details:* `useEffect` omits `[]` (safe because of `started.current`, though adding `[]` is clearer and avoids re-entering on every render).

---

## 6. Screenshot Evidence

Saved by the browser QA session under:
`%USERPROFILE%\.gemini\antigravity\brain\fbca73d8-f257-4b8a-aa7b-c1212066f711\browser_sandbox\screenshots\`

- **Desktop (`1280×800` & `1024×768`):**
  - `step_6_shot_1.png` — Daily Radar (`My Tracked Timeline`, badge `77`, tab toggle)
  - `step_12_shot_1.png` — `Promote to Inventory` pre-filled modal (`Microsprite`)
  - `step_24_shot_1.png` & `step_34.png` — `Radar sources` drawer (initial & post-sync showing `15 found`, rate-limit status, `QA Feed` timeout, `Hugging Face Blog` off)
  - `step_39_shot_1.png` — `Incoming Signals` at `1024×768`
  - `step_42_shot_1.png` — `Find My Stack` (confirming fixed `Impossible Before` summary & short domain pills)
  - `step_42_shot_2.png` — `Inventory` `By Domain` (confirming single-row `1280px` filter bar + `Microsprite`)
  - `step_42_shot_3.png` — `Inventory` `Flat Grid`
  - `step_46_shot_1.png` — `Showcase` Wall
- **Mobile (`390×844`):**
  - `step_51_shot_1.png` — `Incoming Signals` (`390×844`)
  - `step_51_shot_2.png` — `My Tracked Timeline` (`390×844`)
  - `step_51_shot_3.png` — `Radar sources` drawer (`390×844`)
