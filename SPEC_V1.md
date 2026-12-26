# CapabilityOS — Complete Build Specification (v1)

You are a Staff Frontend & Product Engineer. Build **CapabilityOS**, a local-first web application that functions as an **AI Capability, Skill & Leverage Inventory** with daily invention tracking and a proof-of-work showcase.

Your #1 engineering and UX priority is **Zero Cognitive Friction ("Glance First, Drill on Demand")**. The user must understand 80% of what an item does, what it costs, and what new capability it unlocks just by looking at the screen for 2 seconds—and smoothly drill into deep details only when clicked.

---

## 1. Visual & UX Engineering Rules (Strict Requirements)

### A. Visual Encoding System (Understand Without Reading)
Use a sleek, dark-first high-contrast interface (`#09090B` canvas, `#121216` surface cards, `#1E1E24` elevated panels, `#27272A` crisp 1px borders, `#FAFAFA` primary text, `#A1A1AA` secondary text).

Assign a **strict, consistent color + icon identity** to every `type` across the entire app (cards, badges, filters, charts, and recipe blueprints):
- **Skill** (reusable prompt / workflow / MCP): Emerald (`#10B981`) + `Sparkles` icon
- **Paid AI Model** (frontier cloud LLM): Violet (`#8B5CF6`) + `Brain` icon
- **Free Local LLM** (open-weight / offline): Cyan (`#06B6D4`) + `Cpu` icon
- **Agent** (autonomous coding/task runner): Amber (`#F59E0B`) + `Bot` icon
- **Video Generation**: Rose (`#F43F5E`) + `Film` icon
- **3D World / Spatial / Game**: Orange (`#F97316`) + `Box` icon
- **Media / Audio / Other Gen**: Blue (`#3B82F6`) + `Wand2` icon

Assign a consistent **Unlock Impact Badge** to visually highlight market breakthroughs:
- `NEW_CAPABILITY`: Glowing gold/amber pill -> `✨ Impossible Before`
- `TIME_COMPRESSION`: Emerald pill -> `⚡ [e.g. 3 days → 15 min]`
- `QUALITY_JUMP`: Violet pill -> `▲ Pro Quality`

Assign a subtle **Adoption Status Dot** on the top-right of every card:
- `Adopted` (Green dot — actively in stack)
- `Testing` (Blue dot)
- `Watching` (Gray dot)
- `Superseded` (Muted card opacity + badge `Replaced by [Tool Name]`)

### B. Strict Card Density Rule (The 2-Second Glance)
Cards in the main grid MUST NOT contain paragraphs or clutter. Every card displays ONLY:
1. Top Row: Color-coded **Type Pill** (left) + **Cost Pill** (`$0 Local`, `Free`, `Paid`, `API`) & **Status Dot** (right).
2. Middle: **Item Name** (bold, 16px) + **1-Line Plain-English Purpose** (max 1 line, truncated cleanly—answers "What work does this do?").
3. Highlight Strip: The **Unlock Pill** (e.g., `⚡ 2 days → 10 min` or `✨ Impossible Before`).
4. Footer: Max 2 **Domain Tags** + subtle count of linked stack items (e.g., `Pairs with 3`) + quick `Compare` checkbox on hover.

### C. Progressive Disclosure Flow (Slide-Over Inspector Drawer)
- Clicking any card MUST NOT navigate away or lose scroll position. Open a smooth **Right Slide-Over Inspector Drawer** (520px wide on desktop, full-screen on mobile) with ESC-to-close.
- Inside the Drawer, organize details into scannable visual blocks:
  1. **Header:** Name, Type, Cost, Status switcher dropdown (1-click update), Edit button, External link.
  2. **The Unlock Box (Before vs. Now):** Side-by-side split box comparing `Before` (muted/red tint) -> `Now` (emerald tint) so the leverage is visually obvious.
  3. **Best For Ideas:** Crisp pill tags of creative/business ideas this unlocks.
  4. **Works Best With (Interactive Stack Chips):** Clickable chips of linked models, agents, and skills. **Crucial UX:** Clicking a linked chip transitions the drawer directly to that linked item and shows a clickable **breadcrumb trail** at the top of the drawer (`← Back to [Previous Item]`) so the user can effortlessly explore connected stacks.
  5. **Reusable Skill / Prompt Block** (when present): Monospace box with a 1-click **Copy Skill** button + toast confirmation.
  6. **Linked Showcases:** Mini-cards of any Showcase Recipes using this item.

