import { ChevronDown } from 'lucide-react';
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { COST_TIER_NAMES, DEFAULT_COST_LABEL } from '../lib/cost';
import { cn, DOMAIN_META, DOMAINS, ITEM_TYPES, STATUS_META, STATUSES, TYPE_META, UNLOCK_META, UNLOCK_TYPES } from '../lib/meta';
import { NOT_TRIED_BADGE } from '../lib/unlock';
import { useApp } from '../state/AppContext';
import type { CostTier, DomainTag, InventoryItem, ItemStatus, ItemType, UnlockType } from '../types/inventory';
import type { RadarSignal } from '../types/signals';
import { ConfirmButton } from './ConfirmButton';
import { Field, FieldGroup } from './Field';
import { ItemPicker } from './ItemPicker';
import { Modal } from './Modal';
import { TogglePill, UnlockPill } from './pills';

const USUAL_COST: Record<ItemType, CostTier> = {
  skill: 'free_local',
  local_llm: 'free_local',
  paid_model: 'paid_sub',
  agent: 'freemium',
  video_gen: 'freemium',
  world_3d: 'freemium',
  media_gen: 'freemium',
};

interface Form {
  name: string;
  type: ItemType;
  domains: DomainTag[];
  tagline: string;
  unlockType: UnlockType;
  before: string;
  now: string;
  badge: string;
  /** Null until chosen, so the usual cost can keep following the selected type. */
  costTier: CostTier | null;
  costLabel: string;
  hardwareNote: string;
  status: ItemStatus;
  ideas: string;
  pairsWith: string[];
  skillContent: string;
  sourceUrl: string;
  supersedesId: string;
}

/** Only a badge the user wrote is kept as text; an automatic one must keep following before and now. */
function customBadge(unlock: InventoryItem['unlockDelta'] | undefined): string {
  if (!unlock || unlock.type === 'new_capability') return '';
  const automatic = unlock.type === 'quality_jump' ? 'Pro Quality' : `${unlock.before} → ${unlock.now}`;
  return unlock.badgeText === automatic ? '' : unlock.badgeText;
}

function initialForm(item: InventoryItem | undefined, supersedesId: string): Form {
  return {
    name: item?.name ?? '',
    type: item?.type ?? 'skill',
    domains: item?.domains ?? [],
    tagline: item?.tagline ?? '',
    unlockType: item?.unlockDelta.type ?? 'new_capability',
    before: item?.unlockDelta.before ?? '',
    now: item?.unlockDelta.now ?? '',
    badge: customBadge(item?.unlockDelta),
    costTier: item?.costTier ?? null,
    costLabel: item?.costLabel ?? '',
    hardwareNote: item?.hardwareNote ?? '',
    status: item?.status ?? 'watching',
    ideas: item?.bestForIdeas.join(', ') ?? '',
    pairsWith: item?.pairsWith ?? [],
    skillContent: item?.skillContent ?? '',
    sourceUrl: item?.sourceUrl ?? '',
    supersedesId,
  };
}

function badgeText(form: Form): string {
  if (form.unlockType === 'new_capability') return 'Impossible Before';
  if (form.badge.trim()) return form.badge.trim();
  if (form.unlockType === 'quality_jump') return 'Pro Quality';
  return form.before.trim() && form.now.trim() ? `${form.before.trim()} → ${form.now.trim()}` : '';
}

/** A radar signal fills in everything except what it unlocks, which only the user can judge. */
function formFromSignal(signal: RadarSignal): Form {
  return {
    ...initialForm(undefined, ''),
    name: signal.title,
    type: signal.suggestedType,
    domains: signal.suggestedDomains,
    tagline: signal.summary.length > 90 ? `${signal.summary.slice(0, 89).trimEnd()}…` : signal.summary,
    now: signal.suggestedUnlockHint ?? '',
    costTier: signal.suggestedCostTier,
    sourceUrl: signal.sourceUrl,
  };
}

const PLACEHOLDERS: Record<UnlockType, [before: string, now: string]> = {
  new_capability: ['Needed a full 3D team', 'One prompt'],
  time_compression: ['3 days', '15 min'],
  quality_jump: ['Rough drafts', 'Studio finish'],
};

