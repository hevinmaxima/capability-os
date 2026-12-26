# CapabilityOS — Add-On Specification (v1.1: Automated Daily Signals Radar)

We are upgrading **CapabilityOS** with **v1.1: Automated Daily Signals Radar**.

Your #1 UX priority remains **Zero Cognitive Friction**: auto-fetched AI updates must NEVER clutter the curated Inventory or create reading fatigue. Every fetched breakthrough lands in a clean, glanceable **Incoming Signals** triage queue inside `DailyRadarView`, where the user can promote great finds into the Inventory in 1 click or dismiss noise permanently.

All sources must work **100% free with zero paid API keys** out of the box.

---

## 1. Data & Storage Separation (Keep Inventory Backups Clean)
Do NOT mix raw fetched feeds into `./data/inventory.json`. Create a separate local file `./data/signals.json` with atomic writes:

```typescript
export type SignalSourceType = 'huggingface' | 'github' | 'hackernews' | 'rss';

export interface RadarSignal {
  id: string; // Deterministic hash of sourceUrl for deduplication
  title: string;
  summary: string; // Cleaned, max 120 chars, plain English
  sourceUrl: string;
  sourceType: SignalSourceType;
  sourceName: string; // e.g., "GitHub Trending", "HF Models", "Show HN", "Ollama Releases"
  metricBadge?: string; // Glanceable proof of traction, e.g. "★ 840", "190 pts", "Trending"
  suggestedType: ItemType; // Auto-classified: local_llm | agent | skill | video_gen | world_3d | paid_model | media_gen
  suggestedDomains: DomainTag[];
  suggestedCostTier: CostTier;
  suggestedUnlockHint?: string; // Optional short guess, e.g. "New Open-Weight Model" or Ollama summary
  publishedAt: string; // ISO date
  fetchedAt: string; // ISO date
  status: 'new' | 'promoted' | 'dismissed';
}

export interface SignalSourceConfig {
  id: string;
  name: string;
  type: SignalSourceType;
  enabled: boolean;
  urlOrQuery: string;
  defaultItemType?: ItemType;
}

export interface SignalsDatabase {
  lastSyncedAt: string | null;
  autoSyncDailyOnOpen: boolean;
  ollamaConfig: {
    enabled: boolean;
    baseUrl: string; // Default: "http://localhost:11434"
    model: string;   // Default: "llama3.2" or user-editable
  };
  sources: SignalSourceConfig[];
  signals: RadarSignal[];
  dismissedIds: string[]; // Persisted permanently so dismissed items never return
}
```

---

## 2. Backend Fetcher Engine (`server/radarFetcher.ts`)
Build a resilient, parallel feed fetcher that gracefully skips any temporarily unreachable source (never crash the whole sync if one site times out; use an 8-second per-source timeout and return a per-source sync status report).

Include these **4 Free, Zero-Key Default Sources**:
1. **Hugging Face Trending Models & Spaces** (`huggingface`):
   - Models: `https://huggingface.co/api/models?sort=trendingScore&direction=-1&limit=15`
   - Spaces (great for interactive 3D/Video/Image demos): `https://huggingface.co/api/spaces?sort=trendingScore&direction=-1&limit=10`
   - Auto-tag models as `local_llm` / `free_local` (or `video_gen` / `world_3d` if pipeline tags or names match video/3d/mesh/diffusion).
2. **GitHub Fast-Rising AI Tools, Agents & Skills** (`github`):
   - Query GitHub public Search API (`https://api.github.com/search/repositories`) for repos created or pushed in the last 14 days with > 150 stars across curated queries:
     - Agents & MCP Skills (`topic:mcp OR topic:ai-agent OR "claude-code"`)
     - Local LLMs & Inference (`topic:local-llm OR topic:ollama OR topic:gguf`)
     - 3D World & Video Gen (`"3d generation" OR "video generation" OR "world model"`)
   - Note: Add standard `User-Agent: CapabilityOS-Local` header and support an optional `GITHUB_TOKEN` env variable if the user ever wants higher rate limits, while working smoothly without one.
3. **Hacker News High-Signal Launches** (`hackernews`):
   - Use free Algolia API (`https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&numericFilters=points>35`) filtered locally for AI, LLM, Agent, MCP, 3D, Video, Local, or Skill keywords.
4. **Curated RSS / Atom Release Feeds** (`rss` using `rss-parser`):
   - Pre-configure 4 high-signal feeds (editable by user):
     - Ollama Releases (`https://github.com/ollama/ollama/releases.atom`)
     - Simon Willison's AI & Tools Weblog (`https://simonwillison.net/atom/everything/`)
     - Hugging Face Blog (`https://huggingface.co/blog/feed.xml`)
     - ComfyUI Releases (`https://github.com/comfyanonymous/ComfyUI/releases.atom`)

