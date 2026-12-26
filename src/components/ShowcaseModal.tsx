import { useState, type FormEvent } from 'react';
import { DOMAIN_META, DOMAINS } from '../lib/meta';
import { useApp } from '../state/AppContext';
import type { DomainTag, ShowcaseDraft } from '../types/inventory';
import { Field, FieldGroup } from './Field';
import { ItemPicker } from './ItemPicker';
import { Modal } from './Modal';
import { TogglePill } from './pills';

export function ShowcaseModal({ draft }: { draft?: Partial<ShowcaseDraft> }) {
  const { closeDialog, createShowcase, itemsById, setView } = useApp();
  const [form, setForm] = useState({
    title: draft?.title ?? '',
    summary: draft?.summary ?? '',
    domain: draft?.domain ?? (null as DomainTag | null),
    itemIds: draft?.itemIds ?? [],
    beforeState: draft?.beforeState ?? '',
    nowState: draft?.nowState ?? '',
    timeSavedBadge: draft?.timeSavedBadge ?? '',
    steps: draft?.workflowSteps?.join('\n') ?? '',
    proofNotes: draft?.proofNotes ?? '',
    proofUrl: draft?.proofUrl ?? '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...patch }));
    setError('');
  };
  const text = (key: 'title' | 'summary' | 'beforeState' | 'nowState' | 'timeSavedBadge' | 'proofNotes' | 'proofUrl') => ({
    className: 'field',
    value: form[key],
    onChange: (event: { target: { value: string } }) => set({ [key]: event.target.value }),
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!form.title.trim()) return setError('Name the idea or creation.');
    if (form.itemIds.length === 0) return setError('Pick at least one tool from your stack.');
    const { steps, domain, ...rest } = form;
    setSaving(true);
    const saved = await createShowcase({
      ...rest,
      // Without an explicit choice, file it under the main domain of the first tool.
      domain: domain ?? itemsById.get(form.itemIds[0]!)!.domains[0]!,
      workflowSteps: steps.split('\n').map((step) => step.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean),
    });
    setSaving(false);
    if (saved) {
      closeDialog();
      setView('showcase');
    }
  };

  return (
    <Modal title="New Showcase" onClose={closeDialog}>
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-col">
        <div className="space-y-4 overflow-y-auto p-5">
          <Field label="Idea or creation">
            <input data-autofocus placeholder="What did you make?" {...text('title')} />
          </Field>
          <FieldGroup label="Stack used">
            <ItemPicker selected={form.itemIds} onChange={(itemIds) => set({ itemIds })} />
          </FieldGroup>
          <FieldGroup label="Domain">
            <div className="flex flex-wrap gap-1.5">
              {DOMAINS.map((domain) => (
                <TogglePill key={domain} selected={form.domain === domain} onClick={() => set({ domain })}>
                  {DOMAIN_META[domain].short}
                </TogglePill>
              ))}
            </div>
          </FieldGroup>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Before">
              <input placeholder="3 people, 2 weeks" {...text('beforeState')} />
            </Field>
            <Field label="Now">
              <input placeholder="Solo in 3 hours" {...text('nowState')} />
            </Field>
            <Field label="Time saved">
              <input placeholder="2 weeks → 3 hrs" maxLength={32} {...text('timeSavedBadge')} />
            </Field>
          </div>
          <Field label="One-line result">
            <input maxLength={120} {...text('summary')} />
          </Field>
          <Field label="Workflow steps (one per line)">
            <textarea
              className="field min-h-24"
              value={form.steps}
              onChange={(event) => set({ steps: event.target.value })}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Proof notes">
              <input {...text('proofNotes')} />
            </Field>
            <Field label="Proof link">
              <input type="url" placeholder="https://" {...text('proofUrl')} />
            </Field>
          </div>
        </div>
        <footer className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
          <p role="alert" className="text-rose-300">
            {error}
          </p>
          <button type="submit" disabled={saving} className="btn-primary">
            Save showcase
          </button>
        </footer>
      </form>
    </Modal>
  );
}
