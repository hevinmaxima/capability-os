import { createHash } from 'node:crypto';
import type { CostTier, DomainTag, ItemType } from '../src/types/inventory';
import type { RadarSignal, SignalSourceType } from '../src/types/signals';

export const SUMMARY_MAX = 120;

/** One entry as a source reported it, before cleaning and tagging. */
export interface RawSignal {
  title: string;
  description: string;
  url: string;
  sourceType: SignalSourceType;
  sourceName: string;
  tags: string[];
  metricBadge?: string;
  publishedAt: string;
  /** Known for certain from the source itself, so the text is not consulted. */
  type?: ItemType;
  /** Used only when the text gives no strong evidence. */
  fallbackType?: ItemType;
  costTier?: CostTier;
  unlockHint?: string;
}

// ---------------------------------------------------------------- identity

const CASE_INSENSITIVE_HOSTS = new Set(['github.com', 'huggingface.co']);

/** One spelling per page, so the same link found by two sources counts once. Throws if not a URL. */
export function canonicalUrl(raw: string): string {
  const url = new URL(raw);
  const host = url.host.replace(/^www\./, '');
  for (const key of [...url.searchParams.keys()]) {
    if (/^utm_|^(ref|source|fbclid|gclid)$/.test(key)) url.searchParams.delete(key);
  }
  let pathname = url.pathname.replace(/\/+$/, '');
  if (CASE_INSENSITIVE_HOSTS.has(host)) pathname = pathname.toLowerCase().replace(/\.git$/, '');
  return `${host}${pathname}${url.search}`;
}

export function signalId(sourceUrl: string): string {
  return createHash('sha256').update(canonicalUrl(sourceUrl)).digest('hex').slice(0, 16);
}

// ---------------------------------------------------------------- text cleaning

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', middot: '·', bull: '•',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? match;
    const point = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
  });
}

const EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200D\uFE0F\u20E3]/gu;
const BOILERPLATE = /^(what'?s changed|what'?s new|new contributors|full changelog|changelog|highlights|release notes)\b/i;

