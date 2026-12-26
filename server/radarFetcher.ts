import Parser from 'rss-parser';
import type { ItemType } from '../src/types/inventory';
import type { RadarSignal, SignalSourceConfig, SourceResult } from '../src/types/signals';
import { buildSignal, isAiRelated, isModel3d, isModelVideo, type RawSignal } from './signalClassifier';

const DAY = 86_400_000;
const USER_AGENT = 'CapabilityOS-Local';
// Small caps keep the queue short enough to clear in a minute or two.
const GITHUB_PER_SEARCH = 5;
const GITHUB_ENOUGH = 5;
/** What GitHub allows per minute without a token. */
const GITHUB_FREE_SEARCHES = 10;
const FEED_MAX = 5;
const FEED_MAX_AGE_DAYS = 30;
const RELEASES_MAX = 3;

export interface FetchOptions {
  fetch: typeof fetch;
  now: Date;
  timeoutMs?: number;
  githubToken?: string;
}

interface Context extends FetchOptions {
  signal: AbortSignal;
  /** Follow-up searches this sync may still make. Shared by every GitHub source. */
  spareSearches: { left: number };
}

/** A failure whose message is written for the user. */
class SourceError extends Error {}

type Json = Record<string, unknown>;
const str = (value: unknown) => (typeof value === 'string' ? value : '');
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
const objects = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)) : [];

export function formatCount(count: number): string {
  if (count < 1000) return String(count);
  return `${count < 9950 ? (count / 1000).toFixed(1).replace(/\.0$/, '') : Math.round(count / 1000)}k`;
}

async function get(url: URL, context: Context, headers: Record<string, string> = {}): Promise<Response> {
  const response = await context.fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers }, signal: context.signal });
  if (response.status === 429 || (response.status === 403 && url.host === 'api.github.com')) {
    throw new SourceError('Rate limit reached, try again in a few minutes');
  }
  if (!response.ok) throw new SourceError(`Answered with error ${response.status}`);
  return response;
}

// ---------------------------------------------------------------- Hugging Face

const PIPELINES: Record<string, { label: string; type?: ItemType }> = {
  'text-generation': { label: 'Text model' },
  'image-text-to-text': { label: 'Image and text chat model' },
  'any-to-any': { label: 'Multimodal model' },
  'text-to-image': { label: 'Image generation model', type: 'media_gen' },
  'image-to-image': { label: 'Image editing model', type: 'media_gen' },
  'text-to-video': { label: 'Video generation model', type: 'video_gen' },
  'image-to-video': { label: 'Image-to-video model', type: 'video_gen' },
  'text-to-3d': { label: 'Text-to-3D model', type: 'world_3d' },
  'image-to-3d': { label: 'Image-to-3D model', type: 'world_3d' },
  'text-to-speech': { label: 'Text-to-speech model', type: 'media_gen' },
  'text-to-audio': { label: 'Audio generation model', type: 'media_gen' },
  'audio-to-audio': { label: 'Audio model', type: 'media_gen' },
  'automatic-speech-recognition': { label: 'Speech recognition model', type: 'media_gen' },
};

function readModel(model: Json, sourceName: string): RawSignal {
  const id = str(model.id);
  const [owner = '', name = id] = id.split('/');
  const tags = strings(model.tags);
  const pipelineTag = str(model.pipeline_tag);
  const pipeline = PIPELINES[pipelineTag];
  const type =
    pipeline?.type
    ?? (isModel3d(pipelineTag) || isModel3d(name) ? 'world_3d'
      : isModelVideo(pipelineTag) || isModelVideo(name) ? 'video_gen'
      : tags.includes('diffusers') ? 'media_gen'
      : 'local_llm');
  const label = pipeline?.label ?? (pipelineTag ? `${pipelineTag.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())} model` : 'Open model');
  const size = /(\d+(?:\.\d+)?)B(?![a-z])/.exec(name)?.[1];
  const license = tags.find((tag) => /^license:(?!other|unknown)/.test(tag))?.slice(8);
  return {
    title: name,
    description: [`${label} by ${owner}`, size && `${size}B parameters`, license && `${license} license`].filter(Boolean).join(', '),
    url: `https://huggingface.co/${id}`,
    sourceType: 'huggingface',
    sourceName,
    tags,
    metricBadge: 'Trending',
    publishedAt: str(model.createdAt),
    type,
    costTier: 'free_local',
    unlockHint: /gguf/i.test(name) || tags.includes('gguf') ? 'Runs in Ollama or llama.cpp' : 'New Open-Weight Model',
  };
}

