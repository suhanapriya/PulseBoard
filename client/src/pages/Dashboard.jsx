import { useEffect, useState } from 'react';
import { getHealth } from '../api/health.js';

// Placeholder dashboard: proves the client can reach the API.
// Replace with the monitor list once the monitors API exists.
export default function Dashboard() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getHealth()
      .then(setHealth)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section>
      <h1 className="mb-6 text-2xl font-bold">Dashboard</h1>

      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-2 font-semibold">API status</h2>
        {loading && <p className="text-slate-500">Checking…</p>}
        {error && <p className="text-red-600">{error}</p>}
        {health && (
          <p>
            <span className="font-medium text-emerald-600">{health.status}</span>
            {' · database '}
            <span className={health.db === 'connected' ? 'text-emerald-600' : 'text-red-600'}>
              {health.db}
            </span>
          </p>
        )}
      </div>
    </section>
  );
}
