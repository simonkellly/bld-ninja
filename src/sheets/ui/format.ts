export const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

/** "today", "3 days ago", "2 months ago", "last year". */
export function formatAgo(timestamp: number, now = Date.now()) {
  const days = Math.round((timestamp - now) / 86_400_000);
  if (days > -1) return 'today';
  if (days > -30) return relative.format(days, 'day');
  if (days > -365) return relative.format(Math.round(days / 30), 'month');
  return relative.format(Math.round(days / 365), 'year');
}
