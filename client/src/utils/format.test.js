import { formatDuration, formatInterval, formatMs, formatPercent, timeAgo } from './format.js';

describe('formatPercent', () => {
  it.each([
    [100, '100%'],
    [99.9, '99.90%'],
    [0, '0%'],
    [0.5, '0.50%'],
    [null, '—'],
    [undefined, '—'],
  ])('%s -> %s', (input, expected) => expect(formatPercent(input)).toBe(expected));
});

describe('formatMs', () => {
  it.each([
    [245, '245 ms'],
    [999, '999 ms'],
    [1830, '1.83 s'],
    [null, '—'],
  ])('%s -> %s', (input, expected) => expect(formatMs(input)).toBe(expected));
});

describe('formatDuration', () => {
  const s = 1000;
  it.each([
    [45 * s, '45s'],
    [12 * 60 * s, '12m'],
    [(12 * 60 + 5) * s, '12m 5s'],
    [(3 * 3600 + 20 * 60) * s, '3h 20m'],
    [(2 * 86400 + 4 * 3600) * s, '2d 4h'],
    [null, '—'],
  ])('%s ms -> %s', (input, expected) => expect(formatDuration(input)).toBe(expected));
});

describe('timeAgo', () => {
  const now = new Date('2026-12-14T12:00:00Z').getTime();
  it.each([
    [null, 'never'],
    ['2026-12-14T11:59:58Z', 'just now'],
    ['2026-12-14T11:59:18Z', '42s ago'],
    ['2026-12-14T11:55:00Z', '5m ago'],
    ['2026-12-14T09:00:00Z', '3h ago'],
    ['2026-12-12T12:00:00Z', '2d ago'],
  ])('%s -> %s', (date, expected) => expect(timeAgo(date, now)).toBe(expected));
});

describe('formatInterval', () => {
  it.each([
    [30, '30 s'],
    [60, '1 min'],
    [300, '5 min'],
    [3600, '1 h'],
  ])('%s -> %s', (input, expected) => expect(formatInterval(input)).toBe(expected));
});
