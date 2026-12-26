import { useEffect, useState } from 'react';
import { cn } from '../lib/meta';

/** Deletes need a second click; the prompt resets itself after a few seconds. */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  className,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  className?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return (
    <button
      type="button"
      onClick={() => (armed ? onConfirm() : setArmed(true))}
      className={cn('btn-ghost', armed && 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 hover:text-rose-200', className)}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}
