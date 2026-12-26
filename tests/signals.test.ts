import { promises as fs } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import { RadarService } from '../server/radarService';
import { SignalsStore } from '../server/signalsStore';
import { InventoryStore } from '../server/store';
import type { InventoryDatabase } from '../src/types/inventory';
import type { QuickWatchResponse, RadarSignal, SignalsResponse, SyncResponse } from '../src/types/signals';

const NOW = new Date('2026-06-15T12:00:00.000Z');
const HF = [
  { id: 'a/One-7B', pipeline_tag: 'text-generation', tags: [], createdAt: '2026-06-14T00:00:00Z' },
  { id: 'b/Two', pipeline_tag: 'text-to-video', tags: [], createdAt: '2026-06-13T00:00:00Z' },
  { id: 'c/Three', pipeline_tag: 'image-to-3d', tags: [], createdAt: '2026-06-12T00:00:00Z' },
];

let dir: string;
let now: Date;
let server: Server;
let inventory: InventoryStore;
let models: unknown[];
let online: boolean;
let requests: number;
const signalsFile = () => path.join(dir, 'signals.json');

async function call<T>(method: string, url: string, body?: unknown): Promise<{ status: number; body: T }> {
  const { port } = server.address() as AddressInfo;
  const response = await fetch(`http://127.0.0.1:${port}${url}`, {
    method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  return { status: response.status, body: (await response.json()) as T };
}
const sync = async () => (await call<SyncResponse>('POST', '/api/signals/sync')).body;
const signals = async () => (await call<SignalsResponse>('GET', '/api/signals')).body;
const items = async () => (await call<InventoryDatabase>('GET', '/api/data')).body.items;
const draft = (signal: RadarSignal) => ({
  name: signal.title, tagline: signal.summary, type: signal.suggestedType, domains: signal.suggestedDomains,
  costTier: signal.suggestedCostTier, costLabel: 'Free', sourceUrl: signal.sourceUrl, status: 'watching', bestForIdeas: [], pairsWith: [],
  unlockDelta: { type: 'new_capability', badgeText: 'Impossible Before', before: '', now: '' },
});

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'capability-os-'));
  now = NOW; models = HF; online = true; requests = 0;
  inventory = new InventoryStore(dir, () => now);
  const fakeFetch = (async (input: string | URL) => {
    requests++;
    if (!online) throw new TypeError('fetch failed');
    const url = new URL(input);
    return new Response(JSON.stringify(url.pathname === '/api/models' ? models : url.pathname === '/api/spaces' ? [] : url.host === 'hn.algolia.com' ? { hits: [] } : { items: [] }));
  }) as typeof globalThis.fetch;
  const radar = new RadarService(inventory, new SignalsStore(dir), { fetch: fakeFetch, now: () => now });
  server = createApp(inventory, radar).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
});
afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(dir, { recursive: true, force: true });
});

