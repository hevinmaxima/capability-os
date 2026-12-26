import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { RadarService } from './radarService';
import { SignalsStore } from './signalsStore';
import { InventoryStore } from './store';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.DATA_DIR ?? path.join(root, 'data');
const store = new InventoryStore(dataDir);
const radar = new RadarService(store, new SignalsStore(dataDir), { githubToken: process.env.GITHUB_TOKEN });
const port = Number(process.env.API_PORT ?? 8787);

// Seeds on first run. A damaged file is reported here and again in the UI.
await store.read().catch((error: Error) => console.error(error.message));

// Loopback only: this is personal data and must not be reachable from the network.
const server = createApp(store, radar).listen(port, '127.0.0.1', (error?: Error) => {
  if (error) {
    console.error(`API could not start on port ${port}: ${error.message}. Set API_PORT to use another port.`);
    process.exit(1);
  }
  console.log(`API ready on http://127.0.0.1:${port} - data in ${store.file}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.close(() => process.exit(0)));