/** HTML or markdown to plain lines, without headings, images, badges or link targets. */
function plainLines(raw: string): string[] {
  return decodeEntities(
    raw
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style|h[1-6])\b[\s\S]*?<\/\1>/gi, '\n')
      .replace(/<\/?(p|br|div|li|ul|ol|blockquote|tr|section)\b[^>]*>/gi, '\n')
      .replace(/<\/?[a-z][^>]*>/gi, ''),
  )
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*#{1,6}\s.*$/gm, '')
    .replace(/\s+by @[\w-]+ in (https?:\/\/\S+|#\d+)/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\(\s*#\d+(\s*,\s*#\d+)*\s*\)/g, '')
    .replace(/[*`]|__|~~/g, '')
    .replace(EMOJI, '')
    .split(/\n+/)
    .map((line) => line.replace(/^\s*(>|[-+•]\s)\s*/, '').replace(/\s+/g, ' ').replace(/\s+([.,;])/g, '$1').trim())
    .filter((line) => /[\p{L}\p{N}]/u.test(line) && !BOILERPLATE.test(line));
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s.,;:–—-]+$/, '')}…`;
}

/**
 * The first meaningful sentence, as plain text of at most `max` characters. Empty if there is none.
 * Lines that only repeat `title` ("Release: tool 0.4") are passed over.
 */
export function cleanSummary(raw: string, max = SUMMARY_MAX, title = ''): string {
  const line = plainLines(raw).find((text) => !title || !text.includes(title) || text.length - title.length > 15) ?? '';
  let summary = '';
  for (const sentence of line.split(/(?<=[.!?])\s+(?=[\p{Lu}\d])/u)) {
    // Very short openers ("Talk, it clicks.") say little without the sentence after them.
    if (summary.length >= 30 || (summary && summary.length + sentence.length >= max)) break;
    summary = summary ? `${summary} ${sentence}` : sentence;
  }
  return truncate(summary, max);
}

// ---------------------------------------------------------------- classification

/** Splits names like "ActionMeshV2" and "Wan_2.2_I2V" into words the rules below can match. */
const words = (text: string) => text.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_/.]+/g, ' ').toLowerCase();

const WORLD_3D = /3d\b|\b(mesh(es)?|gaussian splat\w*|splatting|nerf|world models?|blender|cad|voxels?|unity|unreal|godot|game engine)\b/;
const VIDEO = /\b(videos?|t2v|i2v|v2v|ltx|wan ?2|animations?|cinematic|film)\b/;
const AGENT = /\b(agents?|agentic|automations?|claude code|codex|copilot|computer use|assistants?|harness|orchestrat\w+)\b/;

// Order breaks ties: the most specific type first.
const TYPE_RULES: [ItemType, RegExp][] = [
  ['world_3d', WORLD_3D],
  ['video_gen', VIDEO],
  ['skill', /\b(skills?|prompts?|mcp servers?|claude md|slash commands?)\b/],
  ['agent', AGENT],
  ['media_gen', /\b(images?|diffusion|comfy|flux|lora|tts|speech|voice|music|audio|whisper|photos?|text to (image|speech|audio|music))\b/],
  ['local_llm', /\b(llms?|language models?|gguf|ggml|ollama|llama|inference|open weights?|quanti[sz]\w+|mlx|vllm|local models?)\b/],
];
const PAID_MODEL = /\b(gpt ?\d\w*|chatgpt|claude (opus|sonnet|haiku|fable)|gemini|grok)\b/;

const AUDIO = /\b(tts|speech|voice|music|audio|whisper)\b/;
const DOMAIN_RULES: [DomainTag, RegExp][] = [
  ['3D & Game Dev', WORLD_3D],
  ['Video Generation', VIDEO],
  ['Audio & Voice', AUDIO],
  ['Visuals & Design', /\b(images?|diffusion|design|photos?|comfy|flux|figma)\b/],
  ['Coding & Apps', /\b(cod(e|er|ing)|developers?|sdk|ide|programming|cli|apps?)\b/],
  ['Automation & Agents', AGENT],
  ['Research & Strategy', /\b(research|papers?|knowledge|rag|benchmarks?|leaderboard)\b/],
];

const AI_TOPICS =
  /3d\b|\b(ai|llms?|language models?|gpt|claude|agents?|agentic|mcp|videos?|local|skills?|inference|diffusion|neural|ollama|gguf)\b/;

/** Whether a Hacker News title is about something this inventory tracks. */
export const isAiRelated = (title: string) => AI_TOPICS.test(words(title));

export const isModel3d = (name: string) => WORLD_3D.test(words(name));
export const isModelVideo = (name: string) => VIDEO.test(words(name));

function classifyType(raw: RawSignal, title: string, tags: string, description: string): ItemType {
  if (raw.type) return raw.type;
  // Plenty of repositories name a paid model they work with; only news titles announce one.
  if (raw.sourceType !== 'github' && PAID_MODEL.test(title)) return 'paid_model';
  let best: { type: ItemType; score: number } | undefined;
  for (const [type, rule] of TYPE_RULES) {
    const score = (rule.test(title) ? 3 : 0) + (rule.test(tags) ? 2 : 0) + (rule.test(description) ? 1 : 0);
    if (score > (best?.score ?? 0)) best = { type, score };
  }
  if (best && (best.score > 1 || !raw.fallbackType)) return best.type;
  return raw.fallbackType ?? (raw.sourceType === 'rss' ? 'skill' : 'agent');
}

function classifyDomains(type: ItemType, text: string): DomainTag[] {
  // "Image and text chat model" reads images; that does not make it a design tool.
  const visual: DomainTag[] = type === 'local_llm' ? ['3D & Game Dev', 'Video Generation', 'Visuals & Design'] : [];
  const matches = DOMAIN_RULES.filter(([domain, rule]) => !visual.includes(domain) && rule.test(text)).map(([domain]) => domain);
  const lead: DomainTag =
    type === 'world_3d' ? '3D & Game Dev'
    : type === 'video_gen' ? 'Video Generation'
    : type === 'media_gen' ? (AUDIO.test(text) ? 'Audio & Voice' : 'Visuals & Design')
    : type === 'agent' ? 'Automation & Agents'
    : matches[0] ?? 'Research & Strategy';
  return [...new Set([lead, ...matches])].slice(0, 2);
}

function classifyCost(raw: RawSignal, type: ItemType, text: string): CostTier {
  if (raw.costTier) return raw.costTier;
  if (type === 'paid_model') return 'paid_sub';
  const open = /^https?:\/\/(www\.)?github\.com\//i.test(raw.url) || /\b(open source|open weights?|self hosted|local|offline)\b/.test(text);
  return open || type === 'local_llm' ? 'free_local' : 'freemium';
}

/** Cleans and tags one raw entry. Null when it has no usable title or web link. */
export function buildSignal(raw: RawSignal, now: Date): RadarSignal | null {
  const title = truncate(plainLines(raw.title).join(' '), 90);
  if (!title || !/^https?:\/\//i.test(raw.url) || !URL.canParse(raw.url)) return null;
  const summary = cleanSummary(raw.description, SUMMARY_MAX, title) || truncate(`New from ${raw.sourceName}`, SUMMARY_MAX);
  // Tags stay separate words: "ai-video, ai-agents" must not read as one phrase.
  const parts = [words(title), raw.tags.map(words).join(' , '), words(summary)] as const;
  const text = parts.join(' , ');
  const type = classifyType(raw, ...parts);
  const published = new Date(raw.publishedAt);
  return {
    id: signalId(raw.url),
    title,
    summary,
    sourceUrl: raw.url,
    sourceType: raw.sourceType,
    sourceName: raw.sourceName,
    ...(raw.metricBadge ? { metricBadge: raw.metricBadge } : {}),
    suggestedType: type,
    suggestedDomains: classifyDomains(type, text),
    suggestedCostTier: classifyCost(raw, type, text),
    ...(raw.unlockHint ? { suggestedUnlockHint: raw.unlockHint } : {}),
    publishedAt: (Number.isNaN(published.getTime()) ? now : published).toISOString(),
    fetchedAt: now.toISOString(),
    status: 'new',
  };
}

// ---------------------------------------------------------------- deduplication

/** Ids of every link already in the inventory. Links that cannot be parsed are ignored. */
export function trackedIds(urls: (string | undefined)[]): Set<string> {
  return new Set(urls.filter((url): url is string => !!url && URL.canParse(url)).map(signalId));
}

/** Keeps only signals the user has never seen, dismissed or added to the inventory. */
export function selectFresh(
  found: RadarSignal[],
  known: { dismissedIds: string[]; signals: RadarSignal[]; trackedUrls: (string | undefined)[] },
): RadarSignal[] {
  const seen = new Set([...known.dismissedIds, ...known.signals.map((signal) => signal.id), ...trackedIds(known.trackedUrls)]);
  return found.filter((signal) => !seen.has(signal.id) && seen.add(signal.id));
}
