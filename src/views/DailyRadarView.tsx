import { useState } from 'react';
import { LineagePill, Segmented, TypePill, UnlockPill } from '../components/pills';
import { isFree } from '../lib/cost';
import { RADAR_GROUPS, radarGroup, shortDate } from '../lib/dates';
import { byRelevance, cn } from '../lib/meta';
import { useApp } from '../state/AppContext';
import type { InventoryItem } from '../types/inventory';

type Filter = 'all' | 'breakthroughs' | 'free_models';

const FILTERS = [
  { value: 'all', label: 'All Inventions' },
  { value: 'breakthroughs', label: 'Impossible Before' },
  { value: 'free_models', label: 'New Local/Free Models' },
] as const;

const isModel = (item: InventoryItem) => item.type !== 'skill' && item.type !== 'agent';

function Row({ item }: { item: InventoryItem }) {
  const { db, itemsById, openItem, markSuperseded } = useApp();
  const superseded = item.status === 'superseded';
  const replacement = item.supersededById ? itemsById.get(item.supersededById) : undefined;
  const replaces = db.items.filter((other) => other.supersededById === item.id);
  const lineage = superseded
    ? replacement ? `Replaced by ${replacement.name}` : 'Superseded'
    : replaces.length > 0 && `Replaces ${replaces.map((other) => other.name).join(', ')}`;

  return (
    <li
      className={cn(
        'group relative flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface px-4 py-3 transition-[border-color,opacity] hover:border-zinc-600 xl:flex-nowrap',
        superseded && 'opacity-60 hover:opacity-100',
      )}
    >
      <button
        type="button"
        aria-label={`Open ${item.name}`}
        className="absolute inset-0 rounded-xl"
        onClick={() => openItem(item.id)}
      />
      <time dateTime={item.dateAdded} className="w-12 shrink-0 text-xs text-muted">
        {shortDate(item.dateAdded)}
      </time>
      <span className="flex w-28 shrink-0">
        <TypePill type={item.type} />
      </span>
      <span className="flex min-w-0 flex-[1_1_18rem] flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
        <span className="truncate font-semibold sm:max-w-[60%] sm:shrink-0">{item.name}</span>
        <span className="line-clamp-2 min-w-0 text-muted sm:line-clamp-none sm:truncate">{item.unlockDelta.now || item.tagline}</span>
      </span>
      {!superseded && (
        <button
          type="button"
          onClick={() => void markSuperseded(item)}
          className="relative z-10 hidden shrink-0 rounded-md px-2 text-xs font-medium text-muted hover:text-fg group-focus-within:block group-hover:block [@media(hover:none)]:block"
        >
          Mark superseded
        </button>
      )}
      {lineage && (
        <span className="flex min-w-0 max-w-60">
          <LineagePill>{lineage}</LineagePill>
        </span>
      )}
      <span className="flex min-w-0 shrink-0">
        <UnlockPill unlock={item.unlockDelta} />
      </span>
    </li>
  );
}

export function DailyRadarView() {
  const { db } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const now = new Date();
  const items = db.items
    .filter((item) => filter !== 'breakthroughs' || item.unlockDelta.type === 'new_capability')
    .filter((item) => filter !== 'free_models' || (isModel(item) && isFree(item.costTier)))
    .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded) || byRelevance(a, b));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Daily Radar</h1>
        <Segmented label="Show" options={FILTERS} value={filter} onChange={setFilter} />
      </div>
      {items.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-muted">
          Nothing here yet. Press N to log something new.
        </p>
      )}
      {RADAR_GROUPS.map((group) => {
        const rows = items.filter((item) => radarGroup(item.dateAdded, now) === group);
        if (rows.length === 0) return null;
        return (
          <section key={group} aria-label={group} className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-[7rem_minmax(0,1fr)]">
            <h2 className="pt-3 text-base font-semibold">{group}</h2>
            <ul className="space-y-2 md:border-l md:border-line md:pl-5">
              {rows.map((item) => (
                <Row key={item.id} item={item} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
