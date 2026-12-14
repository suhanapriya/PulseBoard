import { useParams } from 'react-router-dom';
import { getStatusPage } from '../api/status.js';
import StatusBadge from '../components/StatusBadge.jsx';
import UptimeBars from '../components/UptimeBars.jsx';
import { ErrorMessage, PageSpinner } from '../components/ui.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { formatDateTime, formatDuration, formatPercent, timeAgo } from '../utils/format.js';

const REFRESH_MS = 60 * 1000;

const OVERALL = {
  operational: { text: 'All systems operational', classes: 'bg-emerald-600' },
  degraded: { text: 'Some systems are down', classes: 'bg-amber-500' },
  down: { text: 'All systems are down', classes: 'bg-red-600' },
  unknown: { text: 'Waiting for the first checks', classes: 'bg-slate-500' },
};

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <main className="mx-auto max-w-3xl px-4 py-10">{children}</main>
      <footer className="pb-8 text-center text-xs text-slate-400">
        Powered by{' '}
        <a href="/" className="font-medium hover:text-slate-600">
          PulseBoard
        </a>
      </footer>
    </div>
  );
}

// Read-only page anyone with the link can open, no login. The API only sends
// public information: names, status and uptime (no URLs or error details).
export default function PublicStatus() {
  const { slug } = useParams();
  const { data, error, loading, reload } = useFetch(() => getStatusPage(slug), slug, {
    refreshMs: REFRESH_MS,
  });

  if (loading && !data) {
    return (
      <Shell>
        <PageSpinner label="Loading status…" />
      </Shell>
    );
  }

  if (error && !data) {
    return (
      <Shell>
        {error.status === 404 ? (
          <div className="py-16 text-center">
            <h1 className="mb-2 text-2xl font-bold">Status page not found</h1>
            <p className="text-slate-500">Check the link and try again.</p>
          </div>
        ) : (
          <ErrorMessage error={error} onRetry={reload} />
        )}
      </Shell>
    );
  }

  const overall = OVERALL[data.overall] ?? OVERALL.unknown;

  return (
    <Shell>
      <header className="mb-8">
        <p className="text-sm text-slate-500">Status page</p>
        <h1 className="text-3xl font-bold">{data.page.name}</h1>
      </header>

      <div
        className={`mb-8 rounded-lg px-5 py-4 text-lg font-semibold text-white ${overall.classes}`}
      >
        {overall.text}
      </div>

      {data.monitors.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-6 text-center text-slate-500">
          No services are being monitored yet.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {data.monitors.map((monitor, index) => (
            // The public API has no ids, and two monitors can share a name.
            <li key={`${index}-${monitor.name}`} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">{monitor.name}</h2>
                <div className="flex items-center gap-3 text-sm text-slate-500">
                  <span>{formatPercent(monitor.uptime24h)} in the last 24 h</span>
                  <StatusBadge status={monitor.status} isPaused={monitor.status === 'paused'} />
                </div>
              </div>
              <UptimeBars daily={monitor.daily} />
            </li>
          ))}
        </ul>
      )}

      <section className="mt-10">
        <h2 className="mb-3 text-lg font-semibold">Recent incidents</h2>
        {data.recentIncidents.length === 0 ? (
          <p className="text-sm text-slate-500">No incidents reported.</p>
        ) : (
          <ul className="space-y-3">
            {data.recentIncidents.map((incident) => (
              <li
                key={incident.id}
                className="rounded-lg border border-slate-200 bg-white p-4 text-sm"
              >
                <p className="font-medium">
                  {incident.monitorName}{' '}
                  {incident.resolvedAt ? (
                    <span className="text-slate-500">
                      was down for {formatDuration(incident.durationMs)}
                    </span>
                  ) : (
                    <span className="text-red-700">is down</span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {formatDateTime(incident.startedAt)}
                  {incident.resolvedAt && ` → ${formatDateTime(incident.resolvedAt)}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-8 text-center text-xs text-slate-400">Updated {timeAgo(data.generatedAt)}</p>
    </Shell>
  );
}
