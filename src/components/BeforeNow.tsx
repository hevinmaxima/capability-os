/** The leverage at a glance: muted red "before" beside emerald "now". */
export function BeforeNow({ before, now }: { before: string; now: string }) {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-line">
      <div className="bg-rose-500/[0.07] p-3">
        <div className="mb-1 text-xs font-semibold text-rose-300/80">Before</div>
        <p className="text-sm leading-snug text-muted">{before || 'Not recorded'}</p>
      </div>
      <div className="border-l border-line bg-emerald-500/10 p-3">
        <div className="mb-1 text-xs font-semibold text-emerald-300">Now</div>
        <p className="text-sm leading-snug text-fg">{now || 'Not recorded'}</p>
      </div>
    </div>
  );
}
