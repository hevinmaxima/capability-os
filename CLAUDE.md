# CapabilityOS — Project Rules for Claude Code

## Core UX Laws (Never Violate)
- **2-Second Glance Rule:** Grid cards show ONLY Type pill, Cost pill, Status dot, Name, 1-line tagline, Unlock pill, and max 2 domain tags. Never put paragraphs or extra clutter on cards.
- **Zero Context Loss:** All deep details, Before/Now comparisons, linked stack breadcrumbs, and copyable skills live inside the right Slide-Over Inspector Drawer.
- **Dark-First Palette:** Keep high-contrast `#09090B` canvas, `#121216` cards, `#1E1E24` elevated panels, `#27272A` borders, `#FAFAFA` primary text, `#A1A1AA` secondary text, and strict type color coding across every view.

## Data & Safety Laws
- Local-first only: zero external databases, zero paid API keys required.
- Always use atomic file writes (write temp file, then rename) for `./data/inventory.json` and `./data/signals.json`.
- Never mix raw fetched radar signals into `./data/inventory.json`.

## Verification Standard
- After every major feature or edit, run `npx tsc --noEmit` and `npm run build` and fix all errors before finishing.
