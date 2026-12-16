import type { TransactionRow } from '@/api/db';
import { MONTHS_SHORT, WEEKDAYS_SHORT } from '@/utils/dates';

/** Local YYYY-MM-DD. */
export function dayKey(ts: number | Date): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/**
 * Consecutive days with at least one log. A streak stays alive until the end
 * of today: if you logged yesterday but not yet today it still counts, and
 * `atRisk` tells the UI to nudge you.
 */
export function loggingStreak(activeDays: string[], now: Date = new Date()) {
  const set = new Set(activeDays);
  const today = dayKey(now);
  const loggedToday = set.has(today);
  let cursor = loggedToday ? now : addDays(now, -1);
  let count = 0;
  while (set.has(dayKey(cursor))) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return { count, loggedToday, atRisk: count > 0 && !loggedToday };
}

export type DaySection<T = TransactionRow> = { key: string; title: string; items: T[] };

export function dayTitle(key: string, now: Date = new Date()): string {
  if (key === dayKey(now)) return 'Today';
  if (key === dayKey(addDays(now, -1))) return 'Yesterday';
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  // Built by hand: Intl output differs between Hermes and JSC/V8.
  const base = `${WEEKDAYS_SHORT[date.getDay()]} ${d} ${MONTHS_SHORT[m - 1]}`;
  return y !== now.getFullYear() ? `${base} ${y}` : base;
}

/** Newest-first sections grouped by local day. */
export function groupByDay<T extends { timestamp: number }>(rows: T[], now: Date = new Date()): DaySection<T>[] {
  const sorted = [...rows].sort((a, b) => b.timestamp - a.timestamp);
  const sections: DaySection<T>[] = [];
  for (const r of sorted) {
    const key = dayKey(r.timestamp);
    let s = sections[sections.length - 1];
    if (!s || s.key !== key) {
      s = { key, title: dayTitle(key, now), items: [] };
      sections.push(s);
    }
    s.items.push(r);
  }
  return sections;
}
