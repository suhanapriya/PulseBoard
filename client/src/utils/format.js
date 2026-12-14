const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const isMissing = (value) => value === null || value === undefined || Number.isNaN(value);

// 99.9 -> "99.90%", 100 -> "100%", 0 -> "0%", null -> "—"
export function formatPercent(value) {
  if (isMissing(value)) return '—';
  return value === 100 || value === 0 ? `${value}%` : `${value.toFixed(2)}%`;
}

// 245 -> "245 ms", 1830 -> "1.83 s"
export function formatMs(ms) {
  if (isMissing(ms)) return '—';
  return ms < SECOND ? `${Math.round(ms)} ms` : `${(ms / SECOND).toFixed(2)} s`;
}

// Length of an outage: 45s, 12m 5s, 3h 20m, 2d 4h
export function formatDuration(ms) {
  if (isMissing(ms)) return '—';
  if (ms < MINUTE) return `${Math.round(ms / SECOND)}s`;
  if (ms < HOUR) {
    const m = Math.floor(ms / MINUTE);
    const s = Math.round((ms % MINUTE) / SECOND);
    return s ? `${m}m ${s}s` : `${m}m`;
  }
  if (ms < DAY) {
    const h = Math.floor(ms / HOUR);
    const m = Math.round((ms % HOUR) / MINUTE);
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  const d = Math.floor(ms / DAY);
  const h = Math.round((ms % DAY) / HOUR);
  return h ? `${d}d ${h}h` : `${d}d`;
}

// "just now", "42s ago", "5m ago", "3h ago", "2d ago"
export function timeAgo(date, now = Date.now()) {
  if (!date) return 'never';
  const diff = now - new Date(date).getTime();
  if (diff < 5 * SECOND) return 'just now';
  if (diff < MINUTE) return `${Math.floor(diff / SECOND)}s ago`;
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}h ago`;
  return `${Math.floor(diff / DAY)}d ago`;
}

// Full local date and time, e.g. "14 Dec 2026, 18:05"
export function formatDateTime(date) {
  if (!date) return '—';
  return new Date(date).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// 60 -> "1 min", 30 -> "30 s", 3600 -> "1 h"
export function formatInterval(seconds) {
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${seconds / 60} min`;
  return `${seconds / 3600} h`;
}
