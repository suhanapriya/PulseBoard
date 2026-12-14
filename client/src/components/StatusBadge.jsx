const STYLES = {
  up: {
    label: 'Up',
    classes: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    dot: 'bg-emerald-500',
  },
  down: { label: 'Down', classes: 'bg-red-50 text-red-700 ring-red-600/20', dot: 'bg-red-500' },
  pending: {
    label: 'Pending',
    classes: 'bg-slate-50 text-slate-600 ring-slate-500/20',
    dot: 'bg-slate-400',
  },
  paused: {
    label: 'Paused',
    classes: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    dot: 'bg-amber-500',
  },
};

// Colored pill for a monitor's status. Pass isPaused to show "Paused" over the last status.
export default function StatusBadge({ status, isPaused = false }) {
  const { label, classes, dot } = STYLES[isPaused ? 'paused' : status] ?? STYLES.pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${classes}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}
