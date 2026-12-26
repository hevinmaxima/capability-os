# CapabilityOS

A local-first inventory of AI tools, models and reusable skills. See what each one does, what it costs and what it unlocks at a glance.

## Run it

```bash
npm install   # first time only
npm run dev
```

Open http://127.0.0.1:5173. No accounts, API keys or database are needed.

The first run creates 14 example tools and 4 example showcases. Their time savings are illustrative, so edit or delete them as you add your own.

## Daily Radar

**Incoming Signals** collects new AI models, tools and releases from Hugging Face, GitHub, Hacker News and four RSS feeds. It updates once a day when you open the app, or whenever you press **Sync Now**. For each signal:

- **Promote** opens Quick Add already filled in.
- **Watch** saves it to the inventory as Watching.
- **✕** dismisses it for good.

Signals are found automatically, not vetted. Check a project before you install it.

### Choose your sources

Open **Sources** in Daily Radar to turn sources on or off, or to add your own:

- **RSS feed**: any RSS or Atom link. For a GitHub project's releases, use `https://github.com/OWNER/REPO/releases.atom`.
- **GitHub search**: for example `topic:comfyui OR "motion capture"`. Only recent projects with more than 150 stars are shown.

GitHub allows 10 searches a minute without an account, and one sync with the default sources can use all of them. If you sync twice in a row, GitHub sources may report a rate limit; wait a minute. For a higher limit, set `GITHUB_TOKEN` before `npm run dev`.

### Clearer summaries with Ollama (optional)

1. Install [Ollama](https://ollama.com) and run `ollama pull llama3.2`.
2. In **Sources**, turn on **Clearer summaries with Ollama**. Change the model name if you use a different one.

New signals are then rewritten on your computer. If Ollama is not running, the standard summaries are used.

## Your data

| What | Where |
| --- | --- |
| Live data | `data/inventory.json` |
| Radar signals, dismissals and sources | `data/signals.json` (not part of backups or exports) |
| Daily backups | `data/backups/inventory-YYYY-MM-DD.json` (last 30 kept) |
| Safety copies made before an import | `data/backups/before-import-*.json` (last 5 kept) |

Each daily backup holds your data as it was **before that day's first change**.

To restore one, open **Backup** in the sidebar, choose **Import JSON** and pick the file. **Export JSON** in the same place gives you a portable copy.

## Shortcuts

| Key | Action |
| --- | --- |
| `Ctrl K`, `Cmd K` or `/` | Search everything |
| `N` | Quick Add |
| `Esc` | Close the top panel |

## Development

```bash
npm run typecheck
npm test
npm run build
```

- `server/`: Express API, validation, atomic JSON storage and starter data
- `server/radarFetcher.ts`, `server/signalClassifier.ts`, `server/ollama.ts`: radar sources, tagging and optional local summaries
- `src/lib/matcher.ts`: the Find My Stack engine. Implement `StackMatcher` to plug in Ollama or an API.
- `src/views/` and `src/components/`: the interface

To change the API port or data folder, set `API_PORT` or `DATA_DIR` before `npm run dev`.
