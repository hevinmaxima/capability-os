import { Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useOverlay } from '../lib/useOverlay';
import { useApp } from '../state/AppContext';

interface Pending {
  fileName: string;
  data: unknown;
  items: number;
  showcases: number;
}

export function BackupPopover({ onClose }: { onClose: () => void }) {
  const { db, importDatabase, toast } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  useOverlay(ref, onClose);

  const readFile = async (file: File) => {
    try {
      const data = JSON.parse((await file.text()).replace(/^\uFEFF/, '')) as { items?: unknown; showcases?: unknown };
      if (!Array.isArray(data?.items) || !Array.isArray(data.showcases)) throw new Error();
      setPending({ fileName: file.name, data, items: data.items.length, showcases: data.showcases.length });
    } catch {
      toast(`${file.name} is not a CapabilityOS backup`, { tone: 'error' });
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-label="Backup and restore"
        tabIndex={-1}
        className="absolute bottom-2 left-full z-50 ml-2 w-72 animate-rise space-y-3 rounded-xl border border-line bg-elevated p-4 shadow-2xl outline-none"
      >
        {pending ? (
          <>
            <p>
              Replace your {db.items.length} items and {db.showcases.length} showcases with {pending.items} items and{' '}
              {pending.showcases} showcases from <span className="break-all font-medium">{pending.fileName}</span>?
            </p>
            <p className="text-xs text-muted">Your current data is saved to the backups folder first.</p>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-primary flex-1"
                onClick={async () => {
                  if (await importDatabase(pending.data)) onClose();
                  else setPending(null);
                }}
              >
                Replace
              </button>
              <button type="button" className="btn-ghost" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <a href="/api/export" download className="btn-secondary w-full bg-surface">
              <Download size={15} aria-hidden /> Export JSON
            </a>
            <button type="button" className="btn-secondary w-full bg-surface" onClick={() => fileInput.current?.click()}>
              <Upload size={15} aria-hidden /> Import JSON
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              className="hidden"
              aria-label="Backup file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void readFile(file);
              }}
            />
            <p className="text-xs text-muted">
              Daily backups are kept for 30 days of changes in <code className="font-mono">data/backups</code>.
            </p>
          </>
        )}
      </div>
    </>
  );
}
