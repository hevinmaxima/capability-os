import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { countSignals, needsDailySync, syncMessage } from '../lib/signals';
import type { InventoryDatabase } from '../types/inventory';
import type { RadarSignal, SignalsConfig, SignalsDatabase, SourceResult } from '../types/signals';
import type { Toast } from './AppContext';

type ShowToast = (message: string, options?: Partial<Pick<Toast, 'tone' | 'action'>> & { duration?: number }) => void;

const UNDO_MS = 5000;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong');

/** Incoming signals. Kept apart from the inventory, so a radar problem never blocks the rest of the app. */
export function useRadar(setDb: (db: InventoryDatabase) => void, toast: ShowToast) {
  const [data, setData] = useState<SignalsDatabase | null>(null);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [sourceResults, setSourceResults] = useState<SourceResult[]>([]);

  /** Replaces only the records that changed, so quick successive actions cannot undo each other. */
  const merge = (changed: RadarSignal[]) => {
    const byId = new Map(changed.map((signal) => [signal.id, signal]));
    setData((current) => current && { ...current, signals: current.signals.map((signal) => byId.get(signal.id) ?? signal) });
  };

  /** Runs an action and reports a failure. Resolves to false if it failed. */
  const attempt = async (work: () => Promise<void>) => {
    try {
      await work();
      return true;
    } catch (reason) {
      toast(messageOf(reason), { tone: 'error' });
      return false;
    }
  };

  const load = async () => {
    try {
      const loaded = await api.loadSignals();
      setData(loaded);
      setError('');
      return loaded;
    } catch (reason) {
      setError(messageOf(reason));
      return null;
    }
  };

  const runSync = async (background: boolean) => {
    setSyncing(true);
    try {
      const { addedCount, sourceResults: results, signals, lastSyncedAt } = await api.syncSignals();
      setData((current) => current && { ...current, signals, lastSyncedAt });
      setSourceResults(results);
      if (!background) {
        const { message, tone } = syncMessage(addedCount, results);
        toast(message, { tone });
      } else if (addedCount > 0) {
        toast(`Daily Radar updated: ${countSignals(addedCount).replace('new', 'new AI')}`);
      }
    } catch (reason) {
      if (!background) toast(messageOf(reason), { tone: 'error' });
    } finally {
      setSyncing(false);
    }
  };

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load().then((loaded) => {
      if (loaded && needsDailySync(loaded)) void runSync(true);
    });
  });

  const undo = (ids: string[]): Toast['action'] => ({
    label: 'Undo',
    run: () => void attempt(async () => merge((await api.restoreSignals(ids)).signals)),
  });

  return {
    data,
    error,
    syncing,
    sourceResults,
    reload: load,
    merge,
    newCount: data?.signals.filter((signal) => signal.status === 'new').length ?? 0,
    sync: () => runSync(false),
    dismiss: (signal: RadarSignal) =>
      attempt(async () => {
        merge([(await api.dismissSignal(signal.id)).signal]);
        toast(`${signal.title} dismissed`, { action: undo([signal.id]), duration: UNDO_MS });
      }),
    dismissMany: (ids: string[]) =>
      attempt(async () => {
        const { signals } = await api.dismissSignals(ids);
        merge(signals);
        toast(`${signals.length} ${signals.length === 1 ? 'signal' : 'signals'} cleared`, {
          action: undo(signals.map((signal) => signal.id)),
          duration: UNDO_MS,
        });
      }),
    quickWatch: (signal: RadarSignal) =>
      attempt(async () => {
        const saved = await api.quickWatch(signal.id);
        setDb(saved.db);
        merge([saved.signal]);
        toast('Added to Inventory as Watching');
      }),
    configure: async (patch: Partial<SignalsConfig>) => {
      // Shown at once, so flipping two switches quickly builds on both changes.
      setData((current) => current && { ...current, ...patch });
      const saved = await attempt(() => api.saveSignalsConfig(patch).then(() => undefined));
      if (!saved) await load();
      return saved;
    },
  };
}
