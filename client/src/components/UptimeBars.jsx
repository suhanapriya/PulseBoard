import { formatPercent } from '../utils/format.js';

function barColor(uptime) {
  if (uptime === null) return 'bg-slate-200'; // no checks that day
  if (uptime >= 99.5) return 'bg-emerald-500';
  if (uptime >= 95) return 'bg-amber-400';
  return 'bg-red-500';
}

// One bar per day, oldest on the left: the classic status-page uptime strip.
// Each bar is a list item with an aria-label, so screen readers can read the
// values. `title` alone only shows on mouse hover (Code0 review, activity 5).
export default function UptimeBars({ daily }) {
  return (
    <div>
      <ul
        className="flex h-8 gap-[2px]"
        aria-label={`Daily uptime for the last ${daily.length} days`}
      >
        {daily.map(({ date, uptimePercent }) => {
          const label = `${date}: ${uptimePercent === null ? 'no data' : formatPercent(uptimePercent)}`;
          return (
            <li
              key={date}
              className={`flex-1 rounded-sm ${barColor(uptimePercent)}`}
              title={label}
              aria-label={label}
            />
          );
        })}
      </ul>
      <div className="mt-1 flex justify-between text-xs text-slate-400">
        <span>{daily.length} days ago</span>
        <span>Today</span>
      </div>
    </div>
  );
}
