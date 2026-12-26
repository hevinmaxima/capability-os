import { describe, expect, it } from 'vitest';
import { buildSignal, canonicalUrl, cleanSummary, isAiRelated, selectFresh, signalId, type RawSignal } from '../server/signalClassifier';

const NOW = new Date('2026-06-15T12:00:00.000Z');
const raw = (patch: Partial<RawSignal>): RawSignal => ({
  title: 'Thing', description: 'Does a thing', url: 'https://example.com/a', sourceType: 'github',
  sourceName: 'Test', tags: [], publishedAt: NOW.toISOString(), ...patch,
});
const build = (patch: Partial<RawSignal>) => buildSignal(raw(patch), NOW)!;

describe('signal identity', () => {
  it('gives equivalent links the same id', () => {
    const id = signalId('https://github.com/Owner/Repo');
    for (const same of [
      'http://www.github.com/owner/repo/', 'https://github.com/owner/repo.git',
      'https://github.com/owner/repo?utm_source=hn#readme',
    ]) expect(signalId(same)).toBe(id);
  });
  it('keeps meaningful queries and case-sensitive paths apart', () => {
    expect(signalId('https://news.ycombinator.com/item?id=1')).not.toBe(signalId('https://news.ycombinator.com/item?id=2'));
    expect(canonicalUrl('https://example.com/A')).not.toBe(canonicalUrl('https://example.com/a'));
  });
  it('drops anything that is not a web link', () => {
    expect(buildSignal(raw({ url: 'javascript:alert(1)' }), NOW)).toBeNull();
    expect(buildSignal(raw({ url: '/relative' }), NOW)).toBeNull();
    expect(buildSignal(raw({ title: ' ' }), NOW)).toBeNull();
  });
});

describe('cleanSummary', () => {
  it('strips HTML, entities, markdown and emoji to one sentence', () => {
    expect(cleanSummary('<p>Run <b>big</b> models &amp; agents on your own laptop.</p><p>Second part.</p>'))
      .toBe('Run big models & agents on your own laptop.');
    expect(cleanSummary('🚀 **Fast** [inference engine](https://x.dev) for `GGUF` models. ![badge](https://x/y.svg)'))
      .toBe('Fast inference engine for GGUF models.');
  });
  it('skips release-note boilerplate and pull request references', () => {
    expect(cleanSummary('<h2>What\'s Changed</h2><ul><li>More reliable tool calling with small models (<a href="x">#1</a>, <a href="y">#2</a>)</li><li>Other</li></ul>'))
      .toBe('More reliable tool calling with small models');
    expect(cleanSummary('## What\'s Changed\n* Add faster video decoding path by @someone in https://github.com/a/b/pull/3'))
      .toBe('Add faster video decoding path');
  });
  it('drops the credit line GitHub adds to release notes', () => {
    expect(cleanSummary('<li>Optimize quantized weights by <a href="u">@someone</a> in <a href="p">#17861</a></li>')).toBe('Optimize quantized weights');
  });
  it('skips lines that only repeat the title', () => {
    expect(cleanSummary('<p>Release: tool 0.4</p><p>Adds streaming.</p>', 120, 'tool 0.4')).toBe('Adds streaming.');
    expect(build({ sourceType: 'hackernews', sourceName: 'Show HN', title: 'A thing', description: 'A thing' }).summary).toBe('New from Show HN');
  });
  it('never exceeds 120 characters and cuts between words', () => {
    const long = cleanSummary('word '.repeat(60));
    expect(long.length).toBeLessThanOrEqual(120);
    expect(long).toMatch(/word…$/);
    expect(cleanSummary('x'.repeat(300)).length).toBeLessThanOrEqual(120);
  });
  it('keeps comparisons that only look like tags, and returns empty for no text', () => {
    expect(cleanSummary('Uses &lt; 8 GB of memory &gt; 90% of the time')).toBe('Uses < 8 GB of memory > 90% of the time');
    expect(cleanSummary('<img src="x">')).toBe('');
  });
});