### Smart Auto-Classifier & Deduplicator (`server/signalClassifier.ts`)
- **Deduplicate** against:
  1. `signals.json` existing `dismissedIds`
  2. Already-fetched `signals`
  3. Existing `sourceUrl` entries in `./data/inventory.json` (never suggest something the user already tracks).
- **Deterministic Auto-Tagging (Zero API Cost):** Inspect title, description, and source tags to cleanly assign `suggestedType`, `suggestedDomains`, and `suggestedCostTier`, and strip noisy markdown/HTML so `summary` is always a crisp 1-line sentence.
- **Optional Local LLM Polish (Ollama Adapter):** If `ollamaConfig.enabled` is true and `localhost:11434` responds to a quick health check, pass newly fetched items in small batches to rewrite the 1-line plain-English `summary` and generate a short `suggestedUnlockHint` (e.g., *"Runs 3D mesh gen locally on 8GB VRAM"*). If Ollama is off or unreachable, silently fall back to the deterministic classifier with zero errors.

---

## 3. New Backend Endpoints (`server/index.ts`)
Add cleanly alongside existing endpoints:
- `GET /api/signals` — returns `SignalsDatabase` + count of `new` signals.
- `POST /api/signals/sync` — runs `radarFetcher.ts`, saves new deduplicated signals, updates `lastSyncedAt`, returns `{ addedCount, sourceResults, signals }`.
- `POST /api/signals/:id/dismiss` — marks dismissed and appends `id` to `dismissedIds`.
- `POST /api/signals/dismiss-all-visible` — bulk dismiss filtered/old noise in 1 click ("Clear Queue").
- `POST /api/signals/:id/quick-watch` — 1-click converts signal directly into an `InventoryItem` (status: `watching`) in `inventory.json`, marks signal `promoted`, and returns both updated records.
- `PUT /api/signals/config` — saves toggled sources, custom RSS/GitHub feeds, daily auto-sync toggle, and Ollama settings.

---

## 4. UI / UX Upgrade Inside `DailyRadarView` (Glance-First Triage)

### A. Sidebar Badge & Auto-Sync
- Show a subtle numeric pill on the **Daily Radar** sidebar icon when unread `new` signals exist (e.g., `Radar  12`).
- If `autoSyncDailyOnOpen` is enabled and `lastSyncedAt` is older than 20 hours, trigger a silent background sync once on app load and show a non-intrusive toast (`"Daily Radar updated: 7 new AI signals"`).

### B. Clean 2-Tab Header inside `DailyRadarView`
At the top of `DailyRadarView`, add a clean segmented toggle + right-aligned action controls:
- **Left Segmented Toggle:**
  - `Incoming Signals (N)` — the daily auto-fetched triage inbox
  - `My Tracked Timeline` — the existing curated chronological breakthrough timeline
- **Right Controls:**
  - **`↻ Sync Now`** button (with animated spinner + relative timestamp like `"Synced 2h ago"`)
  - **`⚙ Sources`** button (opens a clean slide-over drawer to toggle sources on/off, add custom RSS URLs, or enable optional local Ollama summarization)

### C. Glanceable Signal Row / Card Design (Zero Brainstorm Triage)
Inside `Incoming Signals`, add compact filter chips (`All`, `Local LLMs`, `Agents & Skills`, `Video`, `3D World`, `GitHub`, `Hugging Face`) and a `Clear Remaining` button.

Each Signal Card is a compact, scannable horizontal row showing ONLY:
1. **Left:** Source micro-icon + Color-coded **Suggested Type Pill** + **Traction Metric Badge** (`★ 1.2k`, `Trending`, `140 pts`).
2. **Middle:** **Title** (clickable external link icon to inspect source) + **1-Line Clean Summary** + optional subtle `suggestedUnlockHint` pill.
3. **Right (3 Instant 1-Click Actions):**
   - **`+ Promote`** (Primary emerald button) — opens the existing `QuickAddModal` **pre-filled** with Name, Type, Domains, Cost Tier, 1-line summary, and Source URL. User just fills or confirms the Unlock Impact and hits Save; saving automatically marks the signal as `promoted`.
   - **`👁 Watch`** (Secondary subtle button) — instant 1-click saves straight to Inventory as `Watching` with a toast (`"Added to Inventory as Watching"`). No modal needed.
   - **`✕`** (Icon button) — permanently dismisses with smooth row collapse and an `"Undo"` toast for 5 seconds.

---

## 5. Verification Checklist
1. Install `rss-parser` (and any needed types) cleanly in `package.json`.
2. Verify `npx tsc --noEmit` and `npm run build` pass with zero errors.
3. Test `POST /api/signals/sync` live to verify real items are fetched, deduplicated, and cleanly auto-tagged across Hugging Face, GitHub, HN, and RSS.
4. Confirm that dismissing an item removes it permanently across re-syncs, and promoting an item pre-fills `QuickAddModal` and persists cleanly into `./data/inventory.json` without corrupting backups.
5. Update `README.md` with a short section explaining how to customize RSS sources and optionally connect local Ollama.
