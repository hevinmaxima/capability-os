export const RADAR_GROUPS = ['Today', 'This Week', 'This Month', 'Earlier'] as const;
export type RadarGroup = (typeof RADAR_GROUPS)[number];

/** Whole calendar days between two dates in local time (DST-safe). */
export function daysBetween(iso: string, now: Date): number {
  const date = new Date(iso);
  const midnight = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((midnight(now) - midnight(date)) / 86_400_000);
}

/** Rolling windows (7 and 30 days), so entries do not jump groups every Monday or on the 1st. */
export function radarGroup(iso: string, now: Date): RadarGroup {
  const days = daysBetween(iso, now);
  if (days <= 0) return 'Today';
  if (days < 7) return 'This Week';
  if (days < 30) return 'This Month';
  return 'Earlier';
}

export function shortDate(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function timeAgo(iso: string, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}