---

## 2. Information Architecture (Only 4 Clean Views + Global Bar)

Use a slim left sidebar (collapsible to icons) or clean top navigation bar with **only 4 primary views**, plus a global `Cmd+K` / `/` instant search bar and a prominent **`+ Quick Add`** button in the top-right header.

### View 1: Find My Stack (Default Home — Zero Brainstorm Mode)
Designed so the user never stares at a blank screen wondering where to look:
- **Top Hero Bar:** Clean search/intent input: *"What do you want to create or solve today?"*
- **Quick Intent Chips (Zero-Typing Triggers):** 6 one-click visual buttons directly underneath:
  - `Build a 3D World / Game`
  - `Generate Cinematic Video`
  - `Run $0 Local Private AI`
  - `Ship Code & Apps Fast`
  - `Automate Daily Research`
  - `Design Visuals & Assets`
- **Instant Blueprint Output:** Typing an idea OR clicking a chip immediately renders a **Visual Stack Blueprint** showing connected cards in a clear flow:
  `[Primary Model / Engine]` -> `[Agent / Runner]` -> `[Reusable Skill]`
  - Directly beneath the blueprint, show a **Leverage Summary Bar**: Total estimated cost (`$0 Local` vs `Paid`), **Before vs. Now** time saved, and a **"Save as Showcase Recipe"** button.
  - Also show alternative **"Free / $0 Local Swap"** suggestions whenever a paid model is recommended.
- **Below the Fold:** Two compact horizontal preview rails: **"Today's / Recent Breakthroughs"** (latest 4 inventions) and **"Top Adopted Stack"** (quick access to daily drivers).

### View 2: Visual Inventory (Smart Auto-Organization)
No manual folders required. Everything auto-organizes via a 1-click **Group By** segmented control:
- **Group By Toggle:** `By Domain` (Video, 3D World, Coding, Automation, Visuals, Audio, Research) | `By Type` (Skills, Paid Models, Free Local LLMs, Agents, Generators) | `Flat Grid` | `Compact Table`
- **Single-Row Filter Bar:** Clickable filter pills for Type, Cost (`All` / `$0 Local & Free` / `Paid`), Status (`Adopted`, `Testing`, `Watching`), and a toggle for `✨ Impossible Before Only`.
- **Sticky Compare Tray:** Checking 2–3 cards pops up a compact bottom bar (`Compare 2 items →`). Clicking it opens a clean side-by-side comparison modal comparing Type, Cost, Local vs. Cloud, Unlock Delta, Best Ideas, and Paired Tools.

### View 3: Daily Invention Radar (Track the Moving Market)
Designed to track daily AI breakthroughs without becoming an overwhelming news feed:
- **Chronological Timeline:** Grouped automatically into `Today`, `This Week`, `This Month`, and `Earlier`.
- **Breakthrough Highlighting:** Each timeline row shows Date, Color Type Pill, Name, 1-line capability unlocked, and the **Unlock Badge**.
- **Lineage / Superseded Tracking:** If a new tool replaces an older one, display a clean visual tag (`Replaces [Old Tool]`) and let users mark older items as `Superseded` in 1 click so the active inventory stays razor-sharp.
- **Top Filter:** Quick toggle between `All Inventions`, `Impossible Before`, and `New Local/Free Models`.

### View 4: Showcase Wall (Idea → Stack → Output)
A clean, presentation-ready gallery of verified workflows and creations:
- Each Showcase Card is a visual story:
  - **The Idea / Goal** (clear headline)
  - **The Exact Stack Used** (clickable color-coded mini-chips for the Model + Agent + Skill—clicking any chip opens its Slide-Over Inspector)
  - **Before vs. Now Impact Strip** (e.g., *"Before: Needed 3-person team & 2 weeks → Now: Solo in 3 hours"*)
  - **Output / Proof Notes** (links, summary, or prompt recipe with 1-click Copy Workflow).
