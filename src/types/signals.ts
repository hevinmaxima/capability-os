import type { CostTier, DomainTag, InventoryDatabase, InventoryItem, ItemType } from './inventory';

export type SignalSourceType = 'huggingface' | 'github' | 'hackernews' | 'rss';

export interface RadarSignal {
  id: string; // Deterministic hash of sourceUrl for deduplication
  title: string;
  summary: string; // Cleaned, max 120 chars, plain English
  sourceUrl: string;
  sourceType: SignalSourceType;
  sourceName: string; // e.g. "HF Models", "Show HN", "Ollama Releases"
  metricBadge?: string; // Glanceable proof of traction, e.g. "★ 840", "190 pts", "Trending"
  suggestedType: ItemType;
  suggestedDomains: DomainTag[];
  suggestedCostTier: CostTier;
  suggestedUnlockHint?: string;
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

export interface OllamaConfig {
  enabled: boolean;
  baseUrl: string;
  model: string;
}

export interface SignalsConfig {
  autoSyncDailyOnOpen: boolean;
  ollamaConfig: OllamaConfig;
  sources: SignalSourceConfig[];
}

export interface SignalsDatabase extends SignalsConfig {
  lastSyncedAt: string | null;
  signals: RadarSignal[];
  dismissedIds: string[]; // Persisted permanently so dismissed items never return
}

export interface SourceResult {
  sourceId: string;
  name: string;
  ok: boolean;
  found: number;
  error?: string;
}

export type SignalsResponse = SignalsDatabase & { newCount: number };

export interface SyncResponse {
  addedCount: number;
  sourceResults: SourceResult[];
  signals: RadarSignal[];
  lastSyncedAt: string | null;
}

export interface QuickWatchResponse {
  item: InventoryItem;
  db: InventoryDatabase;
  signal: RadarSignal;
}
