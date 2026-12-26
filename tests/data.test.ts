import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addItem, removeItem, updateItem } from '../server/operations';
import { createSeed } from '../server/seed';
import { InventoryStore } from '../server/store';
import { parseDatabase } from '../server/validate';
import { radarGroup, RADAR_GROUPS } from '../src/lib/dates';
import type { InventoryDatabase } from '../src/types/inventory';

const NOW = new Date(2026, 5, 15, 12);
const find = (db: InventoryDatabase, id: string) => db.items.find((item) => item.id === id)!;
const draft = {
  name: 'Test Tool', tagline: 'Does a thing', type: 'agent', domains: ['Coding & Apps'], costTier: 'free_cloud',
  costLabel: 'Free', unlockDelta: { type: 'new_capability', badgeText: 'Impossible Before', before: '', now: '' },
  bestForIdeas: [], pairsWith: [], status: 'watching',
};

describe('starter data', () => {
  const db = createSeed(NOW);
  it('has the specified mix', () => {
    const counts: Record<string, number> = {};
    for (const item of db.items) counts[item.type] = (counts[item.type] ?? 0) + 1;
    expect(db.items).toHaveLength(14);
    expect(counts).toEqual({
      paid_model: 2, local_llm: 2, agent: 2, video_gen: 2, world_3d: 2, skill: 4,
    });
    expect(db.showcases).toHaveLength(4);
    expect(db.items.filter((i) => i.type === 'skill').every((i) => (i.skillContent?.length ?? 0) > 500)).toBe(true);
    expect(db.items.every((i) => i.tagline.length <= 90)).toBe(true);
  });
  it('fills every radar group and links one superseded item', () => {
    expect(new Set(db.items.map((i) => radarGroup(i.dateAdded, NOW)))).toEqual(new Set(RADAR_GROUPS));
    const old = db.items.filter((i) => i.status === 'superseded');
    expect(old).toHaveLength(1);
    expect(find(db, old[0]!.supersededById!)).toBeDefined();
  });
  it('passes its own validation', () => {
    expect(parseDatabase(JSON.parse(JSON.stringify(db)))).toEqual(JSON.parse(JSON.stringify(db)));
  });
});

describe('radar groups', () => {
  it('uses calendar days with rolling windows', () => {
    const at = (day: number, hour = 12) => new Date(2026, 5, day, hour).toISOString();
    expect(radarGroup(at(15, 0), NOW)).toBe('Today');
    expect(radarGroup(at(14, 23), NOW)).toBe('This Week');
    expect(radarGroup(at(9), NOW)).toBe('This Week');
    expect(radarGroup(at(8), NOW)).toBe('This Month');
    expect(radarGroup(at(-15), NOW)).toBe('Earlier');
    expect(radarGroup(at(16), NOW)).toBe('Today');
  });
});

describe('item operations', () => {
  let db: InventoryDatabase;
  beforeEach(() => { db = createSeed(NOW); });

  it('keeps pairings mutual when adding and removing links', () => {
    const item = addItem(db, { ...draft, pairsWith: ['n8n', 'missing'] });
    expect(item.pairsWith).toEqual(['n8n']);
    expect(find(db, 'n8n').pairsWith).toContain(item.id);
    updateItem(db, item.id, { pairsWith: [] });
    expect(find(db, 'n8n').pairsWith).not.toContain(item.id);
  });
  it('marks the replaced item superseded, and clears the link when it is reactivated', () => {
    const item = addItem(db, { ...draft, supersedesId: 'claude-code' });
    expect(find(db, 'claude-code')).toMatchObject({ status: 'superseded', supersededById: item.id });
    expect(item).not.toHaveProperty('supersedesId');
    updateItem(db, 'claude-code', { status: 'adopted' });
    expect(find(db, 'claude-code').supersededById).toBeUndefined();
  });
  it('clears lineage only when asked to', () => {
    updateItem(db, 'wan-2-2', { tagline: 'Edited' });
    expect(find(db, 'runway-gen-3').supersededById).toBe('wan-2-2');
    updateItem(db, 'wan-2-2', { supersedesId: '' });
    expect(find(db, 'runway-gen-3')).toMatchObject({ status: 'superseded' });
    expect(find(db, 'runway-gen-3').supersededById).toBeUndefined();
  });
  it('removes every reference to a deleted item', () => {
    removeItem(db, 'wan-2-2');
    expect(JSON.stringify(db)).not.toContain('"wan-2-2"');
  });
  it('rejects bad input without half-applying it', () => {
    const before = JSON.stringify(db);
    expect(() => addItem(db, { ...draft, name: ' ' })).toThrow('name is required');
    expect(() => addItem(db, { ...draft, domains: [] })).toThrow('at least one domain');
    expect(() => addItem(db, { ...draft, type: 'toString' })).toThrow('type must be one of');
    expect(() => addItem(db, { ...draft, sourceUrl: 'javascript:alert(1)' })).toThrow('http');
    expect(() => updateItem(db, 'nope', {})).toThrow('no longer exists');
    expect(JSON.stringify(db)).toBe(before);
  });
  it('does not let a client rewrite ids or creation dates', () => {
    const created = find(db, 'n8n').dateAdded;
    updateItem(db, 'n8n', { id: 'hacked', dateAdded: '2000-01-01' });
    expect(find(db, 'n8n').dateAdded).toBe(created);
  });
});