- Includes a **`+ New Showcase`** modal that lets you pick tools from your inventory via clickable pills.

---

## 3. Frictionless Capture (`+ Quick Add` Modal)
Logging a new skill, model, or daily invention must take **under 15 seconds**:
- **Step 1 (Always Visible — Only 5 Essential Fields):**
  1. Name
  2. Type (clickable color-coded pill selector)
  3. Domain (clickable multi-select pills)
  4. 1-Line "What work does it do?"
  5. Unlock Impact (`Impossible Before` / `Time Compression` / `Quality Jump` + short Before → Now text)
- **Step 2 (Collapsed by Default — "Add Deep Details ▾"):**
  - Cost Tier, Status, Best-for Idea tags, Pairs With (multi-select from existing items), Reusable Skill / Prompt text, Source URL, Supersedes (optional dropdown).
- Keyboard shortcut `N` (when not typing in an input) opens `+ Quick Add` instantly.

---

## 4. Technical Architecture & Local-First Persistence

Build this as a rock-solid, zero-native-dependency local web app that starts with **one single command** (`npm run dev`):
- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS + `lucide-react` icons.
- **Local Data Server:** Lightweight Express.js server (`server/index.ts`) running alongside Vite via `concurrently` (with Vite proxy `/api` -> Express).
- **Local Storage & Auto-Backup:**
  - Persist all data cleanly to `./data/inventory.json` using atomic file writes (write to temp file, then rename) so data can never corrupt.
  - Automatically create a dated backup snapshot inside `./data/backups/inventory-YYYY-MM-DD.json` once per day whenever changes are saved (keep last 30 backups).
  - Include **Export JSON** and **Import JSON** buttons in a subtle Settings/Backup popover in the sidebar footer so data is 100% portable.
- **Offline Matching Engine (`src/lib/matcher.ts`):**
  - Build a clean, deterministic scoring engine for **Find My Stack** that matches user queries against `name`, `tagline`, `domains`, `bestForIdeas`, `unlockDelta`, and `pairsWith` links—assembling a coherent multi-part stack (`Primary Model` + `Agent/Tool` + `Skill`) and automatically surfacing a `$0 Local` alternative when available.
  - Structure `matcher.ts` behind a clean interface so a local LLM (like Ollama) or API can be plugged in later without changing UI code.

---

## 5. Exact Data Schema (`src/types/inventory.ts`)

```typescript
export type ItemType =
  | 'skill'
  | 'paid_model'
  | 'local_llm'
  | 'agent'
  | 'video_gen'
  | 'world_3d'
  | 'media_gen';

export type DomainTag =
  | '3D & Game Dev'
  | 'Video Generation'
  | 'Coding & Apps'
  | 'Automation & Agents'
  | 'Visuals & Design'
  | 'Audio & Voice'
  | 'Research & Strategy';

export type CostTier = 'free_local' | 'free_cloud' | 'freemium' | 'paid_sub' | 'pay_per_api';

export type UnlockType = 'new_capability' | 'time_compression' | 'quality_jump';

export type ItemStatus = 'adopted' | 'testing' | 'watching' | 'superseded';

export interface InventoryItem {
  id: string;
  name: string;
  tagline: string; // Max ~90 chars, plain English
  type: ItemType;
  domains: DomainTag[];
  costTier: CostTier;
  costLabel: string; // e.g. "$0 Local", "$20/mo", "API", "Free"
  hardwareNote?: string; // e.g. "Needs 16GB RAM / 8GB VRAM" for local LLMs
  unlockDelta: {
    type: UnlockType;
    badgeText: string; // Short glanceable badge, e.g. "3 days → 15 min" or "Impossible Before"
    before: string;
    now: string;
  };
  bestForIdeas: string[];
  pairsWith: string[]; // Array of InventoryItem IDs
  skillContent?: string; // Copyable prompt, workflow steps, or MCP instructions
  sourceUrl?: string;
  status: ItemStatus;
  supersededById?: string;
  dateAdded: string; // ISO date string
  lastVerified: string; // ISO date string
}

export interface ShowcaseRecipe {
  id: string;
  title: string; // The Idea / Creation
  summary: string;
  domain: DomainTag;
  itemIds: string[]; // Linked Model + Agent + Skill IDs
  beforeState: string;
  nowState: string;
  timeSavedBadge: string; // e.g. "2 weeks → 4 hours"
  workflowSteps: string[];
  proofNotes?: string;
  proofUrl?: string;
  createdAt: string;
}

export interface InventoryDatabase {
  version: number;
  updatedAt: string;
  items: InventoryItem[];
  showcases: ShowcaseRecipe[];
}
```

