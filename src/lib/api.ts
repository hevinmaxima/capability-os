import type {
  InventoryDatabase,
  InventoryItem,
  ItemDraft,
  ShowcaseDraft,
  ShowcaseRecipe,
} from '../types/inventory';
import type { QuickWatchResponse, RadarSignal, SignalsConfig, SignalsDatabase, SignalsResponse, SyncResponse } from '../types/signals';

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (payload as { error?: string } | null)?.error;
    throw new Error(message ?? 'The local data server is not responding. Is "npm run dev" still running?');
  }
  return payload as T;
}

export const api = {
  load: () => request<InventoryDatabase>('/api/data'),
  /** With a signalId, the radar signal the item came from is marked as promoted in the same save. */
  createItem: (draft: ItemDraft, signalId?: string) =>
    request<{ item: InventoryItem; db: InventoryDatabase; signal?: RadarSignal }>('/api/items', 'POST', { ...draft, signalId }),
  updateItem: (id: string, patch: Partial<ItemDraft>) =>
    request<{ item: InventoryItem; db: InventoryDatabase }>(`/api/items/${encodeURIComponent(id)}`, 'PUT', patch),
  deleteItem: (id: string) => request<{ db: InventoryDatabase }>(`/api/items/${encodeURIComponent(id)}`, 'DELETE'),
  createShowcase: (draft: ShowcaseDraft) =>
    request<{ showcase: ShowcaseRecipe; db: InventoryDatabase }>('/api/showcases', 'POST', draft),
  deleteShowcase: (id: string) =>
    request<{ db: InventoryDatabase }>(`/api/showcases/${encodeURIComponent(id)}`, 'DELETE'),
  importDatabase: (data: unknown) => request<{ db: InventoryDatabase }>('/api/import', 'POST', data),

  loadSignals: () => request<SignalsResponse>('/api/signals'),
  syncSignals: () => request<SyncResponse>('/api/signals/sync', 'POST'),
  dismissSignal: (id: string) => request<{ signal: RadarSignal }>(`/api/signals/${encodeURIComponent(id)}/dismiss`, 'POST'),
  dismissSignals: (ids: string[]) => request<{ signals: RadarSignal[] }>('/api/signals/dismiss-all-visible', 'POST', { ids }),
  restoreSignals: (ids: string[]) => request<{ signals: RadarSignal[] }>('/api/signals/restore', 'POST', { ids }),
  quickWatch: (id: string) => request<QuickWatchResponse>(`/api/signals/${encodeURIComponent(id)}/quick-watch`, 'POST'),
  saveSignalsConfig: (patch: Partial<SignalsConfig>) => request<SignalsDatabase>('/api/signals/config', 'PUT', patch),
};
