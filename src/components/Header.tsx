import { Plus, Search } from 'lucide-react';
import { useApp } from '../state/AppContext';

const isMac = /mac/i.test(navigator.userAgent);

export function Header() {
  const { openDialog } = useApp();
  return (
    <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-8">
      <button
        type="button"
        onClick={() => openDialog({ kind: 'palette' })}
        className="flex min-w-0 max-w-md flex-1 items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-muted transition-colors hover:border-zinc-600"
      >
        <Search size={15} aria-hidden />
        <span className="truncate">Search tools, skills, showcases</span>
        <kbd className="ml-auto hidden whitespace-nowrap font-sans text-xs sm:inline">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <button type="button" className="btn-primary" title="Shortcut: N" onClick={() => openDialog({ kind: 'item' })}>
        <Plus size={16} aria-hidden />
        Quick Add
      </button>
    </header>
  );
}