---

## 6. Seed Data (Auto-Generate on First Run)
If `./data/inventory.json` does not exist on startup, automatically seed it with **14 realistic, high-signal entries** and **4 complete Showcase Recipes** spanning all categories so the app looks immediately rich and functional:
- **Paid AI Models (2):** e.g., frontier reasoning/architecture model + fast multimodal coding model.
- **Free Local LLMs (2):** e.g., local coding/reasoning open-weight model (Ollama/LM Studio) + lightweight fast local classifier/summarizer (`$0 Local`).
- **Agents (2):** e.g., terminal coding agent (Claude Code style) + visual workflow/browser automation agent.
- **Video Generation (2):** e.g., cinematic text/image-to-video generator + controllable motion/camera video model.
- **3D World / Spatial (2):** e.g., interactive 3D world/environment generator + image-to-3D game-ready mesh/texture generator.
- **Reusable Skills (4):** Include actual usable, copy-ready structured templates inside `skillContent` (e.g., *Unity URP Mobile Toon & Juice Skill*, *Idea-to-MVP Spec Generator Skill*, *Cinematic Video Shot-List Prompt Skill*, *Zero-Cost Local Research Synthesizer Skill*).
- **Showcase Recipes (4):**
  1. *Playable 3D Cartoon World Prototype in One Weekend*
  2. *30-Second Cinematic Product Launch Video Solo*
  3. *$0/Month Automated Daily Market & Research Radar*
  4. *Idea-to-Working Local Web Tool in 2 Hours*
- Ensure `dateAdded` values span Today, 2 days ago, Last Week, and Earlier so the **Daily Invention Radar** timeline immediately demonstrates chronological grouping, and include 1 example of a `superseded` item linked to its replacement.

---

## 7. Execution Plan for Claude Code
1. Initialize the project cleanly (`package.json`, TypeScript config, Tailwind config, Vite config with `/api` proxy, Express server, and modular `src/` folder).
2. Build the local JSON persistence API (`GET /api/data`, `POST /api/items`, `PUT /api/items/:id`, `DELETE /api/items/:id`, `POST /api/showcases`, `DELETE /api/showcases/:id`, `POST /api/import`, `GET /api/export`) with automatic daily backup creation in `./data/backups/`.
3. Build the core UI components cleanly:
   - `Sidebar` + `CommandPalette` (`Cmd+K`)
   - `ItemCard` (strictly adhering to the 2-second glance density rule)
   - `ItemDrawer` (slide-over inspector with interactive stack breadcrumb navigation & 1-click skill copy)
   - `FindMyStackView` (intent search + 6 quick chips + visual blueprint output + $0 local swap)
   - `InventoryView` (group-by toggle, filters, card/table switch, compare tray & modal)
   - `DailyRadarView` (chronological breakthrough timeline + superseded lineage)
   - `ShowcaseView` (visual Idea → Stack → Output wall)
   - `QuickAddModal` (fast 5-field capture + collapsible deep details)
4. Run TypeScript type-checking (`npx tsc --noEmit`) and production build (`npm run build`) to guarantee zero errors.
5. Start the app locally and verify all API endpoints and views work without console errors.
6. Write a concise `README.md` showing the single command to run the app (`npm run dev`) and where local backups are stored.
