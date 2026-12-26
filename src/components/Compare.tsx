import { ArrowRight, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../state/AppContext';
import type { InventoryItem } from '../types/inventory';
import { BeforeNow } from './BeforeNow';
import { Modal } from './Modal';
import { CostPill, ItemChip, TypeIcon, TypePill, UnlockPill } from './pills';

export function CompareTray() {
  const { compareIds, itemsById, clearCompare, dialog, openDialog, toggleCompare } = useApp();
  if (compareIds.length < 2 || dialog?.kind === 'compare') return null;
  return (
    <div className="fixed inset-x-0 bottom-5 z-20 flex justify-center px-4">
      <div className="flex max-w-full animate-rise items-center gap-3 rounded-2xl border border-line bg-elevated p-2 pl-3 shadow-2xl">
        <div className="hidden min-w-0 gap-2 sm:flex">
          {compareIds.map((id) => {
            const item = itemsById.get(id)!;
            return (
              <button
                key={id}
                type="button"
                title={`Remove ${item.name}`}
                onClick={() => toggleCompare(id)}
                className="flex min-w-0 max-w-44 items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1.5 text-xs font-medium hover:text-muted"
              >
                <TypeIcon type={item.type} />
                <span className="truncate">{item.name}</span>
                <X size={12} className="shrink-0 text-muted" aria-hidden />
              </button>
            );
          })}
        </div>
        <button type="button" className="btn-primary" onClick={() => openDialog({ kind: 'compare' })}>
          Compare {compareIds.length} items <ArrowRight size={15} aria-hidden />
        </button>
        <button type="button" className="btn-ghost px-2" aria-label="Clear comparison" onClick={clearCompare}>
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

export function CompareModal() {
  const { compareIds, itemsById, closeDialog, openItem } = useApp();
  const items = compareIds.map((id) => itemsById.get(id)!);
  const open = (id: string) => {
    closeDialog();
    openItem(id);
  };
  const rows: [label: string, render: (item: InventoryItem) => ReactNode][] = [
    ['Type', (item) => <TypePill type={item.type} />],
    ['Cost', (item) => <CostPill item={item} />],
    [
      'Runs',
      (item) => (
        <>
          <div className="font-medium">{item.costTier === 'free_local' ? 'Local, on your machine' : 'Cloud'}</div>
          {item.hardwareNote && <div className="mt-1 text-xs text-muted">{item.hardwareNote}</div>}
        </>
      ),
    ],
    [
      'Unlock',
      (item) => (
        <div className="space-y-2">
          <UnlockPill unlock={item.unlockDelta} />
          <BeforeNow before={item.unlockDelta.before} now={item.unlockDelta.now} />
        </div>
      ),
    ],
    [
      'Best ideas',
      (item) => (
        <ul className="space-y-1">
          {item.bestForIdeas.map((idea) => (
            <li key={idea}>{idea}</li>
          ))}
          {item.bestForIdeas.length === 0 && <li className="text-muted">None recorded</li>}
        </ul>
      ),
    ],
    [
      'Pairs with',
      (item) => (
        <div className="flex flex-wrap gap-1.5">
          {item.pairsWith.map((id) => (
            <ItemChip key={id} item={itemsById.get(id)!} onClick={() => open(id)} />
          ))}
          {item.pairsWith.length === 0 && <span className="text-muted">None recorded</span>}
        </div>
      ),
    ],
  ];

  return (
    <Modal title="Compare" onClose={closeDialog} className="max-w-5xl">
      <div className="overflow-auto">
        <table className="w-full min-w-[640px] table-fixed text-left align-top">
          <colgroup>
            <col className="w-28" />
          </colgroup>
          <thead>
            <tr>
              <td className="border-b border-line" />
              {items.map((item) => (
                <th key={item.id} scope="col" className="border-b border-line px-4 py-3 text-base font-bold">
                  <button type="button" className="rounded text-left hover:text-emerald-300" onClick={() => open(item.id)}>
                    {item.name}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, render]) => (
              <tr key={label} className="[&:not(:last-child)>*]:border-b [&>*]:border-line">
                <th scope="row" className="px-5 py-3 align-top font-medium text-muted">
                  {label}
                </th>
                {items.map((item) => (
                  <td key={item.id} className="px-4 py-3 align-top">
                    {render(item)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
