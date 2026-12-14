import { formatPercent } from '../utils/format.js';

function barColor(uptime) {
  if (uptime === null) return 'bg-slate-200'; // no checks that day
  if (uptime >= 99.5) return 'bg-emerald-500';
  if (uptime >= 95) return 'bg-amber-400';
  return 'bg-red-500';
}

// One bar per day, oldest on the left: the classic status-page uptime strip.
export default function UptimeBars({ daily }) {
  return (
    <div>
      <div className="flex h-8 gap-[2px]" aria-label="Daily uptime for the last 30 days">
        {daily.map(({ date, uptimePercent }) => (
          <div
            key={date}
            className={`flex-1 rounded-sm ${barColor(uptimePercent)}`}
            title={`${date}: ${uptimePercent === null ? 'no data' : formatPercent(uptimePercent)}`}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-400">
        <span>{daily.length} days ago</span>
        <span>Today</span>
      </div>
    </div>
  );
}
