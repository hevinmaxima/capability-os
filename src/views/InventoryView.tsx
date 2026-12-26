import { useState } from 'react';
import { CompareCheckbox, ItemCard } from '../components/ItemCard';
import { CostPill, DomainPill, LineagePill, Segmented, TogglePill, TypePill, UnlockPill } from '../components/pills';
import { isFree } from '../lib/cost';
import { byRelevance, cn, DOMAIN_META, DOMAINS, ITEM_TYPES, STATUS_META, TYPE_META } from '../lib/meta';
import { useApp } from '../state/AppContext';
import type { InventoryItem, ItemStatus, ItemType } from '../types/inventory';

type Layout = 'domain' | 'type' | 'flat' | 'table';
type Cost = 'all' | 'free' | 'paid';

const LAYOUTS = [
  { value: 'domain', label: 'By Domain' },
  { value: 'type', label: 'By Type' },
  { value: 'flat', label: 'Flat Grid' },
  { value: 'table', label: 'Compact Table' },
] as const;
const COSTS = [
  { value: 'all', label: 'All' },
  { value: 'free', label: '$0 Local & Free' },
  { value: 'paid', label: 'Paid' },
] as const;
const STATUS_FILTERS: ItemStatus[] = ['adopted', 'testing', 'watching'];
const TYPE_GROUPS: { label: string; types: ItemType[] }[] = [
  { label: 'Skills', types: ['skill'] },
  { label: 'Paid Models', types: ['paid_model'] },
  { label: 'Free Local LLMs', types: ['local_llm'] },
  { label: 'Agents', types: ['agent'] },
  { label: 'Generators', types: ['video_gen', 'world_3d', 'media_gen'] },
];

const toggle = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((other) => other !== value) : [...list, value];

function groupItems(items: InventoryItem[], layout: 'domain' | 'type') {
  // An item with several domains is listed under each one, so it is found wherever you look.
  const groups =
    layout === 'domain'
      ? DOMAINS.map((d) => ({ label: DOMAIN_META[d].short, items: items.filter((item) => item.domains.includes(d)) }))
      : TYPE_GROUPS.map((g) => ({ label: g.label, items: items.filter((item) => g.types.includes(item.type)) }));
  return groups.filter((group) => group.items.length > 0);
}

function Grid({ items }: { items: InventoryItem[] }) {
  return (
    <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))]">
      {items.map((item) => (
        <ItemCard key={item.id} item={item} />
      ))}
    </div>
  );
}

function Table({ items }: { items: InventoryItem[] }) {
  const { openItem, itemsById } = useApp();
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[860px] text-left">
        <thead className="bg-surface text-xs text-muted">
          <tr>
            <th className="w-10 py-2.5 pl-4" aria-label="Compare" />
            {['Name', 'Type', 'Cost', 'Unlock', 'Domains', 'Status'].map((heading) => (
              <th key={heading} scope="col" className="px-3 py-2.5 font-medium">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const superseded = item.status === 'superseded';
            const replacement = item.supersededById && itemsById.get(item.supersededById);
            return (
              <tr
                key={item.id}
                onClick={() => openItem(item.id)}
                className={cn('cursor-pointer border-t border-line hover:bg-surface', superseded && 'opacity-60')}
              >
                <td className="pl-4" onClick={(event) => event.stopPropagation()}>
                  <CompareCheckbox item={item} label={false} />
                </td>
                <td className="px-3 py-2">
                  <button type="button" className="rounded text-left font-semibold" title={item.tagline}>
                    {item.name}
                  </button>
                </td>
                <td className="px-3 py-2">
                  <TypePill type={item.type} />
                </td>
                <td className="px-3 py-2">
                  <CostPill item={item} />
                </td>
                <td className="px-3 py-2">
                  {superseded ? (
                    <LineagePill>{replacement ? `Replaced by ${replacement.name}` : 'Superseded'}</LineagePill>
                  ) : (
                    <UnlockPill unlock={item.unlockDelta} />
                  )}
                </td>
                <td className="px-3 py-2">
                  <div className="flex gap-1.5">
                    {item.domains.slice(0, 2).map((domain) => (
                      <DomainPill key={domain} domain={domain} />
                    ))}
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">
                  <span
                    className="mr-2 inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: STATUS_META[item.status].dot }}
                  />
                  {STATUS_META[item.status].label}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function InventoryView() {
  const { db } = useApp();
  const [layout, setLayout] = useState<Layout>('domain');
  const [types, setTypes] = useState<ItemType[]>([]);
  const [cost, setCost] = useState<Cost>('all');
  const [statuses, setStatuses] = useState<ItemStatus[]>([]);
  const [breakthroughsOnly, setBreakthroughsOnly] = useState(false);

  const items = db.items
    .filter((item) => types.length === 0 || types.includes(item.type))
    .filter((item) => cost === 'all' || isFree(item.costTier) === (cost === 'free'))
    .filter((item) => statuses.length === 0 || statuses.includes(item.status))
    .filter((item) => !breakthroughsOnly || item.unlockDelta.type === 'new_capability')
    .sort(byRelevance);
  const filtered = types.length > 0 || cost !== 'all' || statuses.length > 0 || breakthroughsOnly;
  const clear = () => {
    setTypes([]);
    setCost('all');
    setStatuses([]);
    setBreakthroughsOnly(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">
          Inventory <span className="ml-1 text-base font-normal text-muted">{items.length}</span>
        </h1>
        <Segmented label="Group by" options={LAYOUTS} value={layout} onChange={setLayout} />
      </div>

      <div role="group" aria-label="Filters" className="filter-bar flex flex-wrap items-center gap-1.5 xl:gap-1">
        {ITEM_TYPES.map((type) => (
          <TogglePill key={type} type={type} selected={types.includes(type)} onClick={() => setTypes(toggle(types, type))}>
            {TYPE_META[type].short}
          </TogglePill>
        ))}
        <span className="hidden h-5 w-px shrink-0 bg-line xl:block" />
        <Segmented label="Cost" options={COSTS} value={cost} onChange={setCost} />
        <span className="hidden h-5 w-px shrink-0 bg-line xl:block" />
        {STATUS_FILTERS.map((status) => (
          <TogglePill
            key={status}
            selected={statuses.includes(status)}
            onClick={() => setStatuses(toggle(statuses, status))}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_META[status].dot }} />
            {STATUS_META[status].label}
          </TogglePill>
        ))}
        <span className="hidden h-5 w-px shrink-0 bg-line xl:block" />
        <TogglePill selected={breakthroughsOnly} onClick={() => setBreakthroughsOnly(!breakthroughsOnly)}>
          <span aria-hidden>✨</span> Impossible Before Only
        </TogglePill>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line p-10 text-center">
          <p className="text-muted">
            {filtered ? 'No items match these filters.' : 'Your inventory is empty. Press N to add your first tool.'}
          </p>
          {filtered && (
            <button type="button" className="btn-secondary" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
      ) : layout === 'table' ? (
        <Table items={items} />
      ) : layout === 'flat' ? (
        <Grid items={items} />
      ) : (
        groupItems(items, layout).map((group) => (
          <section key={group.label} className="space-y-3 pb-3">
            <h2 className="text-base font-semibold">
              {group.label} <span className="ml-1 text-sm font-normal text-muted">{group.items.length}</span>
            </h2>
            <Grid items={group.items} />
          </section>
        ))
      )}
    </div>
  );
}