function readSpace(space: Json, sourceName: string): RawSignal {
  const id = str(space.id);
  const [owner = '', name = id] = id.split('/');
  const card = objects([space.cardData])[0] ?? {};
  return {
    title: str(card.title) || name,
    description: str(card.short_description) || `Live demo by ${owner} you can try in the browser`,
    url: `https://huggingface.co/spaces/${id}`,
    sourceType: 'huggingface',
    sourceName,
    // The author's own one-liner is as good as a tag; the raw name often holds the model used.
    tags: [name, str(card.short_description)],
    metricBadge: 'Trending',
    publishedAt: str(space.createdAt),
    fallbackType: 'media_gen',
    costTier: 'free_cloud',
  };
}

async function fetchHuggingFace(source: SignalSourceConfig, context: Context): Promise<RawSignal[]> {
  const url = new URL(source.urlOrQuery);
  const spaces = url.pathname.includes('/spaces');
  // Only the full listing carries each Space's own title and description.
  if (spaces) url.searchParams.set('full', 'true');
  const entries = objects(await (await get(url, context)).json()).filter(
    (entry) => /^[^/]+\/[^/]+$/.test(str(entry.id)) && !strings(entry.tags).includes('not-for-all-audiences'),
  );
  return entries.map((entry) => (spaces ? readSpace(entry, source.name) : readModel(entry, source.name)));
}

// ---------------------------------------------------------------- GitHub

/**
 * GitHub rejects "topic:a OR topic:b" once other filters are present, so each topic becomes its own
 * search. Plain phrases can share one, which keeps the number of searches down.
 */
function splitSearch(query: string): string[] {
  const terms = query.split(/\s+OR\s+/).map((term) => term.trim()).filter(Boolean);
  const qualified = terms.filter((term) => /\b[a-z]+:/i.test(term));
  const phrases = terms.filter((term) => !qualified.includes(term));
  return [...qualified, ...(phrases.length > 0 ? [phrases.join(' OR ')] : [])];
}

async function searchGitHub(search: string, dates: string, context: Context): Promise<Json[]> {
  const url = new URL('https://api.github.com/search/repositories');
  url.searchParams.set('q', `${search} stars:>150 ${dates}`);
  url.searchParams.set('sort', 'stars');
  url.searchParams.set('order', 'desc');
  url.searchParams.set('per_page', String(GITHUB_PER_SEARCH));
  const response = await get(url, context, {
    Accept: 'application/vnd.github+json',
    ...(context.githubToken ? { Authorization: `Bearer ${context.githubToken}` } : {}),
  });
  return objects(((await response.json()) as Json).items);
}

async function fetchGitHub(source: SignalSourceConfig, context: Context): Promise<RawSignal[]> {
  const since = (days: number) => new Date(context.now.getTime() - days * DAY).toISOString().slice(0, 10);
  const searches = splitSearch(source.urlOrQuery);
  // Brand-new repositories first. "Recently pushed" alone would return the same old giants every day.
  const settled = await Promise.allSettled(searches.map((search) => searchGitHub(search, `created:>${since(14)}`, context)));
  const failure = settled.find((result) => result.status === 'rejected');
  if (failure && settled.every((result) => result.status === 'rejected')) throw failure.reason;
  const found = settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));

  if (new Set(found.map((repo) => repo.html_url)).size < GITHUB_ENOUGH) {
    const wider = searches.filter(() => context.spareSearches.left-- > 0);
    const more = await Promise.all(
      wider.map((search) => searchGitHub(search, `created:>${since(90)} pushed:>${since(14)}`, context).catch(() => [])),
    );
    found.push(...more.flat());
  }
  return found.map((repo) => ({
    title: str(repo.name),
    description: str(repo.description),
    url: str(repo.html_url),
    sourceType: 'github',
    sourceName: source.name,
    tags: strings(repo.topics),
    metricBadge: `★ ${formatCount(Number(repo.stargazers_count) || 0)}`,
    publishedAt: str(repo.created_at),
    fallbackType: source.defaultItemType,
    costTier: 'free_local',
  }));
}

// ---------------------------------------------------------------- Hacker News

