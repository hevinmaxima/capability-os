import { describe, expect, it } from 'vitest';
import { createSeed } from '../server/seed';
import { leadOf, matcher, STACK_SLOTS } from '../src/lib/matcher';
import type { InventoryItem } from '../src/types/inventory';

const { items } = createSeed(new Date('2026-06-15T12:00:00'));

async function stackFor(query: string, inventory: InventoryItem[] = items) {
  const result = await matcher.match(query, inventory);
  return result && {
    ids: [result.slots.primary?.id, result.slots.agent?.id, result.slots.skill?.id],
    swaps: result.swaps.map((swap) => [swap.fromId, swap.toId]),
    domain: result.domain,
  };
}

describe('quick intent chips against the starter inventory', () => {
  it('builds a 3D stack', async () => {
    expect(await stackFor('Build a 3D World / Game')).toMatchObject({
      ids: ['marble', 'claude-code', 'skill-unity-toon'],
      swaps: [['marble', 'hunyuan3d']],
      domain: '3D & Game Dev',
    });
  });
  it('builds a video stack and never recommends the superseded tool', async () => {
    expect((await stackFor('Generate Cinematic Video'))?.ids).toEqual(['wan-2-2', 'n8n', 'skill-shot-list']);
  });
  it('builds an entirely local stack when asked for $0 local', async () => {
    const result = await matcher.match('Run $0 Local Private AI', items);
    const stack = Object.values(result!.slots);
    expect(stack.every((item) => item?.costTier === 'free_local')).toBe(true);
    expect(result!.slots.primary?.type).toBe('local_llm');
    expect(result!.swaps).toEqual([]);
  });
  it('builds a coding stack with a local model swap', async () => {
    const stack = await stackFor('Ship Code & Apps Fast');
    expect(stack?.ids).toEqual(['claude-sonnet', 'claude-code', 'skill-idea-to-mvp']);
    expect(stack?.swaps).toContainEqual(['claude-sonnet', 'qwen3-coder']);
  });
  it('builds a research automation stack', async () => {
    expect((await stackFor('Automate Daily Research'))?.ids).toEqual(['gemma-3-4b', 'n8n', 'skill-local-research']);
  });
  it('builds a visuals stack', async () => {
    expect(await stackFor('Design Visuals & Assets')).toMatchObject({
      ids: ['hunyuan3d', 'claude-code', 'skill-unity-toon'],
      domain: 'Visuals & Design',
    });
  });
});

describe('leverage summary lead', () => {
  const leadFor = async (query: string, inventory = items) => {
    const { slots } = (await matcher.match(query, inventory))!;
    return leadOf(STACK_SLOTS.map((slot) => slots[slot]).filter((item) => item !== null)).id;
  };
  it('is the primary tool even when a supporting tool has a time saving', async () => {
    expect(await leadFor('Generate Cinematic Video')).toBe('wan-2-2');
    expect(await leadFor('Build a 3D World / Game')).toBe('marble');
  });
  it('falls back to the next part when there is no primary', async () => {
    const agent = { ...items.find((i) => i.id === 'claude-code')!, pairsWith: [] };
    expect(await leadFor('write code', [agent])).toBe('claude-code');
  });
});

describe('free-typed queries', () => {
  it('returns null when nothing fits', async () => {
    expect(await stackFor('')).toBeNull();
    expect(await stackFor('i want to make something')).toBeNull();
    expect(await stackFor('qwzxv')).toBeNull();
  });
  it('honours "free" and "local" as hard limits', async () => {
    const free = await matcher.match('free app builder', items);
    for (const item of Object.values(free!.slots)) expect(['paid_sub', 'pay_per_api']).not.toContain(item?.costTier);
    const local = await matcher.match('offline 3d game', items);
    expect(local?.slots.primary?.id).toBe('hunyuan3d');
  });
  it('finds a stack from an item name alone', async () => {
    expect((await stackFor('hunyuan3d'))?.ids[0]).toBe('hunyuan3d');
  });
  it('completes a stack from pairings when only a skill matches', async () => {
    const skill = { ...items.find((i) => i.id === 'skill-shot-list')!, name: 'Zebra method', pairsWith: ['wan-2-2'] };
    const model = { ...items.find((i) => i.id === 'wan-2-2')!, pairsWith: ['skill-shot-list'] };
    expect((await stackFor('zebra', [skill, model]))?.ids).toEqual(['wan-2-2', undefined, 'skill-shot-list']);
  });
  it('does not offer a swap that cannot do the requested job', async () => {
    const stack = await stackFor('refactor my code');
    expect(stack?.swaps.map(([from]) => from)).not.toContain('claude-code');
  });
  it('prefers an adopted tool over an equally suitable one still being tested', async () => {
    const base = items.find((i) => i.id === 'claude-sonnet')!;
    const testing = { ...base, id: 'a', name: 'Alpha', status: 'testing' as const, pairsWith: [] };
    const adopted = { ...base, id: 'b', name: 'Beta', status: 'adopted' as const, pairsWith: [] };
    expect((await stackFor('write code', [testing, adopted]))?.ids[0]).toBe('b');
  });
  it('does not change its answer with inventory order', async () => {
    expect(await stackFor('build a web app', [...items].reverse())).toEqual(await stackFor('build a web app'));
  });
});
