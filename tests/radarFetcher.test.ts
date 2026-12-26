import { describe, expect, it } from 'vitest';
import { polishSignals } from '../server/ollama';
import { fetchSources, formatCount } from '../server/radarFetcher';
import { buildSignal } from '../server/signalClassifier';
import { DEFAULT_SOURCES } from '../server/signalsStore';
import type { RadarSignal, SignalSourceConfig } from '../src/types/signals';

const NOW = new Date('2026-06-15T12:00:00.000Z');
const recent = '2026-06-14T00:00:00Z';
type Handler = (url: URL, init?: RequestInit) => Response | Promise<Response>;
const stub = (handler: Handler) => {
  const calls: { url: URL; init?: RequestInit }[] = [];
  const fetch = (async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    calls.push({ url, init });
    return handler(url, init);
  }) as typeof globalThis.fetch;
  return { fetch, calls };
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const hang: Handler = (_url, init) =>
  new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason as Error)));
const source = (id: string) => DEFAULT_SOURCES.find((s) => s.id === id)!;
const rss = (patch: Partial<SignalSourceConfig> = {}): SignalSourceConfig => ({
  id: 'custom', name: 'My Feed', type: 'rss', enabled: true, urlOrQuery: 'https://blog.example/feed', ...patch,
});
const atom = (entries: { title: string; id: string; date?: string; body?: string }[]) =>
  `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>F</title>${entries.map((e) =>
    `<entry><id>${e.id}</id><title>${e.title}</title><updated>${e.date ?? recent}</updated><link rel="alternate" href="https://blog.example/${e.id}"/><content type="html">${e.body ?? ''}</content></entry>`).join('')}</feed>`;
const repo = (name: string, patch = {}) => ({
  name, full_name: `me/${name}`, html_url: `https://github.com/me/${name}`, description: `${name} agent tool`,
  stargazers_count: 1240, topics: ['ai-agent'], created_at: recent, pushed_at: recent, ...patch,
});

describe('default sources', () => {
  it('covers the four free source types with unique ids', () => {
    expect(new Set(DEFAULT_SOURCES.map((s) => s.type))).toEqual(new Set(['huggingface', 'github', 'hackernews', 'rss']));
    expect(new Set(DEFAULT_SOURCES.map((s) => s.id)).size).toBe(DEFAULT_SOURCES.length);
    expect(DEFAULT_SOURCES.filter((s) => s.type === 'rss')).toHaveLength(4);
  });
});

