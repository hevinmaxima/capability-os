import { useEffect } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { CompareModal, CompareTray } from './components/Compare';
import { Header } from './components/Header';
import { ItemDrawer } from './components/ItemDrawer';
import { QuickAddModal } from './components/QuickAddModal';
import { ShowcaseModal } from './components/ShowcaseModal';
import { Sidebar } from './components/Sidebar';
import { SourcesDrawer } from './components/SourcesDrawer';
import { Toasts } from './components/Toasts';
import { useApp, VIEWS, type View } from './state/AppContext';
import { DailyRadarView } from './views/DailyRadarView';
import { FindMyStackView } from './views/FindMyStackView';
import { InventoryView } from './views/InventoryView';
import { ShowcaseView } from './views/ShowcaseView';

const VIEW_COMPONENTS: Record<View, () => JSX.Element> = {
  stack: FindMyStackView,
  inventory: InventoryView,
  radar: DailyRadarView,
  showcase: ShowcaseView,
};

function useShortcuts() {
  const { dialog, openDialog } = useApp();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (dialog) return;
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === 'k') {
        event.preventDefault();
        openDialog({ kind: 'palette' });
        return;
      }
      const target = event.target as HTMLElement;
      const typing = target.closest('input:not([type=checkbox]), textarea, select, [contenteditable]');
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (key === '/') {
        event.preventDefault();
        openDialog({ kind: 'palette' });
      } else if (key === 'n') {
        event.preventDefault();
        openDialog({ kind: 'item' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, openDialog]);
}

export default function App() {
  const { view, dialog, trail } = useApp();
  useShortcuts();
  return (
    <div className="flex h-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        {/* Views stay mounted so switching never loses a query, a filter or a scroll position. */}
        {VIEWS.map((name) => {
          const Component = VIEW_COMPONENTS[name];
          return (
            <main key={name} hidden={name !== view} className="min-h-0 flex-1 overflow-y-auto px-4 pb-24 pt-6 sm:px-8">
              <div className="mx-auto max-w-[1360px]">
                <Component />
              </div>
            </main>
          );
        })}
      </div>
      <CompareTray />
      {trail.length > 0 && <ItemDrawer />}
      {dialog?.kind === 'palette' && <CommandPalette />}
      {dialog?.kind === 'item' && <QuickAddModal editId={dialog.editId} signalId={dialog.signalId} />}
      {dialog?.kind === 'sources' && <SourcesDrawer />}
      {dialog?.kind === 'showcase' && <ShowcaseModal draft={dialog.draft} />}
      {dialog?.kind === 'compare' && <CompareModal />}
      <Toasts />
    </div>
  );
}