describe('store', () => {
  let dir: string;
  let now: Date;
  let store: InventoryStore;
  const backups = () => fs.readdir(path.join(dir, 'backups')).then((files) => files.sort());
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'capability-os-'));
    now = NOW;
    store = new InventoryStore(dir, () => now);
  });
  afterEach(() => fs.rm(dir, { recursive: true, force: true }));

  it('seeds once, then persists every one of many simultaneous saves', async () => {
    await Promise.all([store.read(), store.read()]);
    await Promise.all(Array.from({ length: 20 }, (_, i) => store.update((db) => addItem(db, { ...draft, name: `T${i}` }))));
    expect((await new InventoryStore(dir).read()).items).toHaveLength(34);
    expect((await fs.readdir(dir)).sort()).toEqual(['backups', 'inventory.json']);
  });
  it('makes one backup a day, holding the state before that day\'s first change', async () => {
    await store.read();
    await store.update((db) => removeItem(db, 'n8n'));
    await store.update((db) => removeItem(db, 'marble'));
    expect(await backups()).toEqual(['inventory-2026-06-15.json']);
    const saved = JSON.parse(await fs.readFile(path.join(dir, 'backups', 'inventory-2026-06-15.json'), 'utf8'));
    expect(saved.items).toHaveLength(14);
  });
  it('keeps only the newest 30 daily backups', async () => {
    await store.read();
    for (let day = 0; day < 33; day++) {
      now = new Date(2026, 5, 15 + day, 12);
      await store.update(() => undefined);
    }
    const files = await backups();
    expect(files).toHaveLength(30);
    expect(files[0]).toBe('inventory-2026-06-18.json');
  });
  it('reports a damaged file and leaves it untouched', async () => {
    await fs.writeFile(store.file, '{"items": [');
    await expect(store.read()).rejects.toThrow('Cannot read');
    await expect(store.update(() => undefined)).rejects.toThrow('Cannot read');
    expect(await fs.readFile(store.file, 'utf8')).toBe('{"items": [');
  });
  it.each([['broken JSON', '{"items": ['], ['the wrong shape', '{"items": 5}']])(
    'recovers from %s by import, without making it the daily backup',
    async (_label, damaged) => {
      const good = createSeed(NOW);
      await fs.writeFile(store.file, damaged);
      await store.replace(good);
      expect((await store.read()).items).toHaveLength(14);
      const files = await backups();
      expect(files).toEqual([expect.stringMatching(/^before-import-/)]);
      expect(await fs.readFile(path.join(dir, 'backups', files[0]!), 'utf8')).toBe(damaged);
      // The day's slot is still free, so the next save fills it with good data.
      await store.update((db) => removeItem(db, 'n8n'));
      const daily = await fs.readFile(path.join(dir, 'backups', 'inventory-2026-06-15.json'), 'utf8');
      expect(JSON.parse(daily).items).toHaveLength(14);
    },
  );
  it('rejects an invalid import and snapshots before a valid one', async () => {
    const seeded = await store.read();
    await expect(store.replace({ hello: 1 })).rejects.toThrow('Not a CapabilityOS backup');
    expect((await store.read()).items).toHaveLength(14);
    await store.replace({ ...seeded, items: seeded.items.slice(0, 2) });
    expect((await store.read()).items).toHaveLength(2);
    expect(await backups()).toEqual([expect.stringMatching(/^before-import-/), 'inventory-2026-06-15.json']);
  });
});