describe('fetchSources', () => {
  it('keeps going when one source hangs, one errors and one is unreachable', async () => {
    const { fetch } = stub((url, init) => {
      if (url.host === 'slow.example') return hang(url, init);
      if (url.host === 'broken.example') return new Response('no', { status: 500 });
      if (url.host === 'gone.example') throw new TypeError('fetch failed');
      if (url.host === 'html.example') return new Response('<html><body>Sign in');
      return new Response(atom([{ title: 'Good post', id: 'a' }]));
    });
    const hosts = ['slow', 'broken', 'gone', 'html'];
    const sources = [...hosts.map((h) => rss({ id: h, urlOrQuery: `https://${h}.example/feed` })), rss()];
    const { signals, sourceResults } = await fetchSources(sources, { fetch, now: NOW, timeoutMs: 40 });
    expect(signals.map((s) => s.title)).toEqual(['Good post']);
    expect(sourceResults.map((r) => [r.sourceId, r.ok, r.error])).toEqual([
      ['slow', false, 'Timed out'], ['broken', false, 'Answered with error 500'], ['gone', false, 'Could not connect'],
      ['html', false, 'Not a readable feed'], ['custom', true, undefined],
    ]);
  });
  it('skips sources that are turned off', async () => {
    const { fetch, calls } = stub(() => new Response(atom([])));
    const { sourceResults } = await fetchSources([rss({ enabled: false })], { fetch, now: NOW });
    expect(calls).toHaveLength(0);
    expect(sourceResults).toEqual([]);
  });

  it('describes Hugging Face models in plain English and types them by pipeline', async () => {
    const model = (id: string, pipeline_tag: string, tags: string[] = []) => ({ id, pipeline_tag, tags, createdAt: recent, likes: 5 });
    const { fetch } = stub(() => json([
      model('Qwen/Qwen4-35B-A3B', 'image-text-to-text', ['license:apache-2.0']),
      model('unsloth/Tiny-GGUF', 'text-generation'), model('apple/FLiTo', 'image-to-3d'),
      model('Lightricks/LTX-2.5', 'image-to-video'), model('bfl/pic', 'text-to-image'), model('acme/meshy', 'text-generation', []),
      { id: 42 },
    ]));
    const { signals } = await fetchSources([source('hf-models')], { fetch, now: NOW });
    expect(signals.map((s) => s.suggestedType)).toEqual(['local_llm', 'local_llm', 'world_3d', 'video_gen', 'media_gen', 'local_llm']);
    expect(signals[0]).toMatchObject({
      title: 'Qwen4-35B-A3B', summary: 'Image and text chat model by Qwen, 35B parameters, apache-2.0 license',
      sourceUrl: 'https://huggingface.co/Qwen/Qwen4-35B-A3B', metricBadge: 'Trending', suggestedCostTier: 'free_local',
      suggestedUnlockHint: 'New Open-Weight Model',
    });
    expect(signals[1]!.suggestedUnlockHint).toBe('Runs in Ollama or llama.cpp');
  });
  it('uses a Space\'s own title and description', async () => {
    const { fetch } = stub(() => json([
      { id: 'me/x', createdAt: recent, tags: ['gradio'], cardData: { title: 'Mesh Maker', short_description: 'Photo to 3D mesh' } },
      { id: 'fb/ActionMeshV2', createdAt: recent, tags: [] },
      { id: 'me/book', createdAt: recent, tags: [], cardData: { title: 'Playbook', short_description: 'Secrets to building LLMs' } },
      { id: 'me/adult', createdAt: recent, tags: ['not-for-all-audiences'] },
    ]));
    const { signals } = await fetchSources([source('hf-spaces')], { fetch, now: NOW });
    expect(signals[0]).toMatchObject({
      title: 'Mesh Maker', summary: 'Photo to 3D mesh', suggestedType: 'world_3d', suggestedCostTier: 'free_cloud',
      sourceUrl: 'https://huggingface.co/spaces/me/x',
    });
    expect(signals[1]).toMatchObject({ title: 'ActionMeshV2', suggestedType: 'world_3d', summary: 'Live demo by fb you can try in the browser' });
    expect(signals.slice(2).map((s) => [s.title, s.suggestedType])).toEqual([['Playbook', 'local_llm']]);
  });

  it('asks GitHub for each topic separately, because it rejects topics joined by OR', async () => {
    const { fetch, calls } = stub((url) => json({ items: Array.from({ length: 6 }, (_, i) => repo(`${url.searchParams.get('q')!.slice(0, 9)}-${i}`)) }));
    const { signals } = await fetchSources([source('gh-agents')], { fetch, now: NOW });
    expect(calls.map((c) => c.url.searchParams.get('q'))).toEqual([
      'topic:mcp stars:>150 created:>2026-06-01', 'topic:ai-agent stars:>150 created:>2026-06-01',
      '"claude-code" stars:>150 created:>2026-06-01',
    ]);
    expect(new Headers(calls[0]!.init?.headers).get('user-agent')).toBe('CapabilityOS-Local');
    expect(new Headers(calls[0]!.init?.headers).has('authorization')).toBe(false);
    expect(signals[0]).toMatchObject({ metricBadge: '★ 1.2k', suggestedCostTier: 'free_local' });
  });
  it('joins plain phrases, widens a sparse search, and sends a token only to GitHub', async () => {
    const { fetch, calls } = stub((url) => json({ items: url.searchParams.get('q')!.includes('pushed:') ? [repo('a'), repo('b')] : [repo('a')] }));
    const { signals } = await fetchSources([source('gh-3d-video'), rss()], { fetch, now: NOW, githubToken: 'secret' });
    const github = calls.filter((c) => c.url.host === 'api.github.com');
    expect(github.map((c) => c.url.searchParams.get('q'))).toEqual([
      '"3d generation" OR "video generation" OR "world model" stars:>150 created:>2026-06-01',
      '"3d generation" OR "video generation" OR "world model" stars:>150 created:>2026-03-17 pushed:>2026-06-01',
    ]);
    expect(signals.map((s) => s.title)).toEqual(['a', 'b']);
    for (const call of calls) {
      expect(new Headers(call.init?.headers).get('authorization')).toBe(call.url.host === 'api.github.com' ? 'Bearer secret' : null);
    }
  });
  it('stays within the 10 searches a minute GitHub allows without a token', async () => {
    const github = DEFAULT_SOURCES.filter((s) => s.type === 'github');
    const extra = { ...github[0]!, id: 'custom-gh', urlOrQuery: 'topic:comfyui' };
    const count = async (sources: SignalSourceConfig[], githubToken?: string) => {
      const { fetch, calls } = stub(() => json({ items: [repo('a')] }));
      await fetchSources(sources, { fetch, now: NOW, githubToken });
      return calls.length;
    };
    expect(await count(github)).toBe(10);
    expect(await count([...github, extra])).toBe(10);
    expect(await count(github, 'secret')).toBe(14);
  });
  it('widens only when the source as a whole found little', async () => {
    const { fetch, calls } = stub((url) => json({ items: [0, 1].map((i) => repo(`${url.searchParams.get('q')!.slice(0, 9)}-${i}`)) }));
    const { signals } = await fetchSources([source('gh-agents')], { fetch, now: NOW });
    expect(signals).toHaveLength(6);
    expect(calls).toHaveLength(3);
  });
  it('keeps partial GitHub results, and explains a rate limit when there are none', async () => {
    const partial = stub((url) => (url.searchParams.get('q')!.startsWith('topic:mcp') ? json({ items: [repo('a')] }) : json({}, 403)));
    expect((await fetchSources([source('gh-agents')], { fetch: partial.fetch, now: NOW })).sourceResults[0]).toMatchObject({ ok: true, found: 1 });
    const none = stub(() => json({}, 403));
    expect((await fetchSources([source('gh-agents')], { fetch: none.fetch, now: NOW })).sourceResults[0]).toMatchObject({
      ok: false, error: 'Rate limit reached, try again in a few minutes',
    });
  });

  it('keeps only AI launches from Hacker News and splits the title', async () => {
    const hit = (title: string, objectID: string, url?: string) => ({ title, objectID, url, points: 190, created_at: recent });
    const { fetch, calls } = stub(() => json({ hits: [
      hit('Show HN: Rogue – Edit open-weight language models', '1', 'https://github.com/a/rogue'),
      hit('Show HN: Block devices in userspace', '2', 'https://x.dev'),
      hit('Show HN: An AI agent for spreadsheets', '3'),
      hit('Show HN: LocalGPT – a chat app for your LLM', '4'),
    ] }));
    const { signals } = await fetchSources([source('hn-show')], { fetch, now: NOW });
    expect(calls[0]!.url.searchParams.get('numericFilters')).toBe('points>35');
    expect(signals).toHaveLength(3);
    expect(signals[2]!.summary).toBe('A chat app for your LLM');
    expect(signals[0]).toMatchObject({ title: 'Rogue', summary: 'Edit open-weight language models', metricBadge: '190 pts', suggestedType: 'local_llm' });
    expect(signals[1]).toMatchObject({ title: 'An AI agent for spreadsheets', sourceUrl: 'https://news.ycombinator.com/item?id=3' });
  });

  it('names releases after their project, without release candidates', async () => {
    const entries = ['v2.0', 'v2.0-rc1', 'v1.9', 'v1.8', 'v1.7'].map((title) => ({ title, id: title, body: '&lt;h2&gt;What\'s Changed&lt;/h2&gt;&lt;ul&gt;&lt;li&gt;Faster video agents everywhere in the app&lt;/li&gt;&lt;/ul&gt;' }));
    const { fetch } = stub(() => new Response(atom(entries)));
    const { signals } = await fetchSources([source('rss-ollama')], { fetch, now: NOW });
    expect(signals.map((s) => s.title)).toEqual(['Ollama v2.0', 'Ollama v1.9', 'Ollama v1.8']);
    expect(signals[0]).toMatchObject({ summary: 'Faster video agents everywhere in the app', suggestedType: 'local_llm' });
  });
  it('ignores old feed entries and caps a busy feed', async () => {
    const { fetch } = stub(() => new Response(atom([
      { title: 'Ancient', id: 'old', date: '2020-01-01T00:00:00Z' },
      ...Array.from({ length: 30 }, (_, i) => ({ title: `Post ${i}`, id: `p${i}` })),
    ])));
    const { signals } = await fetchSources([rss()], { fetch, now: NOW });
    expect(signals).toHaveLength(5);
    expect(signals.some((s) => s.title === 'Ancient')).toBe(false);
  });
  it('formats counts for a glance', () => {
    expect([840, 1240, 2000, 43864].map(formatCount)).toEqual(['840', '1.2k', '2k', '44k']);
  });
});