export function QuickAddModal({ editId, signalId }: { editId?: string; signalId?: string }) {
  const { db, itemsById, radar, closeDialog, createItem, updateItem, deleteItem } = useApp();
  const editing = editId ? itemsById.get(editId) : undefined;
  const [replacedBefore] = useState(() => db.items.find((item) => editing && item.supersededById === editing.id)?.id ?? '');
  const [signal] = useState(() => radar.data?.signals.find((entry) => entry.id === signalId));
  const [form, setForm] = useState(() => (signal ? formFromSignal(signal) : initialForm(editing, replacedBefore)));
  const [details, setDetails] = useState(Boolean(editing));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (patch: Partial<Form>) => {
    setForm((current) => ({ ...current, ...patch }));
    setError('');
  };
  /** Recording a real unlock replaces the badge a one-click Watch leaves behind. */
  const setUnlock = (patch: Partial<Form>) => set(form.badge === NOT_TRIED_BADGE ? { ...patch, badge: '' } : patch);
  const costTier = form.costTier ?? USUAL_COST[form.type];
  const costLabel = form.costLabel.trim() || DEFAULT_COST_LABEL[costTier];
  const badge = badgeText(form);
  const [beforeHint, nowHint] = PLACEHOLDERS[form.unlockType];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!form.name.trim()) return setError('Give it a name.');
    if (form.domains.length === 0) return setError('Pick at least one domain.');
    if (!form.tagline.trim()) return setError('Say what work it does in one line.');
    if (!badge) return setError('Add the before and now times, for example 3 days and 15 min.');

    // Cleared fields are sent as empty strings: the server keeps any field that is left out.
    const draft = {
      name: form.name,
      type: form.type,
      domains: form.domains,
      tagline: form.tagline,
      unlockDelta: { type: form.unlockType, badgeText: badge, before: form.before, now: form.now },
      costTier,
      costLabel,
      hardwareNote: form.hardwareNote,
      status: form.status,
      bestForIdeas: form.ideas.split(/[,\n]/).map((idea) => idea.trim()).filter(Boolean),
      pairsWith: form.pairsWith,
      skillContent: form.skillContent,
      sourceUrl: form.sourceUrl,
      ...(form.supersedesId === replacedBefore ? {} : { supersedesId: form.supersedesId }),
    };
    setSaving(true);
    const saved = await (editing ? updateItem(editing.id, draft) : createItem(draft, signal?.id));
    setSaving(false);
    if (saved) closeDialog();
  };

  const submitOnCtrlEnter = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) event.currentTarget.requestSubmit();
  };

  return (
    <Modal title={editing ? `Edit ${editing.name}` : signal ? 'Promote to Inventory' : 'Quick Add'} onClose={closeDialog}>
      <form onSubmit={submit} onKeyDown={submitOnCtrlEnter} noValidate className="flex min-h-0 flex-col">
        <div className="space-y-4 overflow-y-auto p-5">
          <Field label="Name">
            <input
              data-autofocus={signal ? undefined : true}
              className="field"
              value={form.name}
              placeholder="What is it called?"
              onChange={(event) => set({ name: event.target.value })}
            />
          </Field>
          <FieldGroup label="Type">
            <div className="flex flex-wrap gap-1.5">
              {ITEM_TYPES.map((type) => (
                <TogglePill key={type} type={type} selected={form.type === type} onClick={() => set({ type })}>
                  {TYPE_META[type].label}
                </TogglePill>
              ))}
            </div>
          </FieldGroup>
          <FieldGroup label="Domain">
            <div className="flex flex-wrap gap-1.5">
              {DOMAINS.map((domain) => (
                <TogglePill
                  key={domain}
                  selected={form.domains.includes(domain)}
                  onClick={() =>
                    set({
                      domains: form.domains.includes(domain)
                        ? form.domains.filter((other) => other !== domain)
                        : [...form.domains, domain],
                    })
                  }
                >
                  {DOMAIN_META[domain].short}
                </TogglePill>
              ))}
            </div>
          </FieldGroup>
          <Field label="What work does it do?">
            <input
              className="field"
              maxLength={90}
              value={form.tagline}
              placeholder="One plain-English line"
              onChange={(event) => set({ tagline: event.target.value })}
            />
          </Field>
          <FieldGroup label="Unlock impact">
            <div className="flex flex-wrap items-center gap-1.5">
              {UNLOCK_TYPES.map((type) => (
                <TogglePill key={type} selected={form.unlockType === type} onClick={() => setUnlock({ unlockType: type })}>
                  <span aria-hidden>{UNLOCK_META[type].symbol}</span> {UNLOCK_META[type].label}
                </TogglePill>
              ))}
            </div>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 pt-1">
              <input
                className="field"
                aria-label="Before"
                data-autofocus={signal ? true : undefined}
                placeholder={`Before: ${beforeHint}`}
                value={form.before}
                onChange={(event) => setUnlock({ before: event.target.value })}
              />
              <span className="text-muted" aria-hidden>
                →
              </span>
              <input
                className="field"
                aria-label="Now"
                placeholder={`Now: ${nowHint}`}
                value={form.now}
                onChange={(event) => setUnlock({ now: event.target.value })}
              />
            </div>
          </FieldGroup>

          <button
            type="button"
            aria-expanded={details}
            onClick={() => setDetails(!details)}
            className="flex w-full items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-left font-medium text-muted hover:text-fg"
          >
            <span className="flex items-center gap-1.5">
              {details ? 'Deep details' : 'Add deep details'}
              <ChevronDown size={15} className={cn('transition-transform', details && 'rotate-180')} aria-hidden />
            </span>
            {/* Defaults applied while collapsed stay visible, so nothing is saved unseen. */}
            {!details && (
              <span className="truncate text-xs font-normal">
                {costLabel}, {STATUS_META[form.status].label}
                {signal && URL.canParse(form.sourceUrl) && `, ${new URL(form.sourceUrl).host}`}
              </span>
            )}
          </button>

          {details && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Cost">
                  <select
                    className="field"
                    value={costTier}
                    onChange={(event) => set({ costTier: event.target.value as CostTier, costLabel: '' })}
                  >
                    {(Object.keys(COST_TIER_NAMES) as CostTier[]).map((tier) => (
                      <option key={tier} value={tier}>
                        {COST_TIER_NAMES[tier]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Cost label">
                  <input
                    className="field"
                    maxLength={14}
                    placeholder={DEFAULT_COST_LABEL[costTier]}
                    value={form.costLabel}
                    onChange={(event) => set({ costLabel: event.target.value })}
                  />
                </Field>
                <Field label="Status">
                  <select
                    className="field"
                    value={form.status}
                    onChange={(event) => set({ status: event.target.value as ItemStatus })}
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {STATUS_META[status].label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {form.unlockType !== 'new_capability' && (
                <Field label="Badge text (optional)">
                  <span className="flex items-center gap-2">
                    <input
                      className="field"
                      maxLength={32}
                      placeholder="Uses before → now"
                      value={form.badge}
                      onChange={(event) => set({ badge: event.target.value })}
                    />
                    {badge && (
                      <span className="flex max-w-[50%] shrink-0">
                        <UnlockPill unlock={{ type: form.unlockType, badgeText: badge, before: '', now: '' }} />
                      </span>
                    )}
                  </span>
                </Field>
              )}
              <Field label="Best for (comma separated)">
                <input
                  className="field"
                  value={form.ideas}
                  placeholder="Landing pages, Game props"
                  onChange={(event) => set({ ideas: event.target.value })}
                />
              </Field>
              <FieldGroup label="Pairs with">
                <ItemPicker selected={form.pairsWith} excludeId={editing?.id} onChange={(pairsWith) => set({ pairsWith })} />
              </FieldGroup>
              <Field label="Reusable skill or prompt">
                <textarea
                  className="field min-h-28 font-mono text-xs leading-relaxed"
                  value={form.skillContent}
                  onChange={(event) => set({ skillContent: event.target.value })}
                />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Source link">
                  <input
                    className="field"
                    type="url"
                    placeholder="https://"
                    value={form.sourceUrl}
                    onChange={(event) => set({ sourceUrl: event.target.value })}
                  />
                </Field>
                <Field label="Replaces">
                  <select
                    className="field"
                    value={form.supersedesId}
                    onChange={(event) => set({ supersedesId: event.target.value })}
                  >
                    <option value="">Nothing</option>
                    {db.items
                      .filter((item) => item.id !== editing?.id)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                  </select>
                </Field>
              </div>
              <Field label="Hardware needed">
                <input
                  className="field"
                  value={form.hardwareNote}
                  placeholder="For local tools, e.g. 8GB VRAM"
                  onChange={(event) => set({ hardwareNote: event.target.value })}
                />
              </Field>
            </div>
          )}
        </div>
        <footer className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
          {error ? (
            <p role="alert" className="text-rose-300">
              {error}
            </p>
          ) : editing ? (
            <ConfirmButton
              label="Delete"
              confirmLabel="Click again to delete"
              className="-ml-3"
              onConfirm={async () => {
                if (await deleteItem(editing)) closeDialog();
              }}
            />
          ) : (
            <span className="text-xs text-muted">Enter to save</span>
          )}
          <button type="submit" disabled={saving} className="btn-primary">
            {editing ? 'Save changes' : 'Add to inventory'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
