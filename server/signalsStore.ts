import { promises as fs } from 'node:fs';
import path from 'node:path';
import type {
  OllamaConfig,
  RadarSignal,
  SignalsConfig,
  SignalsDatabase,
  SignalSourceConfig,
  SignalSourceType,
} from '../src/types/signals';
import { hasCode, writeFileAtomic } from './store';
import { COSTS, DOMAINS, isoDate, object, oneOf, optionalText, parseList, text, textList, TYPES, url, ValidationError } from './validate';

const HF_API = 'https://huggingface.co/api';

/** Every source is free and needs no key. GitHub entries hold a search; the rest hold a URL. */
export const DEFAULT_SOURCES: readonly SignalSourceConfig[] = [
  { id: 'hf-models', name: 'HF Models', type: 'huggingface', enabled: true, urlOrQuery: `${HF_API}/models?sort=trendingScore&direction=-1&limit=15` },
  { id: 'hf-spaces', name: 'HF Spaces', type: 'huggingface', enabled: true, urlOrQuery: `${HF_API}/spaces?sort=trendingScore&direction=-1&limit=10` },
  { id: 'gh-agents', name: 'GitHub Agents & MCP Skills', type: 'github', enabled: true, urlOrQuery: 'topic:mcp OR topic:ai-agent OR "claude-code"', defaultItemType: 'agent' },
  { id: 'gh-local-llm', name: 'GitHub Local LLMs', type: 'github', enabled: true, urlOrQuery: 'topic:local-llm OR topic:ollama OR topic:gguf', defaultItemType: 'local_llm' },
  { id: 'gh-3d-video', name: 'GitHub 3D & Video', type: 'github', enabled: true, urlOrQuery: '"3d generation" OR "video generation" OR "world model"', defaultItemType: 'world_3d' },
  { id: 'hn-show', name: 'Show HN', type: 'hackernews', enabled: true, urlOrQuery: 'https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&numericFilters=points>35' },
  { id: 'rss-ollama', name: 'Ollama Releases', type: 'rss', enabled: true, urlOrQuery: 'https://github.com/ollama/ollama/releases.atom', defaultItemType: 'local_llm' },
  { id: 'rss-simon-willison', name: 'Simon Willison', type: 'rss', enabled: true, urlOrQuery: 'https://simonwillison.net/atom/everything/' },
  { id: 'rss-hf-blog', name: 'Hugging Face Blog', type: 'rss', enabled: true, urlOrQuery: 'https://huggingface.co/blog/feed.xml', defaultItemType: 'local_llm' },
  { id: 'rss-comfyui', name: 'ComfyUI Releases', type: 'rss', enabled: true, urlOrQuery: 'https://github.com/comfyanonymous/ComfyUI/releases.atom', defaultItemType: 'media_gen' },
];

const emptyDatabase = (): SignalsDatabase => ({
  lastSyncedAt: null,
  autoSyncDailyOnOpen: true,
  ollamaConfig: { enabled: false, baseUrl: 'http://localhost:11434', model: 'llama3.2' },
  sources: structuredClone([...DEFAULT_SOURCES]),
  signals: [],
  dismissedIds: [],
});

const SOURCE_TYPES: Record<SignalSourceType, true> = { huggingface: true, github: true, hackernews: true, rss: true };
const SIGNAL_STATUSES: Record<RadarSignal['status'], true> = { new: true, promoted: true, dismissed: true };

function bool(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new ValidationError(`${field} must be true or false`);
  return value;
}

function requiredUrl(value: unknown, field: string): string {
  return url(text(value, field), field)!;
}

function parseSource(value: unknown): SignalSourceConfig {
  const raw = object(value, 'source');
  const type = oneOf(raw.type, SOURCE_TYPES, 'type');
  return {
    id: text(raw.id, 'id'),
    name: text(raw.name, 'name'),
    type,
    enabled: bool(raw.enabled, 'enabled'),
    urlOrQuery: type === 'github' ? text(raw.urlOrQuery, 'Search') : requiredUrl(raw.urlOrQuery, 'Feed link'),
    ...(raw.defaultItemType === undefined ? {} : { defaultItemType: oneOf(raw.defaultItemType, TYPES, 'defaultItemType') }),
  };
}

function parseOllama(value: unknown): OllamaConfig {
  const raw = object(value, 'ollamaConfig');
  return {
    enabled: bool(raw.enabled, 'enabled'),
    baseUrl: requiredUrl(raw.baseUrl, 'Ollama address'),
    model: text(raw.model, 'Ollama model'),
  };
}

