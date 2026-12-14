import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as monitorsApi from '../api/monitors.js';
import ResponseChart from '../components/ResponseChart.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { Button, Card, ErrorMessage, PageSpinner, Spinner } from '../components/ui.jsx';
import { buttonClass } from '../components/styles.js';
import { useFetch } from '../hooks/useFetch.js';
import {
  formatDateTime,
  formatDuration,
  formatInterval,
  formatMs,
  formatPercent,
  timeAgo,
} from '../utils/format.js';

const REFRESH_MS = 30 * 1000;
const RANGES = ['24h', '7d', '30d'];

function StatTile({ label, value, sub }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
      <p className="text-xs font-medium text-slate-500 uppercase">{label}</p>
      <p className="text-2xl font-semibold text-slate-900">{value}</p>
      {sub && <p className="text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

// A row of toggle buttons. It used tab roles before, but a real tab widget also
// needs a tab panel and arrow-key navigation (Code0 review, activity 5); plain
// buttons with aria-pressed describe what this actually is.
function RangePicker({ value, onChange }) {
  return (
    <div
      className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5"
      role="group"
      aria-label="Time range"
    >
      {RANGES.map((range) => (
        <button
          key={range}
          type="button"
          aria-pressed={value === range}
          onClick={() => onChange(range)}
          className={`rounded px-3 py-1 text-sm font-medium ${
            value === range
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          {range}
        </button>
      ))}
    </div>
  );
}

function ChecksTable({ checks }) {
  if (!checks?.length) return <p className="text-sm text-slate-500">No checks yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500 uppercase">
          <tr>
            <th className="py-2 pr-4 font-medium">Time</th>
            <th className="py-2 pr-4 font-medium">Result</th>
            <th className="py-2 pr-4 font-medium">Response</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {checks.map((check) => (
            <tr key={check.id}>
              <td className="py-2 pr-4 whitespace-nowrap text-slate-600">
                {timeAgo(check.checkedAt)}
              </td>
              <td className="py-2 pr-4">
                <span className={check.ok ? 'text-emerald-700' : 'text-red-700'}>
                  {check.ok ? '✓' : '✕'} {check.statusCode ?? '—'}
                </span>
                {check.error && <p className="text-xs text-slate-500">{check.error}</p>}
              </td>
              <td className="py-2 pr-4 whitespace-nowrap text-slate-600">
                {formatMs(check.responseTimeMs)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IncidentList({ incidents }) {
  if (!incidents?.length) {
    return <p className="text-sm text-slate-500">No incidents. Nice.</p>;
  }
  return (
    <ul className="space-y-3">
      {incidents.map((incident) => {
        const open = !incident.resolvedAt;
        return (
          <li key={incident.id} className="border-l-2 pl-3 text-sm border-slate-200">
            <p className="font-medium">
              {open ? (
                <span className="text-red-700">
                  Ongoing for {formatDuration(Date.now() - new Date(incident.startedAt))}
                </span>
              ) : (
                <span className="text-slate-800">
                  Down for {formatDuration(incident.durationMs)}
                </span>
              )}
            </p>
            <p className="text-xs text-slate-500">
              {formatDateTime(incident.startedAt)}
              {!open && ` → ${formatDateTime(incident.resolvedAt)}`}
            </p>
            <p className="text-xs text-slate-500">{incident.cause}</p>
          </li>
        );
      })}
    </ul>
  );
}

export default function MonitorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [range, setRange] = useState('24h');
  const [busy, setBusy] = useState(null); // which action is running: 'check' | 'pause' | 'delete'
  const [notice, setNotice] = useState(null); // { ok, text } after an action

  const monitor = useFetch(() => monitorsApi.getMonitor(id), id, { refreshMs: REFRESH_MS });
  const stats = useFetch(() => monitorsApi.getStats(id, range), `${id}:${range}`, {
    refreshMs: REFRESH_MS,
  });
  const checks = useFetch(() => monitorsApi.getChecks(id, 20), id, { refreshMs: REFRESH_MS });
  const incidents = useFetch(() => monitorsApi.getIncidents(id, 10), id, { refreshMs: REFRESH_MS });

  const reloadAll = () =>
    Promise.all([monitor.reload(), stats.reload(), checks.reload(), incidents.reload()]);

  // Runs a button's action, shows its result, and refreshes the page data.
  const run = async (name, action) => {
    setBusy(name);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setNotice({ ok: false, text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const handleCheckNow = () =>
    run('check', async () => {
      const { check } = await monitorsApi.checkNow(id);
      setNotice(
        check.ok
          ? {
              ok: true,
              text: `Up: status ${check.statusCode} in ${formatMs(check.responseTimeMs)}`,
            }
          : { ok: false, text: `Check failed: ${check.error}` },
      );
      await reloadAll();
    });

  const handlePauseToggle = () =>
    run('pause', async () => {
      const updated = monitor.data.isPaused
        ? await monitorsApi.resumeMonitor(id)
        : await monitorsApi.pauseMonitor(id);
      monitor.setData(updated);
    });

  const handleDelete = () => {
    const sure = window.confirm(
      `Delete "${monitor.data.name}"? Its check history and incidents are deleted too. This can't be undone.`,
    );
    if (!sure) return;
    run('delete', async () => {
      await monitorsApi.deleteMonitor(id);
      navigate('/', { replace: true });
    });
  };

  if (monitor.loading && !monitor.data) return <PageSpinner />;
  if (monitor.error && !monitor.data) {
    return (
      <div className="space-y-4">
        <Link to="/" className="text-sm text-slate-500 hover:text-slate-800">
          ← Monitors
        </Link>
        <ErrorMessage
          error={monitor.error}
          onRetry={monitor.error.status === 404 ? null : monitor.reload}
        />
      </div>
    );
  }

  const m = monitor.data;
  const s = stats.data;

  return (
    <section className="space-y-6">
      <div>
        <Link to="/" className="text-sm text-slate-500 hover:text-slate-800">
          ← Monitors
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h1 className="truncate text-2xl font-bold">{m.name}</h1>
              <StatusBadge status={m.status} isPaused={m.isPaused} />
            </div>
            <a
              href={m.url}
              target="_blank"
              rel="noreferrer"
              className="block truncate text-sm text-slate-500 hover:text-emerald-700"
            >
              {m.method} {m.url}
            </a>
            <p className="text-xs text-slate-500">
              Every {formatInterval(m.intervalSec)} · expects {m.expectedStatus} · down after{' '}
              {m.failureThreshold} failed check{m.failureThreshold > 1 ? 's' : ''} · last checked{' '}
              {timeAgo(m.lastCheckedAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={handleCheckNow} disabled={busy !== null}>
              {busy === 'check' && <Spinner className="h-4 w-4 text-white" />}
              Check now
            </Button>
            <Button variant="secondary" onClick={handlePauseToggle} disabled={busy !== null}>
              {m.isPaused ? 'Resume' : 'Pause'}
            </Button>
            <Link to={`/monitors/${id}/edit`} className={buttonClass('secondary')}>
              Edit
            </Link>
            <Button variant="danger" onClick={handleDelete} disabled={busy !== null}>
              Delete
            </Button>
          </div>
        </div>
        {notice && (
          <p
            role="status"
            className={`mt-3 rounded-md px-3 py-2 text-sm ${
              notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
            }`}
          >
            {notice.text}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Performance</h2>
        <RangePicker value={range} onChange={setRange} />
      </div>

      {stats.error && !s ? (
        <ErrorMessage error={stats.error} onRetry={stats.reload} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              label="Uptime"
              value={formatPercent(s?.uptimePercent)}
              sub={s ? `${s.totalChecks} check${s.totalChecks === 1 ? '' : 's'}` : '…'}
            />
            <StatTile label="Avg response" value={formatMs(s?.avgResponseMs)} />
            <StatTile
              label="p95 response"
              value={formatMs(s?.p95ResponseMs)}
              sub="95% of checks were faster"
            />
            <StatTile
              label="Downtime"
              value={s ? formatDuration(s.incidents.totalDowntimeMs) : '—'}
              sub={s ? `${s.incidents.count} incident${s.incidents.count === 1 ? '' : 's'}` : '…'}
            />
          </div>
          <Card>
            {stats.loading && !s ? (
              <PageSpinner />
            ) : (
              <ResponseChart series={s?.series} range={range} />
            )}
          </Card>
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <h2 className="mb-3 font-semibold">Recent checks</h2>
          {checks.error && !checks.data ? (
            <ErrorMessage error={checks.error} onRetry={checks.reload} />
          ) : (
            <ChecksTable checks={checks.data} />
          )}
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="mb-3 font-semibold">Incidents</h2>
          {incidents.error && !incidents.data ? (
            <ErrorMessage error={incidents.error} onRetry={incidents.reload} />
          ) : (
            <IncidentList incidents={incidents.data} />
          )}
        </Card>
      </div>
    </section>
  );
}
