import { AlertTriangle, Check, X } from 'lucide-react';
import { useApp } from '../state/AppContext';

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex max-w-lg animate-rise items-center gap-2.5 rounded-xl border border-line bg-elevated px-4 py-2.5 shadow-2xl"
        >
          {toast.tone === 'ok' ? (
            <Check size={15} className="shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle size={15} className="shrink-0 text-rose-400" />
          )}
          <span className="min-w-0 break-words">{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              className="rounded font-semibold text-emerald-400 hover:text-emerald-300"
              onClick={() => {
                toast.action?.run();
                dismissToast(toast.id);
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss"
            className="rounded text-muted hover:text-fg"
            onClick={() => dismissToast(toast.id)}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