function parseSignal(value: unknown): RadarSignal {
  const raw = object(value, 'signal');
  const metricBadge = optionalText(raw.metricBadge, 'metricBadge');
  const hint = optionalText(raw.suggestedUnlockHint, 'suggestedUnlockHint');
  return {
    id: text(raw.id, 'id'),
    title: text(raw.title, 'title'),
    summary: text(raw.summary, 'summary'),
    sourceUrl: requiredUrl(raw.sourceUrl, 'sourceUrl'),
    sourceType: oneOf(raw.sourceType, SOURCE_TYPES, 'sourceType'),
    sourceName: text(raw.sourceName, 'sourceName'),
    ...(metricBadge ? { metricBadge } : {}),
    suggestedType: oneOf(raw.suggestedType, TYPES, 'suggestedType'),
    suggestedDomains: textList(raw.suggestedDomains, 'suggestedDomains').map((d) => oneOf(d, DOMAINS, 'suggestedDomains')),
    suggestedCostTier: oneOf(raw.suggestedCostTier, COSTS, 'suggestedCostTier'),
    ...(hint ? { suggestedUnlockHint: hint } : {}),
    publishedAt: isoDate(raw.publishedAt, 'publishedAt'),
    fetchedAt: isoDate(raw.fetchedAt, 'fetchedAt'),
    status: oneOf(raw.status, SIGNAL_STATUSES, 'status'),
  };
}

function parseSignalsDatabase(value: unknown): SignalsDatabase {
  const raw = object(value, 'signals file');
  return {
    lastSyncedAt: raw.lastSyncedAt === null ? null : isoDate(raw.lastSyncedAt, 'lastSyncedAt'),
    autoSyncDailyOnOpen: bool(raw.autoSyncDailyOnOpen, 'autoSyncDailyOnOpen'),
    ollamaConfig: parseOllama(raw.ollamaConfig),
    sources: parseList(raw.sources, 'sources', parseSource),
    signals: parseList(raw.signals, 'signals', parseSignal),
    dismissedIds: textList(raw.dismissedIds, 'dismissedIds'),
  };
}

/** Validates a settings change. Anything left out keeps its current value. */
export function parseConfigPatch(value: unknown): Partial<SignalsConfig> {
  const raw = object(value, 'Settings');
  return {
    ...(raw.autoSyncDailyOnOpen === undefined ? {} : { autoSyncDailyOnOpen: bool(raw.autoSyncDailyOnOpen, 'autoSyncDailyOnOpen') }),
    ...(raw.ollamaConfig === undefined ? {} : { ollamaConfig: parseOllama(raw.ollamaConfig) }),
    ...(raw.sources === undefined ? {} : { sources: parseList(raw.sources, 'sources', parseSource) }),
  };
}

/** Radar data lives apart from inventory.json, so raw feeds never reach the inventory or its backups. */
export class SignalsStore {
  readonly file: string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly dataDir: string) {
    this.file = path.join(dataDir, 'signals.json');
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const result = this.queue.then(job);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async load(): Promise<SignalsDatabase> {
    let raw: string;
    try {
      raw = await fs.readFile(this.file, 'utf8');
    } catch (error) {
      if (hasCode(error, 'ENOENT')) return emptyDatabase();
      throw error;
    }
    // Reported, never replaced: the file holds every dismissal the user has made.
    try {
      return parseSignalsDatabase(JSON.parse(raw.replace(/^\uFEFF/, '')));
    } catch (error) {
      if (!(error instanceof SyntaxError) && !(error instanceof ValidationError)) throw error;
      throw new Error(`Cannot read ${this.file}: ${error.message}. Fix the file, or delete it to start the radar fresh.`);
    }
  }

  read(): Promise<SignalsDatabase> {
    return this.enqueue(() => this.load());
  }

  /** Runs one change at a time. Nothing is saved if the change throws. */
  update<T>(change: (db: SignalsDatabase) => T | Promise<T>): Promise<{ result: T; db: SignalsDatabase }> {
    return this.enqueue(async () => {
      const db = await this.load();
      const result = await change(db);
      await fs.mkdir(this.dataDir, { recursive: true });
      await writeFileAtomic(this.file, `${JSON.stringify(db, null, 2)}\n`);
      return { result, db };
    });
  }
}
