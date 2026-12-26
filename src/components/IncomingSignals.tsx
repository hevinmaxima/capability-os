import { useMemo, useState } from 'react';
import { matchesFilter, SIGNAL_FILTERS, type SignalFilter } from '../lib/signals';
import { useApp } from '../state/AppContext';
import { TogglePill } from './pills';
import { SignalRow } from './SignalRow';

const EMPTY = 'rounded-2xl border border-dashed border-line p-10 text-center text-muted';

/** The triage inbox: everything fetched and not yet promoted, watched or dismissed. */
export function IncomingSignals() {
  const { radar } = useApp();
  const [filter, setFilter] = useState<SignalFilter>('all');
  const waiting = useMemo(
    () =>
      (radar.data?.signals ?? [])
        .filter((signal) => signal.status === 'new')
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
    [radar.data],
  );
  const visible = waiting.filter((signal) => matchesFilter(signal, filter));

  if (radar.error) {
    return (
      <div className={EMPTY} role="alert">
        <p className="break-words">{radar.error}</p>
        <button type="button" className="btn-secondary mt-4" onClick={() => void radar.reload()}>
          Try again
        </button>
      </div>
    );
  }
  if (!radar.data) return <p className={EMPTY}>Loading signals…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter signals" className="flex flex-wrap gap-1.5">
          {SIGNAL_FILTERS.map(({ value, label }) => (
            <TogglePill key={value} selected={filter === value} onClick={() => setFilter(value)}>
              {label}
            </TogglePill>
          ))}
        </div>
        {visible.length > 0 && (
          <button
            type="button"
            className="btn-ghost px-2.5 py-1 text-xs"
            title="Dismiss every signal shown below"
            onClick={() => void radar.dismissMany(visible.map((signal) => signal.id))}
          >
            Clear Remaining ({visible.length})
          </button>
        )}
      </div>
      {visible.length === 0 ? (
        <p className={EMPTY}>
          {waiting.length > 0 ? 'No signals of this kind right now.'
            : radar.syncing ? 'Looking for new AI signals…'
            : radar.data.lastSyncedAt ? 'All caught up. New signals arrive with the next sync.'
            : 'No signals yet. Press Sync Now to fetch the latest.'}
        </p>
      ) : (
        <ul>
          {visible.map((signal) => (
            <SignalRow key={signal.id} signal={signal} />
          ))}
        </ul>
      )}
    </div>
  );
}
