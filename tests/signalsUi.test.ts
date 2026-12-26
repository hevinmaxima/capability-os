import { describe, expect, it } from 'vitest';
import { timeAgo } from '../src/lib/dates';
import { defaultSourceName, matchesFilter, needsDailySync, syncMessage, type SignalFilter } from '../src/lib/signals';
import type { ItemType } from '../src/types/inventory';
import type { SignalSourceType, SourceResult } from '../src/types/signals';

const NOW = new Date('2026-06-15T12:00:00.000Z');
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();

describe('timeAgo', () => {
  it.each([[0, 'just now'], [-5, 'just now'], [5, '5m ago'], [60, '1h ago'], [150, '2h ago'], [60 * 49, '2d ago']])(
    '%i minutes reads %s', (minutes, text) => expect(timeAgo(ago(minutes), NOW)).toBe(text));
});

describe('needsDailySync', () => {
  it.each([[true, null, true], [true, 60 * 21, true], [true, 60 * 19, false], [false, null, false], [false, 60 * 90, false]])(
    'auto %s, last sync %s minutes ago: %s', (auto, minutes, expected) =>
      expect(needsDailySync({ autoSyncDailyOnOpen: auto, lastSyncedAt: minutes === null ? null : ago(minutes) }, NOW)).toBe(expected));
});

describe('matchesFilter', () => {
  const cases: [SignalFilter, ItemType, SignalSourceType, boolean][] = [
    ['all', 'media_gen', 'rss', true], ['local_llm', 'local_llm', 'rss', true], ['local_llm', 'agent', 'rss', false],
    ['agents_skills', 'agent', 'rss', true], ['agents_skills', 'skill', 'rss', true], ['agents_skills', 'video_gen', 'rss', false],
    ['video_gen', 'video_gen', 'github', true], ['world_3d', 'world_3d', 'github', true],
    ['github', 'agent', 'github', true], ['github', 'agent', 'huggingface', false], ['huggingface', 'agent', 'huggingface', true],
  ];
  it.each(cases)('%s with %s from %s: %s', (filter, suggestedType, sourceType, expected) =>
    expect(matchesFilter({ suggestedType, sourceType }, filter)).toBe(expected));
});

describe('defaultSourceName', () => {
  it.each([
    ['rss', 'https://github.com/n8n-io/n8n/releases.atom', 'n8n Releases'], ['rss', 'https://www.example.com/feed', 'example.com'],
    ['github', 'topic:comfyui', 'topic:comfyui'],
  ] as const)('%s %s', (kind, value, name) => expect(defaultSourceName(kind, value)).toBe(name));
});

describe('syncMessage', () => {
  const result = (ok: boolean): SourceResult => ({ sourceId: 'x', name: 'X', ok, found: 0 });
  it.each<[number, SourceResult[], string, 'ok' | 'error']>([
    [7, [result(true)], '7 new signals', 'ok'],
    [1, [result(true)], '1 new signal', 'ok'],
    [0, [result(true)], 'No new signals', 'ok'],
    [2, [result(true), result(false)], '2 new signals. 1 source could not be read', 'ok'],
    [0, [result(false), result(false)], 'No source could be reached. Check your connection.', 'error'],
    [0, [], 'Every source is off. Turn one on under Sources.', 'error'],
  ])('%i added', (added, results, message, tone) => expect(syncMessage(added, results)).toEqual({ message, tone }));
});
