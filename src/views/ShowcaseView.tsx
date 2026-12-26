import { Copy, ExternalLink, Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { BeforeNow } from '../components/BeforeNow';
import { ConfirmButton } from '../components/ConfirmButton';
import { DomainPill, ItemChip } from '../components/pills';
import { workflowText } from '../lib/clipboard';
import { cn } from '../lib/meta';
import { useApp } from '../state/AppContext';
import type { ShowcaseRecipe } from '../types/inventory';

function ShowcaseCard({ showcase }: { showcase: ShowcaseRecipe }) {
  const { itemsById, openItem, copy, deleteShowcase, focusedShowcase, clearFocusedShowcase, view } = useApp();
  const ref = useRef<HTMLElement>(null);
  const focused = focusedShowcase === showcase.id;
  const items = showcase.itemIds.map((id) => itemsById.get(id)!);

  // Arriving from a drawer or search result: bring this card into view and highlight it briefly.
  useEffect(() => {
    if (!focused || view !== 'showcase') return;
    ref.current?.scrollIntoView({ block: 'center' });
    const timer = window.setTimeout(clearFocusedShowcase, 2000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, view]);

  return (
    <article
      ref={ref}
      className={cn(
        'flex flex-col gap-4 rounded-2xl border bg-surface p-5 transition-colors duration-500',
        focused ? 'border-emerald-500' : 'border-line',
      )}
    >
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <DomainPill domain={showcase.domain} />
          {showcase.timeSavedBadge && (
            <span className="whitespace-nowrap rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-300">
              <span aria-hidden>⚡</span> {showcase.timeSavedBadge}
            </span>
          )}
        </div>
        <h2 className="text-lg font-bold leading-snug">{showcase.title}</h2>
        {showcase.summary && <p className="mt-1 text-muted">{showcase.summary}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Stack used">
        {items.map((item, index) => (
          <span key={item.id} className="flex min-w-0 items-center gap-1.5">
            {index > 0 && (
              <span className="text-zinc-500" aria-hidden>
                +
              </span>
            )}
            <ItemChip item={item} onClick={() => openItem(item.id)} />
          </span>
        ))}
        {items.length === 0 && <span className="text-xs text-muted">The tools used here were deleted.</span>}
      </div>
      <BeforeNow before={showcase.beforeState} now={showcase.nowState} />
      {showcase.workflowSteps.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer rounded font-medium text-muted hover:text-fg">
            {showcase.workflowSteps.length} workflow steps
          </summary>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 marker:text-muted">
            {showcase.workflowSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>
      )}
      {showcase.proofNotes && <p className="text-xs text-muted">{showcase.proofNotes}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => void copy(workflowText(showcase, items), 'Workflow copied')}
        >
          <Copy size={14} aria-hidden /> Copy Workflow
        </button>
        {showcase.proofUrl && (
          <a className="btn-secondary" href={showcase.proofUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={14} aria-hidden /> See proof
          </a>
        )}
        <ConfirmButton
          label="Delete"
          confirmLabel="Click again to delete"
          className="ml-auto text-xs"
          onConfirm={() => void deleteShowcase(showcase.id)}
        />
      </div>
    </article>
  );
}

export function ShowcaseView() {
  const { db, openDialog } = useApp();
  const showcases = [...db.showcases].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Showcase</h1>
        <button type="button" className="btn-secondary" onClick={() => openDialog({ kind: 'showcase' })}>
          <Plus size={15} aria-hidden /> New Showcase
        </button>
      </div>
      {showcases.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-muted">
          No showcases yet. Find a stack, make something, then save it here.
        </p>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        {showcases.map((showcase) => (
          <ShowcaseCard key={showcase.id} showcase={showcase} />
        ))}
      </div>
    </div>
  );
}
