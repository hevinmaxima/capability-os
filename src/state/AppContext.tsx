import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import type { InventoryDatabase, InventoryItem, ItemDraft, ShowcaseDraft } from '../types/inventory';
import { useRadar } from './useRadar';

export const VIEWS = ['stack', 'inventory', 'radar', 'showcase'] as const;
export type View = (typeof VIEWS)[number];

export interface Toast {
  id: number;
  message: string;
  tone: 'ok' | 'error';
  action?: { label: string; run: () => void };
}

/** Which full-screen dialog is open. Only one can be at a time. */
export type Dialog =
  | { kind: 'palette' }
  | { kind: 'item'; editId?: string; signalId?: string }
  | { kind: 'sources' }
  | { kind: 'showcase'; draft?: Partial<ShowcaseDraft> }
  | { kind: 'compare' };

const MAX_COMPARE = 3;

function useAppState(db: InventoryDatabase, setDb: (db: InventoryDatabase) => void) {
  const itemsById = useMemo(() => new Map(db.items.map((item) => [item.id, item])), [db]);

  const [view, setViewState] = useState<View>(() => {
    const fromHash = window.location.hash.slice(1);
    return VIEWS.find((v) => v === fromHash) ?? 'stack';
  });
  const setView = useCallback((next: View) => {
    setViewState(next);
    window.history.replaceState(null, '', `#${next}`);
  }, []);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextToast = useRef(1);
  const dismissToast = useCallback((id: number) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);
  const toast = useCallback(
    (message: string, { duration, ...options }: Partial<Pick<Toast, 'tone' | 'action'>> & { duration?: number } = {}) => {
      const id = nextToast.current++;
      setToasts((list) => [...list.slice(-2), { id, message, tone: 'ok', ...options }]);
      window.setTimeout(() => dismissToast(id), duration ?? (options.action || options.tone === 'error' ? 6000 : 3000));
    },
    [dismissToast],
  );

  const radar = useRadar(setDb, toast);

  const [dialog, setDialog] = useState<Dialog | null>(null);

  // The drawer keeps the trail of items explored; the last entry is the one on screen.
  const [rawTrail, setTrail] = useState<string[]>([]);
  const trail = useMemo(() => rawTrail.filter((id) => itemsById.has(id)), [rawTrail, itemsById]);

  const [rawCompare, setCompare] = useState<string[]>([]);
  const compareIds = useMemo(() => rawCompare.filter((id) => itemsById.has(id)), [rawCompare, itemsById]);

  const [focusedShowcase, setFocusedShowcase] = useState<string | null>(null);

  /** Runs a save, applies the returned database, and reports failures. Resolves to false if it failed. */
  const save = async (work: () => Promise<{ db: InventoryDatabase }>, message?: string, action?: Toast['action']) => {
    try {
      setDb((await work()).db);
      if (message) toast(message, { action });
      return true;
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not save', { tone: 'error' });
      return false;
    }
  };

  return {
    db,
    itemsById,
    radar,
    view,
    setView,
    toasts,
    toast,
    dismissToast,
    dialog,
    openDialog: setDialog,
    closeDialog: () => setDialog(null),

    trail,
    openItem: (id: string) => setTrail([id]),
    exploreItem: (id: string) =>
      setTrail((ids) => {
        // Revisiting an item already in the trail steps back to it instead of growing a loop.
        const seen = ids.indexOf(id);
        return seen >= 0 ? ids.slice(0, seen + 1) : [...ids, id];
      }),
    backTo: (id: string) => setTrail((ids) => ids.slice(0, ids.indexOf(id) + 1)),
    closeDrawer: () => setTrail([]),

    compareIds,
    toggleCompare: (id: string) => {
      if (compareIds.includes(id)) setCompare(compareIds.filter((other) => other !== id));
      else if (compareIds.length >= MAX_COMPARE) toast(`You can compare up to ${MAX_COMPARE} items`);
      else setCompare([...compareIds, id]);
    },
    clearCompare: () => setCompare([]),

    focusedShowcase,
    openShowcase: (id: string) => {
      setTrail([]);
      setFocusedShowcase(id);
      setView('showcase');
    },
    clearFocusedShowcase: () => setFocusedShowcase(null),

    createItem: (draft: ItemDraft, signalId?: string) =>
      save(async () => {
        const saved = await api.createItem(draft, signalId);
        if (saved.signal) radar.merge([saved.signal]);
        return saved;
      }, `${draft.name} added`),
    updateItem: (id: string, patch: Partial<ItemDraft>, message = 'Saved') =>
      save(() => api.updateItem(id, patch), message),
    markSuperseded: (item: InventoryItem) =>
      save(() => api.updateItem(item.id, { status: 'superseded' }), `${item.name} marked superseded`, {
        label: 'Undo',
        run: () => void save(() => api.updateItem(item.id, { status: item.status }), 'Restored'),
      }),
    deleteItem: (item: InventoryItem) => save(() => api.deleteItem(item.id), `${item.name} deleted`),
    createShowcase: (draft: ShowcaseDraft) => save(() => api.createShowcase(draft), 'Showcase saved'),
    deleteShowcase: (id: string) => save(() => api.deleteShowcase(id), 'Showcase deleted'),
    importDatabase: (data: unknown) => save(() => api.importDatabase(data), 'Backup imported'),

    copy: async (text: string, message: string) => {
      try {
        await navigator.clipboard.writeText(text);
        toast(message);
      } catch {
        toast('The browser blocked copying. Select the text and copy it manually.', { tone: 'error' });
      }
    },
  };
}

const AppContext = createContext<ReturnType<typeof useAppState> | null>(null);

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}

function LoadedApp({ initial, children }: { initial: InventoryDatabase; children: ReactNode }) {
  const [db, setDb] = useState(initial);
  return <AppContext.Provider value={useAppState(db, setDb)}>{children}</AppContext.Provider>;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<InventoryDatabase | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    setError(null);
    // "npm run dev" starts both servers together, so the page can be ready before the API is.
    const load = (triesLeft: number) => {
      api.load().then(
        (data) => {
          if (!cancelled) setDb(data);
        },
        (reason: Error) => {
          if (cancelled) return;
          if (triesLeft > 0) timer = window.setTimeout(() => load(triesLeft - 1), 600);
          else setError(reason.message);
        },
      );
    };
    load(6);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [attempt]);

  if (db) return <LoadedApp initial={db}>{children}</LoadedApp>;
  return (
    <div className="flex h-full items-center justify-center p-6 text-center" role="status">
      {error ? (
        <div className="max-w-lg space-y-4">
          <h1 className="text-lg font-semibold">Your inventory could not be loaded</h1>
          <p className="break-words text-muted">{error}</p>
          <button className="btn-primary" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : (
        <p className="text-muted">Loading your inventory…</p>
      )}
    </div>
  );
}
