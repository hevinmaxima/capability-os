import { ArrowRight, Leaf, Plus, Trophy, Undo2 } from 'lucide-react';
import { Fragment, useState } from 'react';
import { isFree } from '../lib/cost';
import { leadOf, STACK_SLOTS, type StackBlueprint, type StackSlot } from '../lib/matcher';
import { unlockText } from '../lib/meta';
import { useApp } from '../state/AppContext';
import type { InventoryItem } from '../types/inventory';
import { ItemCard } from './ItemCard';
import { TypeIcon } from './pills';

const SLOT_LABELS: Record<StackSlot, string> = {
  primary: 'Primary model or engine',
  agent: 'Agent or runner',
  skill: 'Reusable skill',
};

function totalCost(stack: InventoryItem[]): { label: string; note: string; free: boolean } {
  const paid = stack.filter((item) => !isFree(item.costTier)).length;
  if (paid > 0) return { label: 'Paid', note: `${paid} of ${stack.length} tools cost money`, free: false };
  if (stack.every((item) => item.costTier === 'free_local')) {
    return { label: '$0 Local', note: 'Runs on your machine', free: true };
  }
  return { label: '$0 to start', note: 'Uses free tiers', free: true };
}

/** Mount with a key per query so swaps reset whenever a new stack is suggested. */
export function Blueprint({ blueprint, query }: { blueprint: StackBlueprint; query: string }) {
  const { itemsById, openDialog } = useApp();
  const [swapped, setSwapped] = useState<StackSlot[]>([]);

  const slotItem = (slot: StackSlot): InventoryItem | null => {
    const swap = swapped.includes(slot) && blueprint.swaps.find((s) => s.slot === slot);
    return (swap && itemsById.get(swap.toId)) || blueprint.slots[slot];
  };
  const stack = STACK_SLOTS.map(slotItem).filter((item) => item !== null);
  const cost = totalCost(stack);
  const lead = leadOf(stack);

  const saveAsShowcase = () =>
    openDialog({
      kind: 'showcase',
      draft: {
        title: query.trim(),
        domain: blueprint.domain,
        itemIds: stack.map((item) => item.id),
        beforeState: lead.unlockDelta.before,
        nowState: lead.unlockDelta.now,
        timeSavedBadge: lead.unlockDelta.type === 'time_compression' ? lead.unlockDelta.badgeText : '',
        workflowSteps: stack.map((item) => `${item.name}: ${item.tagline}`),
      },
    });

  return (
    <section aria-label="Your stack" className="animate-rise space-y-3 rounded-2xl border border-line bg-surface/40 p-4 sm:p-5">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
        {STACK_SLOTS.map((slot, index) => {
          const item = slotItem(slot);
          return (
            <Fragment key={slot}>
              {index > 0 && (
                <div className="flex items-center justify-center pt-0 text-zinc-500 lg:pt-6" aria-hidden>
                  <ArrowRight size={20} className="rotate-90 lg:rotate-0" />
                </div>
              )}
              <div className="flex min-w-0 flex-col gap-2">
                <div className="label">{SLOT_LABELS[slot]}</div>
                {item ? (
                  <ItemCard item={item} />
                ) : (
                  <button
                    type="button"
                    onClick={() => openDialog({ kind: 'item' })}
                    className="flex min-h-28 flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line p-4 text-muted hover:border-zinc-600 hover:text-fg"
                  >
                    <Plus size={18} aria-hidden />
                    None fits yet. Add one
                  </button>
                )}
              </div>
            </Fragment>
          );
        })}
      </div>

      {blueprint.swaps.map((swap) => {
        const from = itemsById.get(swap.fromId);
        const to = itemsById.get(swap.toId);
        if (!from || !to) return null;
        const active = swapped.includes(swap.slot);
        return (
          <div
            key={swap.slot}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-cyan-500/30 bg-cyan-500/[0.06] py-2 pl-4 pr-2"
          >
            <Leaf size={15} className="shrink-0 text-cyan-300" aria-hidden />
            <span className="font-semibold text-cyan-200">$0 Local swap</span>
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate text-muted">{from.name}</span>
              <ArrowRight size={13} className="shrink-0 text-muted" aria-hidden />
              <TypeIcon type={to.type} />
              <span className="truncate font-medium">{to.name}</span>
            </span>
            <button
              type="button"
              className="btn-secondary py-1.5 text-xs"
              onClick={() =>
                setSwapped(active ? swapped.filter((slot) => slot !== swap.slot) : [...swapped, swap.slot])
              }
            >
              {active ? (
                <>
                  <Undo2 size={13} aria-hidden /> Switch back
                </>
              ) : (
                'Use free version'
              )}
            </button>
          </div>
        );
      })}

      <div
        data-testid="leverage"
        className="flex flex-col gap-4 rounded-xl border border-line bg-elevated p-4 lg:flex-row lg:items-center"
      >
        <div className="shrink-0 lg:w-44">
          <div className={cost.free ? 'text-lg font-bold text-emerald-300' : 'text-lg font-bold'}>{cost.label}</div>
          <div className="text-xs text-muted">{cost.note}</div>
        </div>
        <div className="min-w-0 flex-1 lg:border-l lg:border-line lg:pl-4">
          <div className="text-lg font-bold text-emerald-300">{unlockText(lead.unlockDelta)}</div>
          <div className="text-xs text-muted">
            <span className="text-rose-300/80">Before:</span> {lead.unlockDelta.before || 'Not recorded'}
          </div>
          <div className="text-xs text-fg">
            <span className="text-emerald-300">Now:</span> {lead.unlockDelta.now || 'Not recorded'}
          </div>
        </div>
        <button type="button" className="btn-primary" onClick={saveAsShowcase}>
          <Trophy size={15} aria-hidden /> Save as Showcase Recipe
        </button>
      </div>
    </section>
  );
}
