import type {
  InventoryDatabase,
  InventoryItem,
  ItemDraft,
  ShowcaseDraft,
  ShowcaseRecipe,
} from '../types/inventory';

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
  createItem: (draft: ItemDraft) => request<{ item: InventoryItem; db: InventoryDatabase }>('/api/items', 'POST', draft),
  updateItem: (id: string, patch: Partial<ItemDraft>) =>
    request<{ item: InventoryItem; db: InventoryDatabase }>(`/api/items/${encodeURIComponent(id)}`, 'PUT', patch),
  deleteItem: (id: string) => request<{ db: InventoryDatabase }>(`/api/items/${encodeURIComponent(id)}`, 'DELETE'),
  createShowcase: (draft: ShowcaseDraft) =>
    request<{ showcase: ShowcaseRecipe; db: InventoryDatabase }>('/api/showcases', 'POST', draft),
  deleteShowcase: (id: string) =>
    request<{ db: InventoryDatabase }>(`/api/showcases/${encodeURIComponent(id)}`, 'DELETE'),
  importDatabase: (data: unknown) => request<{ db: InventoryDatabase }>('/api/import', 'POST', data),
};
