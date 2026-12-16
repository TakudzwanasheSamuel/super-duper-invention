import type { CategoryCurrencyTotal, Currency, TypeCurrencyTotal } from '@/api/queries';
import { convertAmountCents, isIouCategoryName, isNonSpendCategoryName } from '@/utils/finance';
import { MONTHS_LONG } from '@/utils/dates';

export type Money = { cents: number; currency: Currency };

export type MonthInfo = {
  start: number;
  end: number;
  daysInMonth: number;
  dayOfMonth: number;
  /** Days remaining including today (always ≥ 1). */
  daysLeft: number;
  label: string;
};

export function monthInfo(now: Date = new Date()): MonthInfo {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayOfMonth = now.getDate();
  return {
    start: start.getTime(),
    end: end.getTime(),
    daysInMonth,
    dayOfMonth,
    daysLeft: daysInMonth - dayOfMonth + 1,
    label: MONTHS_LONG[start.getMonth()],
  };
}

export const toPrimaryCents = (m: Money, primary: Currency, rate: number) =>
  convertAmountCents(m.cents, m.currency, primary, rate);

/** Net balance (cents, primary currency) from type/currency totals. */
export function balanceFromTotals(rows: TypeCurrencyTotal[], primary: Currency, rate: number): number {
  return rows.reduce((acc, r) => {
    const c = convertAmountCents(r.total, r.currency, primary, rate);
    return acc + (r.type === 'income' ? c : -c);
  }, 0);
}

export function incomeAndExpense(rows: TypeCurrencyTotal[], primary: Currency, rate: number) {
  let income = 0;
  let expense = 0;
  for (const r of rows) {
    const c = convertAmountCents(r.total, r.currency, primary, rate);
    if (r.type === 'income') income += c;
    else expense += c;
  }
  return { income, expense };
}

/**
 * Month spend per category in primary-currency cents, plus the total that
 * counts as *spending* (savings/transfer categories excluded).
 */
export function spendByCategory(
  rows: CategoryCurrencyTotal[],
  categoryNames: Map<number, string>,
  primary: Currency,
  rate: number,
): { byCategory: Map<number | null, number>; spent: number; saved: number } {
  const byCategory = new Map<number | null, number>();
  let spent = 0;
  let saved = 0;
  for (const r of rows) {
    const c = convertAmountCents(r.total, r.currency, primary, rate);
    byCategory.set(r.category_id, (byCategory.get(r.category_id) ?? 0) + c);
    const name = r.category_id != null ? categoryNames.get(r.category_id) : undefined;
    // Lending and borrowing is neither spending nor saving.
    if (isIouCategoryName(name)) continue;
    if (isNonSpendCategoryName(name)) saved += c;
    else spent += c;
  }
  return { byCategory, spent, saved };
}

export type BudgetLevel = 'ok' | 'warn' | 'over';

export function budgetStatus(spentCents: number, limitCents: number) {
  const ratio = limitCents > 0 ? spentCents / limitCents : 0;
  const level: BudgetLevel = ratio > 1 ? 'over' : ratio >= 0.8 ? 'warn' : 'ok';
  return { ratio, remaining: limitCents - spentCents, level };
}

/** What you can spend per day for the rest of the month and stay on budget. */
export function safeToSpendToday(limitCents: number, spentCents: number, daysLeft: number): number {
  const left = limitCents - spentCents;
  if (left <= 0) return 0;
  return Math.floor(left / Math.max(1, daysLeft));
}

/**
 * Pace check: are you ahead of or behind an even spread through the month?
 * Positive = under pace (good), negative = over pace.
 */
export function paceDelta(limitCents: number, spentCents: number, m: Pick<MonthInfo, 'dayOfMonth' | 'daysInMonth'>) {
  const expected = Math.round((limitCents * m.dayOfMonth) / m.daysInMonth);
  return expected - spentCents;
}

export function goalProgress(savedCents: number, targetCents: number) {
  const ratio = targetCents > 0 ? Math.min(1, savedCents / targetCents) : 0;
  return { ratio, remaining: Math.max(0, targetCents - savedCents), done: savedCents >= targetCents };
}

export type GoalPlan =
  | { kind: 'done' }
  | { kind: 'open' }
  | { kind: 'late'; remaining: number }
  | { kind: 'plan'; perWeek: number; weeksLeft: number; remaining: number };

/** How much to put aside each week to hit a goal by its deadline. */
export function goalPlan(savedCents: number, targetCents: number, deadline: number | null | undefined, now = Date.now()): GoalPlan {
  const remaining = Math.max(0, targetCents - savedCents);
  if (remaining === 0) return { kind: 'done' };
  if (!deadline) return { kind: 'open' };
  if (deadline <= now) return { kind: 'late', remaining };
  const weeksLeft = Math.max(1, Math.ceil((deadline - now) / (7 * 864e5)));
  return { kind: 'plan', perWeek: Math.ceil(remaining / weeksLeft), weeksLeft, remaining };
}

/** Last moment of the month `months` from now (a natural "by June" deadline). */
export function endOfMonthIn(months: number, now: Date = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth() + months + 1, 0, 23, 59, 59).getTime();
}

export type BudgetAlert = { level: 'warn' | 'over'; ratio: number; remaining: number };

/**
 * Did adding `addedCents` push spending across 80% or 100% of the limit?
 * Returns the alert for the highest threshold crossed, or null.
 */
export function budgetAlert(spentBefore: number, addedCents: number, limitCents: number): BudgetAlert | null {
  if (limitCents <= 0 || addedCents <= 0) return null;
  const before = spentBefore / limitCents;
  const after = (spentBefore + addedCents) / limitCents;
  const remaining = limitCents - spentBefore - addedCents;
  if (before <= 1 && after > 1) return { level: 'over', ratio: after, remaining };
  if (before < 0.8 && after >= 0.8) return { level: 'warn', ratio: after, remaining };
  return null;
}
