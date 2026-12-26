# CapabilityOS

A local-first inventory of AI tools, models and reusable skills. See what each one does, what it costs and what it unlocks at a glance.

## Run it

```bash
npm install   # first time only
npm run dev
```

Open http://127.0.0.1:5173. No accounts, API keys or database are needed.

The first run creates 14 example tools and 4 example showcases. Their time savings are illustrative, so edit or delete them as you add your own.

## Your data

| What | Where |
| --- | --- |
| Live data | `data/inventory.json` |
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
- `src/lib/matcher.ts`: the Find My Stack engine. Implement `StackMatcher` to plug in Ollama or an API.
- `src/views/` and `src/components/`: the interface

To change the API port or data folder, set `API_PORT` or `DATA_DIR` before `npm run dev`.
