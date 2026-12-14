import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMs, formatPercent } from '../utils/format.js';

// 24h shows clock times; 7d and 30d show dates.
function tickLabel(time, range) {
  const date = new Date(time);
  return range === '24h'
    ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-slate-900">{new Date(point.time).toLocaleString()}</p>
      <p className="text-slate-600">Avg response: {formatMs(point.avgResponseMs)}</p>
      <p className="text-slate-600">
        Uptime: {formatPercent(point.uptimePercent)} ({point.checks} checks)
      </p>
    </div>
  );
}

// Average response time over the chosen range, from the stats API's `series`.
export default function ResponseChart({ series, range }) {
  if (!series?.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-md bg-slate-50 text-sm text-slate-500">
        No checks in this period yet.
      </div>
    );
  }

  return (
    <div className="h-64" role="img" aria-label="Average response time chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="responseFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
              <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="time"
            tickFormatter={(t) => tickLabel(t, range)}
            tick={{ fontSize: 12, fill: '#64748b' }}
            tickLine={false}
            axisLine={false}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={(v) => `${v} ms`}
            tick={{ fontSize: 12, fill: '#64748b' }}
            tickLine={false}
            axisLine={false}
            width={64}
          />
          <Tooltip content={<ChartTooltip />} />
          {/* connectNulls: periods where every check failed have no response time */}
          <Area
            type="monotone"
            dataKey="avgResponseMs"
            stroke="#059669"
            strokeWidth={2}
            fill="url(#responseFill)"
            connectNulls
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
