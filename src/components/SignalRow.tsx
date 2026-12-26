import { ExternalLink, Eye, Plus, X } from 'lucide-react';
import { useState, type MouseEvent } from 'react';
import { cn } from '../lib/meta';
import { useApp } from '../state/AppContext';
import type { RadarSignal } from '../types/signals';
import { TypePill } from './pills';
import { SourceIcon } from './SourceIcon';

const COLLAPSE_MS = 200;

export function SignalRow({ signal }: { signal: RadarSignal }) {
  const { radar, openDialog } = useApp();
  const [leaving, setLeaving] = useState(false);

  /** Collapses the row first, then saves. A failed save brings the row back. */
  const leave = (event: MouseEvent<HTMLButtonElement>, work: () => Promise<boolean>) => {
    if (leaving) return;
    // Keyboard triage: the same action on the next row takes focus, so a list can be cleared key by key.
    const { action } = event.currentTarget.dataset;
    event.currentTarget
      .closest('li')
      ?.nextElementSibling?.querySelector<HTMLElement>(`[data-action="${action}"]`)
      ?.focus({ preventScroll: true });
    setLeaving(true);
    window.setTimeout(() => void work().then((done) => !done && setLeaving(false)), COLLAPSE_MS);
  };

  return (
    <li
      className={cn(
        'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
        leaving ? 'pointer-events-none grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]',
      )}
    >
      <div className="min-h-0 min-w-0 overflow-hidden">
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface px-4 py-2.5 transition-colors hover:border-zinc-600 xl:flex-nowrap">
          <span className="flex shrink-0 items-center gap-2 xl:w-52">
            <SourceIcon type={signal.sourceType} name={signal.sourceName} />
            <TypePill type={signal.suggestedType} />
            {signal.metricBadge && <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-muted">{signal.metricBadge}</span>}
          </span>

          {/* Between phone and wide desktop, the text takes its own full line under the pills and actions. */}
          <div className="min-w-0 flex-[1_1_100%] sm:order-last xl:order-none xl:flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <a
                href={signal.sourceUrl}
                target="_blank"
                rel="noreferrer"
                title={signal.title}
                className="flex min-w-0 items-center gap-1.5 rounded font-semibold hover:text-emerald-300"
              >
                <span className="truncate">{signal.title}</span>
                <ExternalLink size={13} className="shrink-0 text-muted" aria-label="Opens the source in a new tab" />
              </a>
              {signal.suggestedUnlockHint && (
                <span className="hidden min-w-0 max-w-[45%] shrink-0 truncate rounded-md bg-elevated px-1.5 py-0.5 text-xs text-muted sm:block" title={signal.suggestedUnlockHint}>
                  {signal.suggestedUnlockHint}
                </span>
              )}
            </div>
            <p className="line-clamp-2 text-muted sm:line-clamp-1" title={signal.summary}>
              {signal.summary}
            </p>
          </div>

          <span className="flex shrink-0 items-center gap-1.5 sm:ml-auto">
            <button
              type="button"
              className="btn-primary px-2.5 py-1.5 text-xs"
              aria-label={`Promote ${signal.title}`}
              onClick={() => openDialog({ kind: 'item', signalId: signal.id })}
            >
              <Plus size={14} aria-hidden /> Promote
            </button>
            <button
              type="button"
              data-action="watch"
              className="btn-ghost px-2.5 py-1.5 text-xs"
              aria-label={`Watch ${signal.title}`}
              onClick={(event) => leave(event, () => radar.quickWatch(signal))}
            >
              <Eye size={14} aria-hidden /> Watch
            </button>
            <button
              type="button"
              data-action="dismiss"
              className="btn-ghost px-2 py-1.5"
              title="Dismiss for good"
              aria-label={`Dismiss ${signal.title}`}
              onClick={(event) => leave(event, () => radar.dismiss(signal))}
            >
              <X size={15} aria-hidden />
            </button>
          </span>
        </div>
      </div>
    </li>
  );
}