describe('auto-tagging', () => {
  it.each([
    ['world_3d', { title: 'hunyuan3d-studio', description: 'Turn a photo into a textured mesh' }],
    ['world_3d', { title: 'bob', description: 'A 3D modeling engine for AI agents', tags: ['3d', 'ai-agents', 'mcp'] }],
    ['video_gen', { title: 'opentv', description: 'AI video templates', tags: ['ai-video', 'ai-agents'] }],
    ['media_gen', { title: 'tiny-tts', description: 'Natural speech on a laptop' }],
    ['skill', { title: 'awesome-skills', description: 'Reusable skills for Claude Code', tags: ['claude-code'] }],
    ['skill', { title: 'figma-bridge', description: 'An MCP server for design files' }],
    ['agent', { title: 'freefall', description: 'Voice and screen agent', tags: ['ai-agent', 'computer-use'] }],
    ['local_llm', { title: 'chonk.cpp', description: 'Inference engine for GGUF models', tags: ['gguf'] }],
  ] as const)('tags %s', (type, patch) => {
    expect(build({ ...patch, tags: [...('tags' in patch ? patch.tags : [])] }).suggestedType).toBe(type);
  });
  it('recognises a paid model announcement, but not a repo that merely names one', () => {
    expect(build({ sourceType: 'rss', title: 'Claude Opus 5 is out', description: '' })).toMatchObject({
      suggestedType: 'paid_model', suggestedCostTier: 'paid_sub',
    });
    expect(build({ title: 'gemini-helper', description: 'Agent for your terminal' }).suggestedType).toBe('agent');
  });
  it('uses the source default when the text is not conclusive, and a fixed type always', () => {
    expect(build({ title: 'Zed', description: 'Handles images', fallbackType: 'local_llm' }).suggestedType).toBe('local_llm');
    expect(build({ title: 'Ollama v1', description: 'Video agents', type: 'local_llm' }).suggestedType).toBe('local_llm');
  });
  it('prefers agent when a voice tag is equally strong, and never files a chat model under visuals', () => {
    expect(build({ title: 'DeskDive', description: 'Runs on Linux', tags: ['voice', 'desktop-agent'] }).suggestedType).toBe('agent');
    expect(build({ title: 'Qwen', description: 'Image and text chat model', type: 'local_llm' }).suggestedDomains).toEqual(['Research & Strategy']);
  });
  it('suggests one or two domains, led by the type', () => {
    expect(build({ title: 'code-agent', description: 'Coding agent' }).suggestedDomains).toEqual(['Automation & Agents', 'Coding & Apps']);
    expect(build({ title: 'tiny-tts', description: 'Speech' }).suggestedDomains[0]).toBe('Audio & Voice');
    for (const title of ['x', '3d video image voice code agent research']) {
      const { suggestedDomains } = build({ title });
      expect(suggestedDomains.length).toBeGreaterThan(0);
      expect(suggestedDomains.length).toBeLessThanOrEqual(2);
    }
  });
  it('treats open code as free to run and an unknown product as freemium', () => {
    expect(build({ url: 'https://github.com/a/b' }).suggestedCostTier).toBe('free_local');
    expect(build({ sourceType: 'hackernews', url: 'https://acme.ai', description: 'An AI agent' }).suggestedCostTier).toBe('freemium');
  });
  it('fills in a bad date and falls back to a readable summary', () => {
    const signal = build({ publishedAt: 'nonsense', description: '', sourceName: 'HF Blog' });
    expect(signal).toMatchObject({ publishedAt: NOW.toISOString(), fetchedAt: NOW.toISOString(), status: 'new' });
    expect(signal.summary).toBe('New from HF Blog');
  });
});

describe('Hacker News relevance', () => {
  it.each(['Local-first notes', 'An LLM engine', 'Pixel art with MCP', 'AI for spreadsheets', 'Berlin Wall in 3D', 'Edit open-weight language models'])(
    'keeps %s', (title) => expect(isAiRelated(title)).toBe(true));
  it.each(['Block devices in userspace', 'Maintaining a paint shop', 'Email client'])(
    'drops %s', (title) => expect(isAiRelated(title)).toBe(false));
});

describe('selectFresh', () => {
  it('drops dismissed, known, tracked and repeated signals', () => {
    const make = (n: string) => build({ url: `https://example.com/${n}` });
    const [dismissed, known, tracked, fresh] = ['d', 'k', 't', 'f'].map(make) as [ReturnType<typeof make>, ReturnType<typeof make>, ReturnType<typeof make>, ReturnType<typeof make>];
    expect(selectFresh([dismissed, known, tracked, fresh, fresh], {
      dismissedIds: [dismissed.id], signals: [known], trackedUrls: ['http://www.example.com/t/', undefined, 'not a url'],
    })).toEqual([fresh]);
  });
});
