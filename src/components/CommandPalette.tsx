import { Plus, Search, Trophy } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { byRelevance, cn, TYPE_META } from '../lib/meta';
import { useOverlay } from '../lib/useOverlay';
import { useApp } from '../state/AppContext';
import { TypeIcon } from './pills';
import { NAV } from './Sidebar';

interface Entry {
  key: string;
  icon: ReactNode;
  title: string;
  hint: string;
  haystack: string;
  run: () => void;
}

export function CommandPalette() {
  const { db, closeDialog, openDialog, openItem, openShowcase, setView } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  useOverlay(ref, closeDialog);

  const entries = useMemo<Entry[]>(() => {
    const entry = (e: Omit<Entry, 'haystack'>, ...text: string[]): Entry => ({
      ...e,
      haystack: [e.title, e.hint, ...text].join(' ').toLowerCase(),
    });
    return [
      ...[...db.items].sort(byRelevance).map((item) =>
        entry(
          {
            key: item.id,
            icon: <TypeIcon type={item.type} size={16} />,
            title: item.name,
            hint: item.tagline,
            run: () => openItem(item.id),
          },
          TYPE_META[item.type].label,
          item.costLabel,
          item.status,
          ...item.domains,
          ...item.bestForIdeas,
        ),
      ),
      ...db.showcases.map((showcase) =>
        entry({
          key: showcase.id,
          icon: <Trophy size={16} className="text-muted" />,
          title: showcase.title,
          hint: 'Showcase',
          run: () => openShowcase(showcase.id),
        }),
      ),
      ...NAV.map(({ view, label, icon: Icon }) =>
        entry({
          key: view,
          icon: <Icon size={16} className="text-muted" />,
          title: label,
          hint: 'Go to view',
          run: () => setView(view),
        }),
      ),
      entry({
        key: 'add',
        icon: <Plus size={16} className="text-muted" />,
        title: 'Quick Add',
        hint: 'Log a new tool or skill',
        run: () => openDialog({ kind: 'item' }),
      }),
    ];
  }, [db, openDialog, openItem, openShowcase, setView]);

  const results = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const inTitle = (e: Entry) => Number(terms.every((term) => e.title.toLowerCase().includes(term)));
    return entries
      .filter((e) => terms.every((term) => e.haystack.includes(term)))
      .sort((a, b) => inTitle(b) - inTitle(a));
  }, [entries, query]);

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = (entry: Entry | undefined) => {
    if (!entry) return;
    closeDialog();
    entry.run();
  };

  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in items-start justify-center px-3 pt-[12vh]">
      <div className="absolute inset-0 bg-black/70" onClick={closeDialog} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        tabIndex={-1}
        className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl outline-none"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={16} className="shrink-0 text-muted" aria-hidden />
          <input
            data-autofocus
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-activedescendant={results[active] ? `palette-${results[active].key}` : undefined}
            aria-label="Search tools, skills and showcases"
            placeholder="Search tools, skills, showcases"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') setActive((i) => Math.min(i + 1, results.length - 1));
              else if (event.key === 'ArrowUp') setActive((i) => Math.max(i - 1, 0));
              else if (event.key === 'Enter') choose(results[active]);
              else return;
              event.preventDefault();
            }}
            className="w-full bg-transparent py-4 text-base outline-none placeholder:text-zinc-500"
          />
        </div>
        <ul ref={listRef} id="palette-results" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {results.map((entry, index) => (
            <li
              key={entry.key}
              id={`palette-${entry.key}`}
              role="option"
              aria-selected={index === active}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(entry)}
              className={cn('flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2', index === active && 'bg-elevated')}
            >
              {entry.icon}
              <span className="max-w-[55%] shrink-0 truncate font-medium">{entry.title}</span>
              <span className="min-w-0 truncate text-muted">{entry.hint}</span>
            </li>
          ))}
        </ul>
        {results.length === 0 && <p className="px-5 pb-5 pt-3 text-muted">Nothing matches “{query}”.</p>}
      </div>
    </div>
  );
}
