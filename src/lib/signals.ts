import type { RadarSignal, SignalsDatabase, SourceResult } from '../types/signals';

const DAILY_SYNC_AFTER_MS = 20 * 3_600_000;

export const SIGNAL_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'local_llm', label: 'Local LLMs' },
  { value: 'agents_skills', label: 'Agents & Skills' },
  { value: 'video_gen', label: 'Video' },
  { value: 'world_3d', label: '3D World' },
  { value: 'github', label: 'GitHub' },
  { value: 'huggingface', label: 'Hugging Face' },
] as const;
export type SignalFilter = (typeof SIGNAL_FILTERS)[number]['value'];

export function matchesFilter(signal: Pick<RadarSignal, 'suggestedType' | 'sourceType'>, filter: SignalFilter): boolean {
  switch (filter) {
    case 'all': return true;
    case 'agents_skills': return signal.suggestedType === 'agent' || signal.suggestedType === 'skill';
    case 'github':
    case 'huggingface': return signal.sourceType === filter;
    default: return signal.suggestedType === filter;
  }
}

export function needsDailySync(db: Pick<SignalsDatabase, 'autoSyncDailyOnOpen' | 'lastSyncedAt'>, now = new Date()): boolean {
  if (!db.autoSyncDailyOnOpen) return false;
  return !db.lastSyncedAt || now.getTime() - new Date(db.lastSyncedAt).getTime() > DAILY_SYNC_AFTER_MS;
}

export function defaultSourceName(kind: 'rss' | 'github', value: string): string {
  if (kind === 'github') return value;
  const project = /github\.com\/[^/]+\/([^/]+)\/releases\.atom/i.exec(value)?.[1];
  return project ? `${project} Releases` : new URL(value).host.replace(/^www\./, '');
}

export const countSignals = (count: number) => `${count} new ${count === 1 ? 'signal' : 'signals'}`;

/** What to tell someone who pressed Sync Now. */
export function syncMessage(added: number, results: SourceResult[]): { message: string; tone: 'ok' | 'error' } {
  if (results.length === 0) return { message: 'Every source is off. Turn one on under Sources.', tone: 'error' };
  const failed = results.filter((result) => !result.ok).length;
  if (failed === results.length) return { message: 'No source could be reached. Check your connection.', tone: 'error' };
  const summary = added > 0 ? countSignals(added) : 'No new signals';
  return { message: failed ? `${summary}. ${failed} ${failed === 1 ? 'source' : 'sources'} could not be read` : summary, tone: 'ok' };
}
