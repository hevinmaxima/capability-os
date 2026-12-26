import { cn, DOMAIN_META, STATUS_META, TYPE_META, UNLOCK_META, unlockText } from '../lib/meta';
import { isFree } from '../lib/cost';
import type { DomainTag, InventoryItem, ItemStatus, ItemType } from '../types/inventory';

const PILL = 'inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium';

export const typeTint = (type: ItemType) => {
  const { hex, text } = TYPE_META[type];
  return { color: text, backgroundColor: `${hex}1F`, borderColor: `${hex}59` };
};

export function TypeIcon({ type, size = 14 }: { type: ItemType; size?: number }) {
  const { icon: Icon, hex } = TYPE_META[type];
  return <Icon size={size} color={hex} aria-hidden className="shrink-0" />;
}

export function TypePill({ type }: { type: ItemType }) {
  return (
    <span className={PILL} style={typeTint(type)}>
      <TypeIcon type={type} size={12} />
      {TYPE_META[type].label}
    </span>
  );
}

export function CostPill({ item }: { item: Pick<InventoryItem, 'costTier' | 'costLabel'> }) {
  return (
    <span
      className={cn(PILL, isFree(item.costTier) ? 'border-line bg-elevated text-fg' : 'border-line text-muted')}
    >
      {item.costLabel}
    </span>
  );
}

export function StatusDot({ status }: { status: ItemStatus }) {
  const { label, dot } = STATUS_META[status];
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="relative z-10 h-2 w-2 shrink-0 rounded-full"
      style={{ backgroundColor: dot }}
    />
  );
}

export function UnlockPill({ unlock }: { unlock: InventoryItem['unlockDelta'] }) {
  const meta = UNLOCK_META[unlock.type];
  return (
    <span className={cn(PILL, meta.className)}>
      <span aria-hidden>{meta.symbol}</span>
      <span className="truncate">{unlockText(unlock)}</span>
    </span>
  );
}

export function LineagePill({ children }: { children: string }) {
  return (
    <span className={cn(PILL, 'min-w-0 shrink border-line bg-elevated text-muted')}>
      <span className="truncate">{children}</span>
    </span>
  );
}

export function DomainPill({ domain }: { domain: DomainTag }) {
  return (
    <span title={domain} className="shrink-0 whitespace-nowrap rounded-md bg-elevated px-1.5 py-0.5 text-xs text-muted">
      {DOMAIN_META[domain].short}
    </span>
  );
}

/** A clickable tool reference, coloured by type. Used for stacks everywhere. */
export function ItemChip({ item, onClick }: { item: InventoryItem; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={typeTint(item.type)}
      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:brightness-125"
    >
      <TypeIcon type={item.type} size={13} />
      <span className="truncate">{item.name}</span>
    </button>
  );
}

/** A selectable pill, used in filters and forms. */
export function TogglePill({
  selected,
  onClick,
  type,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  type?: ItemType;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      style={selected && type ? typeTint(type) : undefined}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-1 text-xs font-medium transition-colors',
        selected ? !type && 'border-zinc-400 bg-elevated text-fg' : 'border-line text-muted hover:border-zinc-600 hover:text-fg',
      )}
    >
      {type && <TypeIcon type={type} size={12} />}
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-lg border border-line bg-surface p-0.5 sm:shrink-0 sm:flex-nowrap">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
            option.value === value ? 'bg-elevated text-fg' : 'text-muted hover:text-fg',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
