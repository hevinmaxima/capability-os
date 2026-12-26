import { Plus, Trash2, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { cn } from '../lib/meta';
import { defaultSourceName } from '../lib/signals';
import { useOverlay } from '../lib/useOverlay';
import { useApp } from '../state/AppContext';
import type { OllamaConfig, SignalSourceConfig, SourceResult } from '../types/signals';
import { Field } from './Field';
import { Segmented } from './pills';
import { SourceIcon } from './SourceIcon';

const CUSTOM_PREFIX = 'custom-';

const FEED_KINDS = [
  { value: 'rss', label: 'RSS feed' },
  { value: 'github', label: 'GitHub search' },
] as const;
type FeedKind = (typeof FEED_KINDS)[number]['value'];

function Switch({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors', checked ? 'bg-emerald-500' : 'bg-zinc-700')}
    >
      <span className={cn('absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform', checked && 'translate-x-4')} />
    </button>
  );
}

function SourceRow({ source, result, onToggle, onRemove }: {
  source: SignalSourceConfig;
  result?: SourceResult;
  onToggle: (enabled: boolean) => void;
  onRemove?: () => void;
}) {
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <SourceIcon type={source.type} name={source.type} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium" title={source.urlOrQuery}>
          {source.name}
        </span>
        {source.enabled && result?.error && <span className="block text-xs text-rose-300">{result.error}</span>}
      </span>
      {source.enabled && result?.ok && <span className="shrink-0 text-xs text-muted">{result.found} found</span>}
      {onRemove && (
        <button type="button" className="btn-ghost px-1.5 py-1" aria-label={`Remove ${source.name}`} onClick={onRemove}>
          <Trash2 size={14} aria-hidden />
        </button>
      )}
      <Switch checked={source.enabled} label={source.name} onChange={onToggle} />
    </li>
  );
}

function AddSource({ onAdd }: { onAdd: (source: SignalSourceConfig) => Promise<boolean> }) {
  const [kind, setKind] = useState<FeedKind>('rss');
  const [target, setTarget] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = target.trim();
    if (kind === 'rss' && !(/^https?:\/\//i.test(value) && URL.canParse(value))) return setError('Paste a full feed link, starting with https://');
    if (!value) return setError('Type a search, for example topic:comfyui');
    const added = await onAdd({
      id: `${CUSTOM_PREFIX}${crypto.randomUUID()}`,
      name: name.trim() || defaultSourceName(kind, value),
      type: kind,
      enabled: true,
      urlOrQuery: value,
    });
    if (!added) return;
    setTarget('');
    setName('');
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-xl border border-line p-3">
      <Segmented
        label="Kind of source"
        options={FEED_KINDS}
        value={kind}
        onChange={(next) => {
          setKind(next);
          setError('');
        }}
      />
      <Field label={kind === 'rss' ? 'Feed link' : 'Search'}>
        <input
          className="field"
          value={target}
          placeholder={kind === 'rss' ? 'https://example.com/feed.xml' : 'topic:comfyui OR "motion capture"'}
          onChange={(event) => {
            setTarget(event.target.value);
            setError('');
          }}
        />
      </Field>
      <Field label="Name (optional)">
        <input className="field" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <p role="alert" className="text-xs text-rose-300">
          {error}
        </p>
        <button type="submit" className="btn-secondary">
          <Plus size={14} aria-hidden /> Add source
        </button>
      </div>
    </form>
  );
}

function OllamaSettings({ config, onSave }: { config: OllamaConfig; onSave: (config: OllamaConfig) => Promise<boolean> }) {
  const [draft, setDraft] = useState(config);
  const commit = async () => {
    const next = { ...config, baseUrl: draft.baseUrl.trim(), model: draft.model.trim() };
    if (next.baseUrl === config.baseUrl && next.model === config.model) return;
    if (!(await onSave(next))) setDraft(config);
  };
  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-medium">Clearer summaries with Ollama</div>
          <p className="text-xs text-muted">Rewrites new signals on this computer. Skipped when Ollama is not running.</p>
        </div>
        <Switch
          checked={config.enabled}
          label="Clearer summaries with Ollama"
          onChange={(enabled) => void onSave({ ...config, enabled })}
        />
      </div>
      {config.enabled && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Address">
            <input
              className="field"
              value={draft.baseUrl}
              onChange={(event) => setDraft({ ...draft, baseUrl: event.target.value })}
              onBlur={() => void commit()}
            />
          </Field>
          <Field label="Model">
            <input
              className="field"
              value={draft.model}
              onChange={(event) => setDraft({ ...draft, model: event.target.value })}
              onBlur={() => void commit()}
            />
          </Field>
        </div>
      )}
    </div>
  );
}

export function SourcesDrawer() {
  const { radar, closeDialog } = useApp();
  const ref = useRef<HTMLElement>(null);
  useOverlay(ref, closeDialog);
  const { data } = radar;
  if (!data) return null;
  const { sources } = data;

  return (
    <>
      <div className="fixed inset-0 z-30 animate-fade-in bg-black/50" onClick={closeDialog} />
      <aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Radar sources"
        tabIndex={-1}
        className="fixed inset-y-0 right-0 z-40 flex w-full animate-slide-in flex-col border-l border-line bg-surface shadow-2xl outline-none sm:w-[460px]"
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-base font-semibold">Radar sources</h2>
          <button type="button" className="btn-ghost -mr-2 px-2" aria-label="Close" onClick={closeDialog}>
            <X size={16} />
          </button>
        </header>
        <div className="space-y-6 overflow-y-auto p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-medium">Update once a day</div>
              <p className="text-xs text-muted">Syncs in the background when you open the app.</p>
            </div>
            <Switch
              checked={data.autoSyncDailyOnOpen}
              label="Update once a day"
              onChange={(autoSyncDailyOnOpen) => void radar.configure({ autoSyncDailyOnOpen })}
            />
          </div>
          <section className="space-y-2">
            <h3 className="font-semibold">Sources</h3>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {sources.map((source) => (
                <SourceRow
                  key={source.id}
                  source={source}
                  result={radar.sourceResults.find((result) => result.sourceId === source.id)}
                  onToggle={(enabled) =>
                    void radar.configure({ sources: sources.map((other) => (other.id === source.id ? { ...other, enabled } : other)) })
                  }
                  onRemove={
                    source.id.startsWith(CUSTOM_PREFIX)
                      ? () => void radar.configure({ sources: sources.filter((other) => other.id !== source.id) })
                      : undefined
                  }
                />
              ))}
            </ul>
          </section>
          <section className="space-y-2">
            <h3 className="font-semibold">Add your own</h3>
            <AddSource onAdd={(source) => radar.configure({ sources: [...sources, source] })} />
          </section>
          <section className="space-y-2">
            <h3 className="font-semibold">Local AI (optional)</h3>
            <OllamaSettings config={data.ollamaConfig} onSave={(ollamaConfig) => radar.configure({ ollamaConfig })} />
          </section>
        </div>
      </aside>
    </>
  );
}
