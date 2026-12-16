import type { Currency, DayCategoryTotal, MonthCategoryTotal } from '@/api/queries';
import { convertAmountCents, isNonSpendCategoryName } from '@/utils/finance';
import { MONTHS_LONG, MONTHS_SHORT } from '@/utils/dates';

export type MonthKey = string; // YYYY-MM

export const monthKey = (d: Date): MonthKey =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export function parseMonthKey(k: MonthKey) {
  const [y, m] = k.split('-').map(Number);
  return { year: y, month: m - 1 };
}

export function shiftMonth(k: MonthKey, by: number): MonthKey {
  const { year, month } = parseMonthKey(k);
  return monthKey(new Date(year, month + by, 1));
}

export function monthBounds(k: MonthKey) {
  const { year, month } = parseMonthKey(k);
  return {
    start: new Date(year, month, 1).getTime(),
    end: new Date(year, month + 1, 1).getTime(),
    days: new Date(year, month + 1, 0).getDate(),
    firstWeekday: new Date(year, month, 1).getDay(),
  };
}

export const monthLabel = (k: MonthKey, short = false) => {
  const { year, month } = parseMonthKey(k);
  return `${(short ? MONTHS_SHORT : MONTHS_LONG)[month]}${short ? '' : ` ${year}`}`;
};

type Ctx = { names: Map<number, string>; primary: Currency; rate: number };

const isSpend = (categoryId: number | null, names: Map<number, string>) =>
  !isNonSpendCategoryName(categoryId != null ? names.get(categoryId) : undefined);

/** Spend per month for `count` months ending at `end` (oldest first). */
export function monthlyTrend(rows: MonthCategoryTotal[], end: MonthKey, count: number, ctx: Ctx) {
  const keys = Array.from({ length: count }, (_, i) => shiftMonth(end, i - count + 1));
  const totals = new Map(keys.map(k => [k, 0]));
  for (const r of rows) {
    if (!totals.has(r.month) || !isSpend(r.category_id, ctx.names)) continue;
    totals.set(r.month, totals.get(r.month)! + convertAmountCents(r.total, r.currency, ctx.primary, ctx.rate));
  }
  return keys.map(k => ({ month: k, label: monthLabel(k, true), cents: totals.get(k)! }));
}

export type CategorySlice = { categoryId: number | null; name: string; cents: number; share: number };

/**
 * Category breakdown for one month, largest first. Anything past `top` is
 * folded into a single "Other" slice so the donut stays readable.
 */
export function categoryBreakdown(rows: MonthCategoryTotal[], month: MonthKey, ctx: Ctx, top = 5): CategorySlice[] {
  const by = new Map<number | null, number>();
  for (const r of rows) {
    if (r.month !== month || !isSpend(r.category_id, ctx.names)) continue;
    by.set(r.category_id, (by.get(r.category_id) ?? 0) + convertAmountCents(r.total, r.currency, ctx.primary, ctx.rate));
  }
  const total = [...by.values()].reduce((a, b) => a + b, 0);
  if (total <= 0) return [];
  const sorted = [...by.entries()]
    .map(([categoryId, cents]) => ({
      categoryId,
      name: categoryId != null ? ctx.names.get(categoryId) ?? 'Uncategorized' : 'Uncategorized',
      cents,
      share: cents / total,
    }))
    .sort((a, b) => b.cents - a.cents);
  if (sorted.length <= top + 1) return sorted;
  const rest = sorted.slice(top);
  const otherCents = rest.reduce((a, s) => a + s.cents, 0);
  return [
    ...sorted.slice(0, top),
    { categoryId: -1, name: `Other (${rest.length})`, cents: otherCents, share: otherCents / total },
  ];
}

/** Daily spend (cents) for each day of the month, index 0 = 1st. */
export function dailyTotals(rows: DayCategoryTotal[], month: MonthKey, ctx: Ctx) {
  const { days } = monthBounds(month);
  const out = new Array<number>(days).fill(0);
  for (const r of rows) {
    if (!r.day.startsWith(month) || !isSpend(r.category_id, ctx.names)) continue;
    const day = Number(r.day.slice(8, 10));
    out[day - 1] += convertAmountCents(r.total, r.currency, ctx.primary, ctx.rate);
  }
  return out;
}

/** Average spend per weekday (Mon..Sun) over the given rows. */
export function weekdayRhythm(rows: DayCategoryTotal[], ctx: Ctx) {
  const sums = new Array<number>(7).fill(0);
  const days = Array.from({ length: 7 }, () => new Set<string>());
  for (const r of rows) {
    if (!isSpend(r.category_id, ctx.names)) continue;
    sums[r.weekday] += convertAmountCents(r.total, r.currency, ctx.primary, ctx.rate);
    days[r.weekday].add(r.day);
  }
  const order = [1, 2, 3, 4, 5, 6, 0];
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return order.map(w => ({
    weekday: w,
    label: labels[w],
    cents: days[w].size ? Math.round(sums[w] / days[w].size) : 0,
  }));
}

/** Month-over-month change. `pct` is null when there is nothing to compare. */
export function compareMonths(current: number, previous: number) {
  if (previous <= 0) return { pct: null as number | null, direction: current > 0 ? ('up' as const) : ('flat' as const) };
  const pct = Math.round(((current - previous) / previous) * 100);
  return { pct, direction: pct > 0 ? ('up' as const) : pct < 0 ? ('down' as const) : ('flat' as const) };
}

export const WEEKDAY_LONG = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
