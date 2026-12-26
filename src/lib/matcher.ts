import type { CostTier, DomainTag, InventoryItem, ItemType } from '../types/inventory';

export type StackSlot = 'primary' | 'agent' | 'skill';
export const STACK_SLOTS: readonly StackSlot[] = ['primary', 'agent', 'skill'];

export interface LocalSwap {
  slot: StackSlot;
  fromId: string;
  toId: string;
}

export interface StackBlueprint {
  slots: Record<StackSlot, InventoryItem | null>;
  /** Free replacements for any part of the stack that is not already $0 local. */
  swaps: LocalSwap[];
  domain: DomainTag;
}

/**
 * The tool whose before/now speaks for the whole stack: always the primary one the user asked for,
 * even when a supporting tool has a flashier time saving. Expects a non-empty stack in slot order.
 */
export const leadOf = (stack: InventoryItem[]): InventoryItem => stack[0]!;

/**
 * The only contract the UI depends on. It is async so an Ollama- or API-backed matcher can be
 * dropped in without touching a component. Resolves to null when nothing in the inventory fits.
 */
export interface StackMatcher {
  match(query: string, items: InventoryItem[]): Promise<StackBlueprint | null>;
}

const DOMAIN_KEYWORDS: Record<DomainTag, string> = {
  '3D & Game Dev':
    '3d game world unity unreal godot blender mesh level toon playable environment spatial vr ar prop character sculpt',
  'Video Generation':
    'video cinematic film movie clip trailer animation reel footage shot camera commercial ad ads youtube tiktok broll',
  'Coding & Apps':
    'code app software website web tool mvp saas program script api frontend backend bug refactor ship deploy extension dashboard',
  'Automation & Agents':
    'automate automation workflow schedule daily agent bot scrape browser monitor email inbox integration repetitive pipeline',
  'Visuals & Design':
    'design visual image logo art illustration texture asset poster brand ui icon thumbnail graphic mockup photo',
  'Audio & Voice': 'audio voice music song podcast sound speech narration voiceover soundtrack',
  'Research & Strategy':
    'research strategy market news competitor summary summarize report analyze analysis brief paper article study trend insight',
};

const DOMAIN_ENGINES: Record<DomainTag, ItemType[]> = {
  '3D & Game Dev': ['world_3d'],
  'Video Generation': ['video_gen'],
  'Coding & Apps': ['paid_model', 'local_llm'],
  'Automation & Agents': ['local_llm', 'paid_model'],
  'Visuals & Design': ['media_gen', 'world_3d'],
  'Audio & Voice': ['media_gen'],
  'Research & Strategy': ['paid_model', 'local_llm'],
};

const LOCAL_WORDS = new Set('local locally offline private privately privacy ollama selfhosted'.split(' '));
const FREE_WORDS = new Set('free zerocost cheap'.split(' '));

const STOPWORDS = new Set(
  ('a an and are as at be best build by can create do easy fast for from get have help how i idea in into is it its ' +
    'just let like make me my need new of on one or our run solve some something start that the them then this to ' +
    'turn up us use using want way we what when where which will with without work you your ai').split(' '),
);
// "fast" and "easy" say nothing about the job itself, but still help choose between equals.
const TIEBREAK_WORDS = new Set(['fast', 'easy']);

function stem(word: string): string {
  const base = word.replace(/ies$/, 'y');
  const stripped = base.replace(/(ing|ers|er|ed|es|s|e)$/, '');
  return stripped.length >= 3 ? stripped : base;
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\$0|zero[- ]cost/g, ' zerocost ')
    .replace(/self[- ]hosted/g, ' selfhosted ')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1);
}

const stems = (text: string) => new Set(words(text).map(stem));

const KEYWORD_STEMS = (Object.entries(DOMAIN_KEYWORDS) as [DomainTag, string][]).map(
  ([domain, list]) => [domain, stems(list)] as const,
);

interface Intent {
  terms: string[];
  tiebreakers: string[];
  /** How many query words point at each domain. */
  domains: Map<DomainTag, number>;
  budget: 'any' | 'free' | 'local';
}

export function readIntent(query: string): Intent {
  const all = [...new Set(words(query))];
  const budget = all.some((w) => LOCAL_WORDS.has(w)) ? 'local' : all.some((w) => FREE_WORDS.has(w)) ? 'free' : 'any';
  const terms = [
    ...new Set(all.filter((w) => !STOPWORDS.has(w) && !LOCAL_WORDS.has(w) && !FREE_WORDS.has(w)).map(stem)),
  ];
  const domains = new Map<DomainTag, number>();
  for (const [domain, keywords] of KEYWORD_STEMS) {
    const hits = terms.filter((term) => keywords.has(term)).length;
    if (hits > 0) domains.set(domain, hits);
  }
  return { terms, tiebreakers: all.filter((w) => TIEBREAK_WORDS.has(w)).map(stem), domains, budget };
}

const TEXT_WEIGHTS: [weight: number, read: (item: InventoryItem) => string][] = [
  [5, (item) => item.name],
  [3, (item) => item.tagline],
  [3, (item) => item.bestForIdeas.join(' ')],
  [1.5, (item) => `${item.unlockDelta.badgeText} ${item.unlockDelta.before} ${item.unlockDelta.now}`],
];

/** Domain words are already scored by domainScore; counted again in full they drown out everything else. */
const isDomainTerm = (term: string) => KEYWORD_STEMS.some(([, keywords]) => keywords.has(term));

function textScore(item: InventoryItem, terms: string[]): number {
  let score = 0;
  for (const [fieldWeight, read] of TEXT_WEIGHTS) {
    const field = [...stems(read(item))];
    for (const term of terms) {
      const weight = isDomainTerm(term) ? fieldWeight / 4 : fieldWeight;
      if (field.includes(term)) score += weight;
      // Half credit for unfinished words, so results settle while the user is still typing.
      else if (term.length >= 4 && field.some((word) => word.startsWith(term))) score += weight / 2;
    }
  }
  return score;
}

