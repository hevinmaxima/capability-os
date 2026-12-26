import type { ReactNode } from 'react';

/** Labels a single input. Use FieldGroup when the control is a set of buttons. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1.5">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="space-y-1.5">
      <div className="label">{label}</div>
      {children}
    </div>
  );
}