describe('Ollama polish', () => {
  const config = { enabled: true, baseUrl: 'http://localhost:11434', model: 'llama3.2' };
  const signals = Array.from({ length: 7 }, (_, i) => buildSignal({
    title: `Tool ${i}`, description: 'Original text', url: `https://e.com/${i}`, sourceType: 'rss', sourceName: 'F', tags: [], publishedAt: recent,
  }, NOW)) as RadarSignal[];
  const answer = (items: unknown) => json({ message: { content: JSON.stringify({ items }) } });

  it('rewrites summaries in small batches and leaves unanswered items alone', async () => {
    const { fetch, calls } = stub((url) => url.pathname === '/api/tags' ? json({ models: [] })
      : answer([{ index: 0, summary: '**Better** words', unlockHint: 'Runs on 8GB VRAM' }, { index: 99, summary: 'x' }, { index: 1, summary: '' }]));
    const result = await polishSignals(signals, config, { fetch });
    expect(calls.filter((c) => c.url.pathname === '/api/chat')).toHaveLength(2);
    expect(result[0]).toMatchObject({ summary: 'Better words', suggestedUnlockHint: 'Runs on 8GB VRAM', id: signals[0]!.id });
    expect(result.slice(1, 5)).toEqual(signals.slice(1, 5));
    expect(result[5]!.summary).toBe('Better words');
  });
  it('limits what a chatty model can put on a card', async () => {
    const { fetch } = stub((url) => url.pathname === '/api/tags' ? json({}) : answer([{ index: 0, summary: 'word '.repeat(90), unlockHint: 'hint '.repeat(40) }]));
    const [first] = await polishSignals(signals, config, { fetch });
    expect(first!.summary.length).toBeLessThanOrEqual(120);
    expect(first!.suggestedUnlockHint!.length).toBeLessThanOrEqual(60);
  });
  it.each<[string, Handler]>([
    ['is not running', () => { throw new TypeError('fetch failed'); }],
    ['hangs', hang],
    ['lacks the model', (url) => (url.pathname === '/api/tags' ? json({}) : json({ error: 'model not found' }, 404))],
    ['talks nonsense', (url) => (url.pathname === '/api/tags' ? json({}) : json({ message: { content: 'Sure! Here you go' } }))],
  ])('silently keeps the originals when Ollama %s', async (_label, handler) => {
    expect(await polishSignals(signals, config, { fetch: stub(handler).fetch, healthMs: 30 })).toEqual(signals);
  });
  it('never contacts Ollama when it is off or there is nothing to do', async () => {
    const { fetch, calls } = stub(() => json({}));
    await polishSignals(signals, { ...config, enabled: false }, { fetch });
    await polishSignals([], config, { fetch });
    expect(calls).toHaveLength(0);
  });
});
