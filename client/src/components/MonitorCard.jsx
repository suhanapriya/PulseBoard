import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge.jsx';
import { formatInterval, timeAgo } from '../utils/format.js';

const BORDER = {
  up: 'border-l-emerald-500',
  down: 'border-l-red-500',
  pending: 'border-l-slate-300',
  paused: 'border-l-amber-400',
};

export default function MonitorCard({ monitor }) {
  const state = monitor.isPaused ? 'paused' : monitor.status;
  return (
    <Link
      to={`/monitors/${monitor.id}`}
      className={`block rounded-lg border border-l-4 border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md ${BORDER[state]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="truncate font-semibold text-slate-900">{monitor.name}</h2>
        <StatusBadge status={monitor.status} isPaused={monitor.isPaused} />
      </div>
      <p className="mt-1 truncate text-sm text-slate-500" title={monitor.url}>
        {monitor.url}
      </p>
      <p className="mt-3 text-xs text-slate-500">
        Every {formatInterval(monitor.intervalSec)} · checked {timeAgo(monitor.lastCheckedAt)}
      </p>
    </Link>
  );
}
