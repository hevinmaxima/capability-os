import { randomUUID } from 'node:crypto';
import type { InventoryDatabase, InventoryItem, ShowcaseRecipe } from '../src/types/inventory';
import { parseItem, parseShowcase, ValidationError } from './validate';

export class NotFoundError extends Error {}

function newId(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return `${slug || 'entry'}-${randomUUID().slice(0, 8)}`;
}

function asObject(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new ValidationError('Request body must be a JSON object');
  }
  return input as Record<string, unknown>;
}

/**
 * Restores the link invariants the UI relies on: no reference points at a missing item, and
 * "pairs with" is always mutual, so a stack can be explored from either end.
 */
export function normalizeLinks(db: InventoryDatabase): void {
  const byId = new Map(db.items.map((item) => [item.id, item]));
  for (const item of db.items) {
    item.pairsWith = [...new Set(item.pairsWith)].filter((id) => id !== item.id && byId.has(id));
    const replacement = item.supersededById;
    if (item.status !== 'superseded' || !replacement || replacement === item.id || !byId.has(replacement)) {
      delete item.supersededById;
    }
  }
  for (const item of db.items) {
    for (const id of item.pairsWith) {
      const other = byId.get(id)!;
      if (!other.pairsWith.includes(item.id)) other.pairsWith.push(item.id);
    }
  }
  for (const showcase of db.showcases) showcase.itemIds = showcase.itemIds.filter((id) => byId.has(id));
}

/** Undefined leaves lineage alone; an empty string clears what this item was said to replace. */
function applySupersedes(db: InventoryDatabase, newItem: InventoryItem, supersedesId: unknown): void {
  if (supersedesId === undefined || supersedesId === null) return;
  if (supersedesId === '') {
    for (const item of db.items) if (item.supersededById === newItem.id) delete item.supersededById;
    return;
  }
  const old = db.items.find((item) => item.id === supersedesId);
  if (!old) throw new ValidationError('The item being replaced no longer exists');
  if (old.id === newItem.id) throw new ValidationError('An item cannot replace itself');
  old.status = 'superseded';
  old.supersededById = newItem.id;
}

export function addItem(db: InventoryDatabase, input: unknown, now = new Date()): InventoryItem {
  const { supersedesId, ...draft } = asObject(input);
  const stamp = now.toISOString();
  const item = parseItem({ ...draft, id: newId(String(draft.name ?? '')), dateAdded: stamp, lastVerified: stamp });
  db.items.push(item);
  applySupersedes(db, item, supersedesId);
  normalizeLinks(db);
  return item;
}

export function updateItem(db: InventoryDatabase, id: string, input: unknown, now = new Date()): InventoryItem {
  const index = db.items.findIndex((item) => item.id === id);
  const existing = db.items[index];
  if (!existing) throw new NotFoundError('That item no longer exists');
  const { supersedesId, ...patch } = asObject(input);
  const item = parseItem({
    ...existing,
    ...patch,
    id,
    dateAdded: existing.dateAdded,
    lastVerified: now.toISOString(),
  });
  if (item.supersededById === id) throw new ValidationError('An item cannot replace itself');
  db.items[index] = item;
  // Links are mutual, so unlinking here must also unlink the other side.
  for (const other of db.items) {
    if (other.id !== id && !item.pairsWith.includes(other.id)) {
      other.pairsWith = other.pairsWith.filter((linked) => linked !== id);
    }
  }
  applySupersedes(db, item, supersedesId);
  normalizeLinks(db);
  return item;
}

export function removeItem(db: InventoryDatabase, id: string): void {
  const index = db.items.findIndex((item) => item.id === id);
  if (index === -1) throw new NotFoundError('That item no longer exists');
  db.items.splice(index, 1);
  normalizeLinks(db);
}

export function addShowcase(db: InventoryDatabase, input: unknown, now = new Date()): ShowcaseRecipe {
  const draft = asObject(input);
  const showcase = parseShowcase({ ...draft, id: newId(String(draft.title ?? '')), createdAt: now.toISOString() });
  db.showcases.push(showcase);
  normalizeLinks(db);
  return showcase;
}

export function removeShowcase(db: InventoryDatabase, id: string): void {
  const index = db.showcases.findIndex((showcase) => showcase.id === id);
  if (index === -1) throw new NotFoundError('That showcase no longer exists');
  db.showcases.splice(index, 1);
}
