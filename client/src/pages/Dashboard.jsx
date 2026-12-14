import { Link } from 'react-router-dom';
import { listMonitors } from '../api/monitors.js';
import MonitorCard from '../components/MonitorCard.jsx';
import { Card, ErrorMessage, PageSpinner } from '../components/ui.jsx';
import { buttonClass } from '../components/styles.js';
import { useAuth } from '../hooks/useAuth.js';
import { useFetch } from '../hooks/useFetch.js';

const REFRESH_MS = 30 * 1000; // the checker runs every 30 s, so refresh at the same pace

function Summary({ monitors }) {
  const count = (fn) => monitors.filter(fn).length;
  const items = [
    { label: 'Monitors', value: monitors.length, color: 'text-slate-900' },
    {
      label: 'Up',
      value: count((m) => !m.isPaused && m.status === 'up'),
      color: 'text-emerald-600',
    },
    {
      label: 'Down',
      value: count((m) => !m.isPaused && m.status === 'down'),
      color: 'text-red-600',
    },
    { label: 'Paused', value: count((m) => m.isPaused), color: 'text-amber-600' },
  ];
  return (
    <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map(({ label, value, color }) => (
        <div key={label} className="rounded-lg border border-slate-200 bg-white px-4 py-3">
          <dt className="text-xs font-medium text-slate-500 uppercase">{label}</dt>
          <dd className={`text-2xl font-semibold ${color}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function EmptyState() {
  return (
    <Card className="py-12 text-center">
      <h2 className="mb-2 text-lg font-semibold">No monitors yet</h2>
      <p className="mx-auto mb-6 max-w-sm text-sm text-slate-500">
        Add the URL of an API or website and PulseBoard will check it around the clock, keep its
        response times and open an incident when it goes down.
      </p>
      <Link to="/monitors/new" className={buttonClass('primary')}>
        Add your first monitor
      </Link>
    </Card>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const {
    data: monitors,
    error,
    loading,
    reload,
  } = useFetch(listMonitors, 'monitors', {
    refreshMs: REFRESH_MS,
  });

  let content;
  if (loading && !monitors) content = <PageSpinner label="Loading monitors…" />;
  else if (error && !monitors) content = <ErrorMessage error={error} onRetry={reload} />;
  else if (monitors.length === 0) content = <EmptyState />;
  else
    content = (
      <>
        <Summary monitors={monitors} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {monitors.map((monitor) => (
            <MonitorCard key={monitor.id} monitor={monitor} />
          ))}
        </div>
      </>
    );

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Monitors</h1>
          <p className="text-sm text-slate-500">
            Your public status page:{' '}
            <a
              href={`/status/${user.statusSlug}`}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-emerald-700 hover:underline"
            >
              /status/{user.statusSlug}
            </a>
          </p>
        </div>
        <Link to="/monitors/new" className={buttonClass('primary')}>
          + Add monitor
        </Link>
      </div>
      {/* Background refresh failed but we still have data: keep it and show a note */}
      {error && monitors && (
        <div className="mb-4">
          <ErrorMessage error={error} onRetry={reload} />
        </div>
      )}
      {content}
    </section>
  );
}
