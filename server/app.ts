import express, { type NextFunction, type Request, type Response } from 'express';
import { addItem, addShowcase, NotFoundError, removeItem, removeShowcase, updateItem } from './operations';
import type { RadarService } from './radarService';
import type { InventoryStore } from './store';
import { ValidationError } from './validate';

/** Every mutation responds with the full database, so the UI never has to reconcile links itself. */
export function createApp(store: InventoryStore, radar: RadarService) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/data', async (_req, res) => {
    res.json(await store.read());
  });

  app.post('/api/items', async (req, res) => {
    // Sent when Quick Add was opened from a radar signal, which is then marked as promoted.
    const { signalId, ...draft } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof signalId === 'string') {
      res.status(201).json(await radar.promote(signalId, draft));
      return;
    }
    const { result, db } = await store.update((data) => addItem(data, req.body));
    res.status(201).json({ item: result, db });
  });

  app.put('/api/items/:id', async (req, res) => {
    const { result, db } = await store.update((data) => updateItem(data, req.params.id, req.body));
    res.json({ item: result, db });
  });

  app.delete('/api/items/:id', async (req, res) => {
    const { db } = await store.update((data) => removeItem(data, req.params.id));
    res.json({ db });
  });

  app.post('/api/showcases', async (req, res) => {
    const { result, db } = await store.update((data) => addShowcase(data, req.body));
    res.status(201).json({ showcase: result, db });
  });

  app.delete('/api/showcases/:id', async (req, res) => {
    const { db } = await store.update((data) => removeShowcase(data, req.params.id));
    res.json({ db });
  });

  app.post('/api/import', async (req, res) => {
    res.json({ db: await store.replace(req.body) });
  });

  app.get('/api/export', async (_req, res) => {
    const db = await store.read();
    res.attachment(`capability-os-${db.updatedAt.slice(0, 10)}.json`);
    res.type('json').send(`${JSON.stringify(db, null, 2)}\n`);
  });

  app.get('/api/signals', async (_req, res) => {
    res.json(await radar.read());
  });

  app.post('/api/signals/sync', async (_req, res) => {
    res.json(await radar.sync());
  });

  app.post('/api/signals/dismiss-all-visible', async (req, res) => {
    res.json(await radar.dismissMany(req.body));
  });

  app.post('/api/signals/restore', async (req, res) => {
    res.json(await radar.restore(req.body));
  });

  app.put('/api/signals/config', async (req, res) => {
    res.json(await radar.configure(req.body));
  });

  app.post('/api/signals/:id/dismiss', async (req, res) => {
    res.json(await radar.dismiss(req.params.id));
  });

  app.post('/api/signals/:id/quick-watch', async (req, res) => {
    res.json(await radar.quickWatch(req.params.id));
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Unknown API endpoint' });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = error instanceof Error ? error.message : 'Unexpected error';
    // body-parser errors (malformed JSON, body too large) carry their own 4xx status.
    const parserStatus = (error as { status?: unknown }).status;
    const status =
      error instanceof ValidationError ? 400
      : error instanceof NotFoundError ? 404
      : typeof parserStatus === 'number' ? parserStatus
      : 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ error: message });
  });

  return app;
}
