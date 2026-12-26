import type {
  CostTier,
  DomainTag,
  InventoryDatabase,
  InventoryItem,
  ItemStatus,
  ItemType,
  ShowcaseRecipe,
  UnlockType,
} from '../src/types/inventory';

/** A problem with the caller's input; reported as HTTP 400 with this message. */
export class ValidationError extends Error {}

// Records rather than arrays, so adding a union member without listing it here fails type-checking.
export const TYPES: Record<ItemType, true> = {
  skill: true, paid_model: true, local_llm: true, agent: true, video_gen: true, world_3d: true, media_gen: true,
};
export const DOMAINS: Record<DomainTag, true> = {
  '3D & Game Dev': true, 'Video Generation': true, 'Coding & Apps': true, 'Automation & Agents': true,
  'Visuals & Design': true, 'Audio & Voice': true, 'Research & Strategy': true,
};
export const COSTS: Record<CostTier, true> = {
  free_local: true, free_cloud: true, freemium: true, paid_sub: true, pay_per_api: true,
};
const UNLOCKS: Record<UnlockType, true> = { new_capability: true, time_compression: true, quality_jump: true };
const STATUSES: Record<ItemStatus, true> = { adopted: true, testing: true, watching: true, superseded: true };

type Obj = Record<string, unknown>;

export function object(value: unknown, field: string): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ValidationError(`${field} must be an object`);
  }
  return value as Obj;
}

export function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new ValidationError(`${field} is required`);
  return value.trim();
}

export function optionalText(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new ValidationError(`${field} must be text`);
  return value.trim() || undefined;
}

export function oneOf<T extends string>(value: unknown, allowed: Record<T, true>, field: string): T {
  if (typeof value !== 'string' || !Object.hasOwn(allowed, value)) {
    throw new ValidationError(`${field} must be one of: ${Object.keys(allowed).join(', ')}`);
  }
  return value as T;
}

export function textList(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new ValidationError(`${field} must be a list`);
  const cleaned = value.map((entry) => optionalText(entry, `${field} entries`)).filter((v): v is string => !!v);
  return [...new Set(cleaned)];
}

/** Only http(s): the UI renders these as links, so a javascript: URL must never be stored. */
export function url(value: unknown, field: string): string | undefined {
  const raw = optionalText(value, field);
  if (!raw) return undefined;
  if (!/^https?:\/\//i.test(raw) || !URL.canParse(raw)) {
    throw new ValidationError(`${field} must be a full http:// or https:// link`);
  }
  return raw;
}

export function isoDate(value: unknown, field: string): string {
  const raw = text(value, field);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) throw new ValidationError(`${field} must be a valid date`);
  return raw;
}

export function parseItem(value: unknown): InventoryItem {
  const raw = object(value, 'item');
  const unlock = object(raw.unlockDelta, 'unlockDelta');
  const domains = textList(raw.domains, 'domains').map((d) => oneOf(d, DOMAINS, 'domains'));
  if (domains.length === 0) throw new ValidationError('Pick at least one domain');
  return {
    id: text(raw.id, 'id'),
    name: text(raw.name, 'name'),
    tagline: text(raw.tagline, 'tagline'),
    type: oneOf(raw.type, TYPES, 'type'),
    domains,
    costTier: oneOf(raw.costTier, COSTS, 'costTier'),
    costLabel: text(raw.costLabel, 'costLabel'),
    hardwareNote: optionalText(raw.hardwareNote, 'hardwareNote'),
    unlockDelta: {
      type: oneOf(unlock.type, UNLOCKS, 'unlockDelta.type'),
      badgeText: text(unlock.badgeText, 'unlockDelta.badgeText'),
      before: optionalText(unlock.before, 'unlockDelta.before') ?? '',
      now: optionalText(unlock.now, 'unlockDelta.now') ?? '',
    },
    bestForIdeas: textList(raw.bestForIdeas, 'bestForIdeas'),
    pairsWith: textList(raw.pairsWith, 'pairsWith'),
    skillContent: optionalText(raw.skillContent, 'skillContent'),
    sourceUrl: url(raw.sourceUrl, 'Source link'),
    status: oneOf(raw.status, STATUSES, 'status'),
    supersededById: optionalText(raw.supersededById, 'supersededById'),
    dateAdded: isoDate(raw.dateAdded, 'dateAdded'),
    lastVerified: isoDate(raw.lastVerified, 'lastVerified'),
  };
}

export function parseShowcase(value: unknown): ShowcaseRecipe {
  const raw = object(value, 'showcase');
  return {
    id: text(raw.id, 'id'),
    title: text(raw.title, 'title'),
    summary: optionalText(raw.summary, 'summary') ?? '',
    domain: oneOf(raw.domain, DOMAINS, 'domain'),
    itemIds: textList(raw.itemIds, 'itemIds'),
    beforeState: optionalText(raw.beforeState, 'beforeState') ?? '',
    nowState: optionalText(raw.nowState, 'nowState') ?? '',
    timeSavedBadge: optionalText(raw.timeSavedBadge, 'timeSavedBadge') ?? '',
    workflowSteps: textList(raw.workflowSteps, 'workflowSteps'),
    proofNotes: optionalText(raw.proofNotes, 'proofNotes'),
    proofUrl: url(raw.proofUrl, 'Proof link'),
    createdAt: isoDate(raw.createdAt, 'createdAt'),
  };
}

export function parseList<T extends { id: string }>(value: unknown, field: string, parse: (v: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new ValidationError(`Not a CapabilityOS backup: "${field}" list is missing`);
  const seen = new Set<string>();
  return value.map((entry, index) => {
    let parsed: T;
    try {
      parsed = parse(entry);
    } catch (error) {
      if (error instanceof ValidationError) throw new ValidationError(`${field}[${index}]: ${error.message}`);
      throw error;
    }
    if (seen.has(parsed.id)) throw new ValidationError(`${field}[${index}]: duplicate id "${parsed.id}"`);
    seen.add(parsed.id);
    return parsed;
  });
}

export function parseDatabase(value: unknown): InventoryDatabase {
  const raw = object(value, 'backup');
  return {
    version: typeof raw.version === 'number' ? raw.version : 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    items: parseList(raw.items, 'items', parseItem),
    showcases: parseList(raw.showcases, 'showcases', parseShowcase),
  };
}
