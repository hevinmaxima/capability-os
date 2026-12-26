import { RefreshCw, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { IncomingSignals } from '../components/IncomingSignals';
import { Segmented } from '../components/pills';
import { TrackedTimeline } from '../components/TrackedTimeline';
import { timeAgo } from '../lib/dates';
import { cn } from '../lib/meta';
import { useApp } from '../state/AppContext';

type Tab = 'incoming' | 'timeline';

/** Re-renders once a minute, so "Synced 5m ago" stays true while the app is left open. */
function useMinuteTick() {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);
}

export function DailyRadarView() {
  const { radar, openDialog } = useApp();
  const [tab, setTab] = useState<Tab>('incoming');
  useMinuteTick();
  const lastSynced = radar.data?.lastSyncedAt;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Daily Radar</h1>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Radar view"
          options={[
            { value: 'incoming', label: `Incoming Signals (${radar.newCount})` },
            { value: 'timeline', label: 'My Tracked Timeline' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="basis-full text-xs text-muted sm:basis-auto" aria-live="polite">
            {radar.syncing ? 'Syncing…' : lastSynced ? `Synced ${timeAgo(lastSynced)}` : radar.data && 'Never synced'}
          </span>
          <button type="button" className="btn-secondary py-1.5" disabled={radar.syncing || !radar.data} onClick={() => void radar.sync()}>
            <RefreshCw size={14} className={cn(radar.syncing && 'motion-safe:animate-spin')} aria-hidden />
            Sync Now
          </button>
          <button type="button" className="btn-secondary py-1.5" disabled={!radar.data} onClick={() => openDialog({ kind: 'sources' })}>
            <Settings2 size={14} aria-hidden />
            Sources
          </button>
        </div>
      </div>
      {tab === 'incoming' ? <IncomingSignals /> : <TrackedTimeline />}
    </div>
  );
}