function domainScore(item: InventoryItem, intent: Intent): number {
  let score = 0;
  for (const [domain, hits] of intent.domains) {
    const position = item.domains.indexOf(domain);
    if (position === 0) score += 4 * hits;
    else if (position > 0) score += 2.5 * hits;
  }
  return score;
}

const fitsBudget = (tier: CostTier, budget: Intent['budget']) =>
  budget === 'any' ||
  tier === 'free_local' ||
  (budget === 'free' && (tier === 'free_cloud' || tier === 'freemium'));

function slotOf(type: ItemType): StackSlot {
  return type === 'agent' || type === 'skill' ? type : 'primary';
}

/** Items that can stand in for each other: any LLM for any LLM, otherwise the same type. */
const roleOf = (type: ItemType) => (type === 'paid_model' || type === 'local_llm' ? 'llm' : type);

const linked = (a: InventoryItem, b: InventoryItem) => a.pairsWith.includes(b.id) || b.pairsWith.includes(a.id);

/** Between tools that fit about equally well, a proven daily driver beats one still being tried out. */
const STATUS_BONUS: Record<InventoryItem['status'], number> = { adopted: 3, testing: 1, watching: 0, superseded: 0 };
const MIN_RELEVANCE = 2.5;

export class OfflineMatcher implements StackMatcher {
  async match(query: string, items: InventoryItem[]): Promise<StackBlueprint | null> {
    const intent = readIntent(query);
    if (intent.terms.length === 0 && intent.budget === 'any') return null;

    const active = items.filter((item) => item.status !== 'superseded');
    const relevance = new Map<string, number>();
    for (const item of active) {
      let score = textScore(item, intent.terms) + domainScore(item, intent);
      // "Run private local AI" names no domain: fitting the budget is itself the request.
      if (intent.domains.size === 0 && intent.budget !== 'any' && fitsBudget(item.costTier, intent.budget)) score += 3;
      relevance.set(item.id, score);
    }
    const relevanceOf = (item: InventoryItem) => relevance.get(item.id) ?? 0;

    const pick = (slot: StackSlot, chosen: InventoryItem[], bonus: (item: InventoryItem) => number) => {
      const candidates = active
        .filter((item) => slotOf(item.type) === slot && fitsBudget(item.costTier, intent.budget))
        .filter((item) => relevanceOf(item) >= MIN_RELEVANCE || chosen.some((other) => linked(item, other)))
        .map((item) => ({
          item,
          score:
            relevanceOf(item) +
            bonus(item) +
            textScore(item, intent.tiebreakers) / 2 +
            STATUS_BONUS[item.status] +
            chosen.filter((other) => linked(item, other)).length * 4,
        }))
        // Name as the final tiebreak keeps results identical for identical input.
        .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
      return candidates[0]?.item ?? null;
    };

    const engineBonus = (item: InventoryItem) => {
      let bonus = 0;
      for (const [domain, hits] of intent.domains) {
        const rank = DOMAIN_ENGINES[domain].indexOf(item.type);
        if (rank >= 0) bonus += (rank === 0 ? 3 : 2.5) * hits;
      }
      if (intent.domains.size === 0 && intent.budget !== 'any' && item.type === 'local_llm') bonus += 4;
      const hasRelevantPartner = active.some(
        (other) => slotOf(other.type) !== 'primary' && linked(item, other) && relevanceOf(other) >= MIN_RELEVANCE,
      );
      return bonus + (hasRelevantPartner ? 1 : 0);
    };

    let primary = pick('primary', [], engineBonus);
    const agent = pick('agent', primary ? [primary] : [], () => 0);
    const skill = pick('skill', [primary, agent].filter((item) => item !== null), () => 0);
    // Only a skill or agent matched by name: complete the stack from what it pairs with.
    primary ??= pick('primary', [skill, agent].filter((item) => item !== null), engineBonus);

    const slots = { primary, agent, skill };
    const stack = STACK_SLOTS.map((slot) => slots[slot]).filter((item) => item !== null);
    const lead = stack[0];
    if (!lead) return null;

    const swaps: LocalSwap[] = [];
    for (const slot of STACK_SLOTS) {
      const from = slots[slot];
      if (!from || from.costTier === 'free_local') continue;
      const to = this.findLocalSwap(from, active, intent, relevanceOf, stack);
      if (to) swaps.push({ slot, fromId: from.id, toId: to.id });
    }

    const topDomain = [...intent.domains].sort((a, b) => b[1] - a[1])[0]?.[0];
    return { slots, swaps, domain: topDomain ?? lead.domains[0]! };
  }

  private findLocalSwap(
    from: InventoryItem,
    active: InventoryItem[],
    intent: Intent,
    relevanceOf: (item: InventoryItem) => number,
    stack: InventoryItem[],
  ): InventoryItem | null {
    // The swap must cover the job the original was chosen for, not merely share some other tag.
    const asked = from.domains.filter((domain) => intent.domains.has(domain));
    const required = intent.domains.size > 0 ? asked : from.domains;
    const candidates = active
      .filter(
        (item) =>
          item.costTier === 'free_local' &&
          roleOf(item.type) === roleOf(from.type) &&
          !stack.includes(item) &&
          item.domains.some((domain) => required.includes(domain)),
      )
      .sort((a, b) => relevanceOf(b) - relevanceOf(a) || a.name.localeCompare(b.name));
    return candidates[0] ?? null;
  }
}

export const matcher: StackMatcher = new OfflineMatcher();
