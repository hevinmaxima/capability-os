import { DEFAULT_COST_LABEL } from '../src/lib/cost';
import { NOT_TRIED_BADGE } from '../src/lib/unlock';
import type { InventoryDatabase, InventoryItem } from '../src/types/inventory';
import type { QuickWatchResponse, RadarSignal, SignalsDatabase, SignalsResponse, SyncResponse } from '../src/types/signals';
import { polishSignals } from './ollama';
import { addItem, NotFoundError } from './operations';
import { fetchSources } from './radarFetcher';
import { selectFresh, trackedIds, truncate } from './signalClassifier';
import { parseConfigPatch, type SignalsStore } from './signalsStore';
import type { InventoryStore } from './store';
import { object, textList, ValidationError } from './validate';

/** Dismissed records are kept this long, then dropped; their ids stay in dismissedIds for good. */
const KEEP_DISMISSED_MS = 30 * 86_400_000;
const TAGLINE_MAX = 90;

interface Options {
  fetch?: typeof fetch;
  now?: () => Date;
  githubToken?: string;
}

function findSignal(db: SignalsDatabase, id: string): RadarSignal {
  const signal = db.signals.find((entry) => entry.id === id);
  if (!signal) throw new NotFoundError('That signal no longer exists');
  return signal;
}

function dismiss(db: SignalsDatabase, signals: RadarSignal[]): RadarSignal[] {
  for (const signal of signals) signal.status = 'dismissed';
  db.dismissedIds = [...new Set([...db.dismissedIds, ...signals.map((signal) => signal.id)])];
  return signals;
}

function readIds(body: unknown): Set<string> {
  const { ids } = object(body, 'Request body');
  if (!Array.isArray(ids)) throw new ValidationError('ids must be a list');
  return new Set(textList(ids, 'ids'));
}

/**
 * Everything the radar does. Locks are always taken signals first, inventory second, so a change that
 * touches both files cannot deadlock or interleave with another.
 */
export class RadarService {
  private syncing: Promise<SyncResponse> | null = null;
  private readonly fetch: typeof fetch;
  private readonly now: () => Date;

  constructor(
    private readonly inventory: InventoryStore,
    private readonly signals: SignalsStore,
    private readonly options: Options = {},
  ) {
    this.fetch = options.fetch ?? globalThis.fetch;
    this.now = options.now ?? (() => new Date());
  }

  async read(): Promise<SignalsResponse> {
    const db = await this.signals.read();
    return { ...db, newCount: db.signals.filter((signal) => signal.status === 'new').length };
  }

  /** Overlapping requests (a second tab, a click during the daily sync) share one run. */
  sync(): Promise<SyncResponse> {
    this.syncing ??= this.runSync().finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }

  private async runSync(): Promise<SyncResponse> {
    const before = await this.signals.read();
    const { signals: found, sourceResults } = await fetchSources(before.sources, {
      fetch: this.fetch,
      now: this.now(),
      githubToken: this.options.githubToken,
    });
    const trackedUrls = async () => (await this.inventory.read()).items.map((item) => item.sourceUrl);
    const fresh = selectFresh(found, { ...before, trackedUrls: await trackedUrls() });
    const polished = await polishSignals(fresh, before.ollamaConfig, { fetch: this.fetch });

    const { result: addedCount, db } = await this.signals.update(async (current) => {
      // Fetching takes seconds, so check again against whatever was triaged in the meantime.
      const urls = await trackedUrls();
      const added = selectFresh(polished, { ...current, trackedUrls: urls });
      const tracked = trackedIds(urls);
      const expiry = this.now().getTime() - KEEP_DISMISSED_MS;
      for (const signal of current.signals) if (signal.status === 'new' && tracked.has(signal.id)) signal.status = 'promoted';
      current.signals = [...current.signals, ...added].filter(
        (signal) => signal.status !== 'dismissed' || new Date(signal.fetchedAt).getTime() > expiry,
      );
      // Being offline is not a sync: the next time the app opens it should try again.
      if (sourceResults.some((source) => source.ok)) current.lastSyncedAt = this.now().toISOString();
      return added.length;
    });
    return { addedCount, sourceResults, signals: db.signals, lastSyncedAt: db.lastSyncedAt };
  }

  async dismiss(id: string): Promise<{ signal: RadarSignal }> {
    const { result } = await this.signals.update((db) => {
      const signal = findSignal(db, id);
      if (signal.status === 'promoted') throw new ValidationError('That signal is already in your inventory');
      dismiss(db, [signal]);
      return signal;
    });
    return { signal: result };
  }

  async dismissMany(body: unknown): Promise<{ signals: RadarSignal[] }> {
    const ids = readIds(body);
    const { result } = await this.signals.update((db) =>
      dismiss(db, db.signals.filter((signal) => signal.status === 'new' && ids.has(signal.id))),
    );
    return { signals: result };
  }

  /** Undo for either kind of dismissal. */
  async restore(body: unknown): Promise<{ signals: RadarSignal[] }> {
    const ids = readIds(body);
    const { result } = await this.signals.update((db) => {
      const restored = db.signals.filter((signal) => signal.status === 'dismissed' && ids.has(signal.id));
      for (const signal of restored) signal.status = 'new';
      const back = new Set(restored.map((signal) => signal.id));
      db.dismissedIds = db.dismissedIds.filter((id) => !back.has(id));
      return restored;
    });
    return { signals: result };
  }

  async quickWatch(id: string): Promise<QuickWatchResponse> {
    const { result } = await this.signals.update(async (db) => {
      const signal = findSignal(db, id);
      const saved = await this.inventory.update((inventory) => {
        // A double click, or a link already added by hand, must not create a second copy.
        const existing = inventory.items.find((item) => trackedIds([item.sourceUrl]).has(signal.id));
        return existing ?? addItem(inventory, this.toWatchedItem(signal), this.now());
      });
      signal.status = 'promoted';
      db.dismissedIds = db.dismissedIds.filter((dismissed) => dismissed !== id);
      return { item: saved.result, db: saved.db, signal };
    });
    return result;
  }

  private toWatchedItem(signal: RadarSignal) {
    return {
      name: signal.title,
      tagline: truncate(signal.summary, TAGLINE_MAX),
      type: signal.suggestedType,
      domains: signal.suggestedDomains,
      costTier: signal.suggestedCostTier,
      costLabel: DEFAULT_COST_LABEL[signal.suggestedCostTier],
      // Nobody has tried it yet, so it must not claim to be a breakthrough.
      unlockDelta: { type: 'quality_jump', badgeText: NOT_TRIED_BADGE, before: '', now: signal.suggestedUnlockHint ?? '' },
      sourceUrl: signal.sourceUrl,
      status: 'watching',
    };
  }

  /** Adds an item written in Quick Add and marks the signal it came from. */
  async promote(signalId: string, draft: unknown): Promise<{ item: InventoryItem; db: InventoryDatabase; signal: RadarSignal }> {
    const { result } = await this.signals.update(async (db) => {
      const signal = findSignal(db, signalId);
      const saved = await this.inventory.update((inventory) => addItem(inventory, draft, this.now()));
      signal.status = 'promoted';
      return { item: saved.result, db: saved.db, signal };
    });
    return result;
  }

  async configure(body: unknown): Promise<SignalsDatabase> {
    const patch = parseConfigPatch(body);
    return (await this.signals.update((db) => void Object.assign(db, patch))).db;
  }
}