describe('sync', () => {
  it('stores new signals in their own file and reports each source', async () => {
    const before = await items();
    const result = await sync();
    expect(result.addedCount).toBe(3);
    expect(result.lastSyncedAt).toBe(NOW.toISOString());
    expect(result.sourceResults.find((r) => r.sourceId === 'hf-models')).toMatchObject({ ok: true, found: 3 });
    expect(result.sourceResults.find((r) => r.sourceId === 'rss-ollama')).toMatchObject({ ok: false });
    expect(await signals()).toMatchObject({ newCount: 3 });
    expect(await items()).toEqual(before);
    expect((await fs.readdir(dir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    expect((JSON.parse(await fs.readFile(signalsFile(), 'utf8')) as SignalsResponse).signals).toHaveLength(3);
  });
  it('adds nothing twice, even when two syncs overlap', async () => {
    const [a, b] = await Promise.all([sync(), sync()]);
    expect(a).toEqual(b);
    const perSync = requests;
    expect((await sync()).addedCount).toBe(0);
    expect(requests).toBe(perSync * 2);
    expect((await signals()).signals).toHaveLength(3);
  });
  it('never suggests something already in the inventory', async () => {
    const [first] = (await sync()).signals;
    await call('POST', '/api/items', draft(first!));
    // Added by hand rather than promoted, so the next sync retires the leftover signal.
    expect((await sync()).signals.find((s) => s.id === first!.id)!.status).toBe('promoted');
    await fs.rm(signalsFile());
    expect((await sync()).addedCount).toBe(2);
  });
  it('does not count as synced when every source is unreachable', async () => {
    online = false;
    expect(await sync()).toMatchObject({ addedCount: 0, lastSyncedAt: null });
  });
});

describe('triage', () => {
  it('keeps a dismissed signal away for good, unless undone', async () => {
    const { signals: [first] } = await sync();
    expect((await call<{ signal: RadarSignal }>('POST', `/api/signals/${first!.id}/dismiss`)).body.signal.status).toBe('dismissed');
    expect(await sync()).toMatchObject({ addedCount: 0 });
    expect(await signals()).toMatchObject({ newCount: 2, dismissedIds: [first!.id] });
    await call('POST', '/api/signals/restore', { ids: [first!.id] });
    expect(await signals()).toMatchObject({ newCount: 3, dismissedIds: [] });
  });
  it('remembers a dismissal after the record itself is cleaned up', async () => {
    const { signals: [first] } = await sync();
    await call('POST', `/api/signals/${first!.id}/dismiss`);
    now = new Date('2026-08-01T12:00:00.000Z');
    expect(await sync()).toMatchObject({ addedCount: 0 });
    const db = await signals();
    expect(db.signals.some((s) => s.id === first!.id)).toBe(false);
    expect(db.dismissedIds).toEqual([first!.id]);
  });
  it('bulk dismisses exactly the listed signals', async () => {
    const { signals: [a, b] } = await sync();
    const { body } = await call<{ signals: RadarSignal[] }>('POST', '/api/signals/dismiss-all-visible', { ids: [a!.id, b!.id, 'unknown'] });
    expect(body.signals.map((s) => s.id)).toEqual([a!.id, b!.id]);
    expect((await signals()).newCount).toBe(1);
    expect((await call('POST', '/api/signals/dismiss-all-visible')).status).toBe(400);
    expect((await signals()).newCount).toBe(1);
  });
  it('answers 404 for a signal that does not exist', async () => {
    expect((await call('POST', '/api/signals/nope/dismiss')).status).toBe(404);
    expect((await call('POST', '/api/signals/nope/quick-watch')).status).toBe(404);
  });
});

describe('adding to the inventory', () => {
  it('quick-watch saves one valid item however often it is clicked', async () => {
    const { signals: [first] } = await sync();
    const count = (await items()).length;
    const results = await Promise.all([1, 2, 3].map(() => call<QuickWatchResponse>('POST', `/api/signals/${first!.id}/quick-watch`)));
    expect(new Set(results.map((r) => r.body.item.id)).size).toBe(1);
    expect(results[0]!.body.signal.status).toBe('promoted');
    expect(results[0]!.body.item).toMatchObject({ name: 'One-7B', status: 'watching', type: 'local_llm', costLabel: '$0 Local', sourceUrl: first!.sourceUrl });
    // An untested tool must not claim a breakthrough or show up under "Impossible Before".
    expect(results[0]!.body.item.unlockDelta).toMatchObject({ type: 'quality_jump', badgeText: 'Not tried yet' });
    expect(results[0]!.body.item.tagline.length).toBeLessThanOrEqual(90);
    expect(await items()).toHaveLength(count + 1);
    expect(await inventory.read()).toBeDefined();
  });
  it('saving a promoted item marks its signal, and a rejected one does not', async () => {
    const { signals: [first] } = await sync();
    expect((await call('POST', '/api/items', { ...draft(first!), name: '', signalId: first!.id })).status).toBe(400);
    expect((await signals()).newCount).toBe(3);
    const { body } = await call<{ item: Record<string, unknown>; signal: RadarSignal }>('POST', '/api/items', { ...draft(first!), signalId: first!.id });
    expect(body.signal.status).toBe('promoted');
    expect(body.item).not.toHaveProperty('signalId');
    expect((await signals()).newCount).toBe(2);
    expect((await call('POST', `/api/signals/${first!.id}/dismiss`)).status).toBe(400);
  });
});

describe('settings and storage', () => {
  it('saves part of the settings without touching the rest', async () => {
    const { sources } = await signals();
    const custom = { id: 'custom-1', name: 'My Feed', type: 'rss', enabled: true, urlOrQuery: 'https://a.dev/feed' };
    await call('PUT', '/api/signals/config', { sources: [...sources.map((s) => ({ ...s, enabled: false })), custom] });
    await call('PUT', '/api/signals/config', { autoSyncDailyOnOpen: false });
    const saved = await signals();
    expect(saved.autoSyncDailyOnOpen).toBe(false);
    expect(saved.sources.filter((s) => s.enabled)).toEqual([custom]);
    expect(saved.ollamaConfig).toEqual({ enabled: false, baseUrl: 'http://localhost:11434', model: 'llama3.2' });
  });
  it.each([
    [{ sources: [{ id: 'x', name: 'X', type: 'rss', enabled: true, urlOrQuery: 'file:///etc/passwd' }] }, 'http'],
    [{ sources: [{ id: 'x', name: '', type: 'rss', enabled: true, urlOrQuery: 'https://a.dev' }] }, 'name'],
    [{ sources: 'all' }, 'sources'],
    [{ ollamaConfig: { enabled: true, baseUrl: 'localhost', model: 'm' } }, 'http'],
  ])('rejects bad settings %#', async (patch, message) => {
    const before = await signals();
    const response = await call<{ error: string }>('PUT', '/api/signals/config', patch);
    expect(response.status).toBe(400);
    expect(response.body.error).toContain(message);
    expect(await signals()).toEqual(before);
  });
  it('reports a damaged signals file, leaves it alone and keeps the inventory working', async () => {
    await fs.writeFile(signalsFile(), '{"signals": [');
    expect((await call<{ error: string }>('GET', '/api/signals')).body.error).toContain('signals.json');
    expect((await call('POST', '/api/signals/sync')).status).toBe(500);
    expect(await fs.readFile(signalsFile(), 'utf8')).toBe('{"signals": [');
    expect((await items()).length).toBeGreaterThan(0);
  });
});
