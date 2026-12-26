import { Search, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Blueprint } from '../components/Blueprint';
import { ItemCard } from '../components/ItemCard';
import { TypeIcon, typeTint } from '../components/pills';
import { matcher, type StackBlueprint } from '../lib/matcher';
import { cn } from '../lib/meta';
import { useApp, type View } from '../state/AppContext';
import type { InventoryItem, ItemType } from '../types/inventory';

const INTENTS: { label: string; type: ItemType }[] = [
  { label: 'Build a 3D World / Game', type: 'world_3d' },
  { label: 'Generate Cinematic Video', type: 'video_gen' },
  { label: 'Run $0 Local Private AI', type: 'local_llm' },
  { label: 'Ship Code & Apps Fast', type: 'agent' },
  { label: 'Automate Daily Research', type: 'skill' },
  { label: 'Design Visuals & Assets', type: 'media_gen' },
];

function Rail({ title, view, items, empty }: { title: string; view: View; items: InventoryItem[]; empty: ReactNode }) {
  const { setView } = useApp();
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold">{title}</h2>
        <button type="button" className="rounded text-xs font-medium text-muted hover:text-fg" onClick={() => setView(view)}>
          See all
        </button>
      </div>
      {items.length > 0 ? (
        <div className="-mx-1 grid auto-cols-[minmax(250px,1fr)] grid-flow-col gap-3 overflow-x-auto px-1 pb-2">
          {items.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <p className="text-muted">{empty}</p>
      )}
    </section>
  );
}

export function FindMyStackView() {
  const { db, openDialog } = useApp();
  const [query, setQuery] = useState('');
  const [match, setMatch] = useState<{ query: string; blueprint: StackBlueprint | null } | null>(null);

  useEffect(() => {
    if (!query.trim()) {
      setMatch(null);
      return;
    }
    let stale = false;
    void matcher.match(query, db.items).then((blueprint) => {
      if (!stale) setMatch({ query, blueprint });
    });
    return () => {
      stale = true;
    };
  }, [query, db.items]);

  const active = db.items.filter((item) => item.status !== 'superseded');
  const recent = [...active].sort((a, b) => b.dateAdded.localeCompare(a.dateAdded)).slice(0, 4);
  const drivers = active
    .filter((item) => item.status === 'adopted')
    .sort((a, b) => b.pairsWith.length - a.pairsWith.length)
    .slice(0, 4);

  return (
    <div className="space-y-8">
      <section className="space-y-5 pt-2 sm:pt-6">
        <h1 className="text-center text-2xl font-bold sm:text-3xl">What do you want to create or solve today?</h1>
        <div className="relative mx-auto max-w-2xl">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            aria-label="What do you want to create or solve today?"
            placeholder="e.g. a product video"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full rounded-2xl border border-line bg-surface py-4 pl-11 pr-11 text-base outline-none transition-colors placeholder:text-zinc-500 focus:border-emerald-500"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted hover:text-fg"
              onClick={() => setQuery('')}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {INTENTS.map(({ label, type }) => (
            <button
              key={label}
              type="button"
              aria-pressed={query === label}
              onClick={() => setQuery(label)}
              style={query === label ? typeTint(type) : undefined}
              className={cn(
                'flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left font-medium leading-tight transition-colors',
                query !== label && 'border-line bg-surface hover:border-zinc-600',
              )}
            >
              <TypeIcon type={type} size={18} />
              {label}
            </button>
          ))}
        </div>
      </section>

      {match?.blueprint && <Blueprint key={match.query} blueprint={match.blueprint} query={match.query} />}
      {match && !match.blueprint && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line p-8 text-center">
          <p className="text-muted">Nothing in your inventory fits that yet. Try another word, or add a tool that does it.</p>
          <button type="button" className="btn-secondary" onClick={() => openDialog({ kind: 'item' })}>
            Quick Add
          </button>
        </div>
      )}

      <Rail title="Recent breakthroughs" view="radar" items={recent} empty="Tools you add will show up here." />
      <Rail title="Top adopted stack" view="inventory" items={drivers} empty="Mark a tool as Adopted to pin it here." />
    </div>
  );
}
