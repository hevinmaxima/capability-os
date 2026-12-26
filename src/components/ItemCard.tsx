import { cn } from '../lib/meta';
import { useApp } from '../state/AppContext';
import type { InventoryItem } from '../types/inventory';
import { CostPill, DomainPill, LineagePill, StatusDot, TypePill, UnlockPill } from './pills';

export function CompareCheckbox({ item, label = true }: { item: InventoryItem; label?: boolean }) {
  const { compareIds, toggleCompare } = useApp();
  return (
    <label className="relative z-10 flex cursor-pointer items-center gap-1.5 text-xs text-muted hover:text-fg">
      <input
        type="checkbox"
        aria-label={`Compare ${item.name}`}
        checked={compareIds.includes(item.id)}
        onChange={() => toggleCompare(item.id)}
        className="h-3.5 w-3.5 accent-emerald-500"
      />
      {label && 'Compare'}
    </label>
  );
}

/**
 * The 2-second glance. At rest a card shows only type, cost, status, name, one line, the unlock and
 * up to two domains. Pairing count and Compare take over the footer on hover or keyboard focus.
 */
export function ItemCard({ item }: { item: InventoryItem }) {
  const { openItem, itemsById, compareIds } = useApp();
  const superseded = item.status === 'superseded';
  const replacement = item.supersededById && itemsById.get(item.supersededById);
  const checked = compareIds.includes(item.id);

  return (
    <article
      data-item={item.id}
      className={cn(
        'group relative flex min-w-0 flex-col gap-3 rounded-xl border bg-surface p-4 transition-[border-color,opacity]',
        checked ? 'border-emerald-500/60' : 'border-line hover:border-zinc-600',
        superseded && 'opacity-60 hover:opacity-100',
      )}
    >
      <button
        type="button"
        className="absolute inset-0 rounded-xl"
        aria-label={`Open ${item.name}`}
        title={item.tagline}
        onClick={() => openItem(item.id)}
      />
      <div className="flex items-center justify-between gap-2">
        <TypePill type={item.type} />
        <div className="flex items-center gap-2">
          <CostPill item={item} />
          <StatusDot status={item.status} />
        </div>
      </div>
      <div className="min-w-0">
        <h3 className="truncate text-base font-bold leading-6">{item.name}</h3>
        <p className="truncate text-muted">{item.tagline}</p>
      </div>
      <div className="flex min-w-0">
        {superseded ? (
          <LineagePill>{replacement ? `Replaced by ${replacement.name}` : 'Superseded'}</LineagePill>
        ) : (
          <UnlockPill unlock={item.unlockDelta} />
        )}
      </div>
      <div className="relative h-5">
        <div
          className={cn(
            'flex gap-1.5 transition-opacity',
            checked ? 'opacity-0' : 'group-focus-within:opacity-0 group-hover:opacity-0 [@media(hover:none)]:opacity-0',
          )}
        >
          {item.domains.slice(0, 2).map((domain) => (
            <DomainPill key={domain} domain={domain} />
          ))}
        </div>
        <div
          className={cn(
            'pointer-events-none absolute inset-0 flex items-center justify-between text-xs text-muted transition-opacity',
            checked
              ? 'opacity-100'
              : 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
          )}
        >
          <span>{item.pairsWith.length > 0 ? `Pairs with ${item.pairsWith.length}` : 'No pairings yet'}</span>
          <span className="pointer-events-auto">
            <CompareCheckbox item={item} />
          </span>
        </div>
      </div>
    </article>
  );
}
