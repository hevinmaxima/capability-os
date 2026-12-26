import { ArrowLeft, ChevronRight, Copy, ExternalLink, Pencil, X } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { shortDate } from '../lib/dates';
import { STATUS_META, STATUSES } from '../lib/meta';
import { useOverlay } from '../lib/useOverlay';
import { useApp } from '../state/AppContext';
import type { InventoryItem, ItemStatus } from '../types/inventory';
import { BeforeNow } from './BeforeNow';
import { CostPill, ItemChip, TypePill, UnlockPill } from './pills';

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex min-h-6 items-center justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function StatusControls({ item }: { item: InventoryItem }) {
  const { db, updateItem } = useApp();
  return (
    <>
      <label className="flex items-center gap-2 rounded-lg border border-line bg-elevated pl-3">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_META[item.status].dot }} />
        <select
          aria-label="Status"
          value={item.status}
          onChange={(event) => {
            const status = event.target.value as ItemStatus;
            void updateItem(item.id, { status }, `Status: ${STATUS_META[status].label}`);
          }}
          className="cursor-pointer rounded-r-lg bg-elevated py-2 pr-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
        >
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_META[status].label}
            </option>
          ))}
        </select>
      </label>
      {item.status === 'superseded' && (
        <select
          aria-label="Replaced by"
          value={item.supersededById ?? ''}
          onChange={(event) => void updateItem(item.id, { supersededById: event.target.value })}
          className="field w-auto min-w-0 max-w-52 cursor-pointer"
        >
          <option value="">Replaced by…</option>
          {db.items
            .filter((other) => other.id !== item.id)
            .map((other) => (
              <option key={other.id} value={other.id}>
                {other.name}
              </option>
            ))}
        </select>
      )}
    </>
  );
}

export function ItemDrawer() {
  const { db, itemsById, trail, exploreItem, backTo, closeDrawer, openDialog, openShowcase, copy } = useApp();
  const ref = useRef<HTMLElement>(null);
  useOverlay(ref, closeDrawer);

  const item = itemsById.get(trail[trail.length - 1]!)!;
  const path = trail.slice(0, -1).map((id) => itemsById.get(id)!);
  const previous = path[path.length - 1];
  const pairs = item.pairsWith.map((id) => itemsById.get(id)!);
  const replacement = item.supersededById ? itemsById.get(item.supersededById) : undefined;
  const replaces = db.items.filter((other) => other.supersededById === item.id);
  const showcases = db.showcases.filter((showcase) => showcase.itemIds.includes(item.id));

  return (
    <>
      <div className="fixed inset-0 z-30 animate-fade-in bg-black/50" onClick={closeDrawer} />
      <aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        tabIndex={-1}
        className="fixed inset-y-0 right-0 z-40 flex w-full animate-slide-in flex-col border-l border-line bg-surface shadow-2xl outline-none sm:w-[520px]"
      >
        <div className="flex min-h-12 items-center gap-1 border-b border-line px-3 py-1.5">
          {previous && (
            <nav aria-label="Explored items" className="flex min-w-0 flex-1 items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => backTo(previous.id)}
                className="flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 font-medium text-emerald-400 hover:bg-elevated"
              >
                <ArrowLeft size={13} className="shrink-0" aria-hidden />
                <span className="truncate">Back to {previous.name}</span>
              </button>
              {/* Older steps, nearest last; only shown once the trail is longer than one hop. */}
              {path.length > 1 && (
                <span className="flex min-w-0 items-center gap-1 overflow-hidden text-muted">
                  {path.slice(-3, -1).map((step) => (
                    <span key={step.id} className="flex min-w-0 items-center gap-1">
                      <ChevronRight size={12} className="shrink-0 rotate-180" aria-hidden />
                      <button
                        type="button"
                        className="truncate rounded px-1 py-1 hover:text-fg"
                        onClick={() => backTo(step.id)}
                      >
                        {step.name}
                      </button>
                    </span>
                  )).reverse()}
                </span>
              )}
            </nav>
          )}
          <button type="button" className="btn-ghost ml-auto px-2" aria-label="Close details" onClick={closeDrawer}>
            <X size={16} />
          </button>
        </div>

        <div key={item.id} className="flex-1 animate-fade-in space-y-6 overflow-y-auto p-5">
          <header className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <TypePill type={item.type} />
              <CostPill item={item} />
            </div>
            <div>
              <h2 className="text-xl font-bold leading-tight">{item.name}</h2>
              <p className="mt-1 text-muted">{item.tagline}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusControls item={item} />
              <button
                type="button"
                className="btn-secondary"
                onClick={() => openDialog({ kind: 'item', editId: item.id })}
              >
                <Pencil size={14} aria-hidden /> Edit
              </button>
              {item.sourceUrl && (
                <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="btn-secondary">
                  <ExternalLink size={14} aria-hidden /> Open
                </a>
              )}
            </div>
            {(replacement || replaces.length > 0) && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                {replacement ? 'Replaced by' : 'Replaces'}
                {(replacement ? [replacement] : replaces).map((other) => (
                  <ItemChip key={other.id} item={other} onClick={() => exploreItem(other.id)} />
                ))}
              </div>
            )}
          </header>

          <Section title="The unlock" action={<UnlockPill unlock={item.unlockDelta} />}>
            <BeforeNow before={item.unlockDelta.before} now={item.unlockDelta.now} />
          </Section>

          {item.bestForIdeas.length > 0 && (
            <Section title="Best for">
              <ul className="flex flex-wrap gap-2">
                {item.bestForIdeas.map((idea) => (
                  <li key={idea} className="rounded-full border border-line bg-elevated px-3 py-1 text-xs font-medium">
                    {idea}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {pairs.length > 0 && (
            <Section title="Works best with">
              <div className="flex flex-wrap gap-2">
                {pairs.map((pair) => (
                  <ItemChip key={pair.id} item={pair} onClick={() => exploreItem(pair.id)} />
                ))}
              </div>
            </Section>
          )}

          {item.hardwareNote && (
            <Section title="Hardware">
              <p className="text-muted">{item.hardwareNote}</p>
            </Section>
          )}

          {item.skillContent && (
            <Section
              title="Reusable skill"
              action={
                <button
                  type="button"
                  className="btn-primary px-2.5 py-1.5 text-xs"
                  onClick={() => void copy(item.skillContent!, 'Skill copied')}
                >
                  <Copy size={13} aria-hidden /> Copy Skill
                </button>
              }
            >
              <pre
                tabIndex={0}
                className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-canvas p-4 font-mono text-xs leading-relaxed text-zinc-300"
              >
                {item.skillContent}
              </pre>
            </Section>
          )}

          {showcases.length > 0 && (
            <Section title="Used in showcases">
              <div className="space-y-2">
                {showcases.map((showcase) => (
                  <button
                    key={showcase.id}
                    type="button"
                    onClick={() => openShowcase(showcase.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-elevated px-3 py-2.5 text-left hover:border-zinc-600"
                  >
                    <span className="min-w-0 truncate font-medium">{showcase.title}</span>
                    {showcase.timeSavedBadge && (
                      <span className="shrink-0 text-xs text-emerald-300">{showcase.timeSavedBadge}</span>
                    )}
                  </button>
                ))}
              </div>
            </Section>
          )}

          <p className="text-xs text-muted">
            Added {shortDate(item.dateAdded)}, last updated {shortDate(item.lastVerified)}
          </p>
        </div>
      </aside>
    </>
  );
}