async function fetchHackerNews(source: SignalSourceConfig, context: Context): Promise<RawSignal[]> {
  const url = new URL(source.urlOrQuery);
  if (!url.searchParams.has('hitsPerPage')) url.searchParams.set('hitsPerPage', '50');
  const hits = objects(((await (await get(url, context)).json()) as Json).hits);
  return hits
    .map((hit) => ({ hit, headline: str(hit.title).replace(/^(show|launch) hn:\s*/i, '') }))
    .filter(({ headline }) => isAiRelated(headline))
    .map(({ hit, headline }) => {
      // "Name – what it does" is the usual Show HN form.
      const [, name, pitch] = /^(.{2,60}?)\s+[–—-]\s+(.+)$/.exec(headline) ?? [];
      return {
        title: name ?? headline,
        description: (pitch ?? '').replace(/^[a-z](?![A-Z])/, (c) => c.toUpperCase()),
        url: str(hit.url) || `https://news.ycombinator.com/item?id=${str(hit.objectID)}`,
        sourceType: 'hackernews',
        sourceName: source.name,
        tags: [],
        metricBadge: `${Number(hit.points) || 0} pts`,
        publishedAt: str(hit.created_at),
        fallbackType: source.defaultItemType,
      };
    });
}

// ---------------------------------------------------------------- RSS and Atom

async function fetchFeed(source: SignalSourceConfig, context: Context): Promise<RawSignal[]> {
  const xml = await (await get(new URL(source.urlOrQuery), context)).text();
  const feed = await new Parser().parseString(xml).catch(() => {
    throw new SourceError('Not a readable feed');
  });
  const project = /github\.com\/[^/]+\/([^/]+)\/releases\.atom/i.exec(source.urlOrQuery)?.[1];
  const oldest = context.now.getTime() - FEED_MAX_AGE_DAYS * DAY;
  return feed.items
    .filter((entry) => !entry.isoDate || new Date(entry.isoDate).getTime() >= oldest)
    .filter((entry) => !project || !/\d-?(rc|alpha|beta|pre|dev|nightly)/i.test(`${entry.title} ${entry.link}`))
    .slice(0, project ? RELEASES_MAX : FEED_MAX)
    .map((entry) => ({
      // A release is titled "v1.2.0", which means nothing without its project.
      title: project ? `${project.replace(/^./, (c) => c.toUpperCase())} ${entry.title ?? ''}` : entry.title ?? '',
      description: entry.content || entry.summary || '',
      url: entry.link ?? '',
      sourceType: 'rss',
      sourceName: source.name,
      tags: [],
      publishedAt: entry.isoDate ?? '',
      ...(project ? { type: source.defaultItemType } : { fallbackType: source.defaultItemType }),
    }));
}

// ---------------------------------------------------------------- all sources

const FETCHERS = { huggingface: fetchHuggingFace, github: fetchGitHub, hackernews: fetchHackerNews, rss: fetchFeed };

function explain(error: unknown): string {
  if (error instanceof SourceError) return error.message;
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return 'Timed out';
  if (error instanceof SyntaxError) return 'Sent an unexpected answer';
  return 'Could not connect';
}

/** Reads every enabled source at once. A failing source is reported in its result and never affects the others. */
export async function fetchSources(
  sources: SignalSourceConfig[],
  options: FetchOptions,
): Promise<{ signals: RadarSignal[]; sourceResults: SourceResult[] }> {
  const enabled = sources.filter((source) => source.enabled);
  const planned = enabled.filter((source) => source.type === 'github').flatMap((source) => splitSearch(source.urlOrQuery)).length;
  const spareSearches = { left: options.githubToken ? Infinity : GITHUB_FREE_SEARCHES - planned };
  const outcomes = await Promise.all(
    enabled.map(async (source) => {
      const report = { sourceId: source.id, name: source.name };
      try {
        const raw = await FETCHERS[source.type](source, {
          ...options, spareSearches, signal: AbortSignal.timeout(options.timeoutMs ?? 8000),
        });
        const byId = new Map<string, RadarSignal>();
        for (const entry of raw) {
          const signal = buildSignal(entry, options.now);
          if (signal && !byId.has(signal.id)) byId.set(signal.id, signal);
        }
        return { signals: [...byId.values()], result: { ...report, ok: true, found: byId.size } };
      } catch (error) {
        return { signals: [], result: { ...report, ok: false, found: 0, error: explain(error) } };
      }
    }),
  );
  return { signals: outcomes.flatMap((o) => o.signals), sourceResults: outcomes.map((o) => o.result) };
}
