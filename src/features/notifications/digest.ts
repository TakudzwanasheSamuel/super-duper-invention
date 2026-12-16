import { getPref, setPref } from '@/api/prefs';
import { expenseByCategory } from '@/api/queries';
import type { Currency } from '@/api/queries';
import { Money, spendByCategory, toPrimaryCents } from '@/features/budget/compute';
import { formatCurrency, isNonSpendCategoryName } from '@/utils/finance';
import { ReminderRequest, replaceReminders } from './notify';

/**
 * Two reminders whose text carries your real numbers. Because they are
 * rescheduled whenever spending changes, the figures are already right by the
 * time they fire: nothing can change them after the last reschedule.
 */
export const WEEKLY_PREF = 'reminders.weekly';
export const BUDGET_PREF = 'reminders.budget';
export const WEEKLY_ID = 'digest-weekly';
export const BUDGET_ID = 'digest-budget';

/** Sunday evening summary. */
export const WEEKLY_AT = { weekday: 0, hour: 18, minute: 0 };
/** Budget check-in day of the month, morning. */
export const BUDGET_AT = { day: 20, hour: 9, minute: 0 };

export const isOn = (pref: string) => getPref(pref) === '1';
export const setOn = (pref: string, on: boolean) => setPref(pref, on ? '1' : '0');

/** The next Sunday 18:00 strictly after now, and the Monday that starts its week. */
export function nextWeekly(now: Date = new Date()): { at: Date; weekStart: Date } {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), WEEKLY_AT.hour, WEEKLY_AT.minute, 0, 0);
  at.setDate(at.getDate() + ((7 + WEEKLY_AT.weekday - at.getDay()) % 7));
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 7);
  const weekStart = new Date(at.getFullYear(), at.getMonth(), at.getDate() - 6);
  return { at, weekStart };
}

/** The check-in this month if it is still ahead, else null (next month's is set once that month starts). */
export function nextBudgetCheck(now: Date = new Date()): Date | null {
  const at = new Date(now.getFullYear(), now.getMonth(), BUDGET_AT.day, BUDGET_AT.hour, BUDGET_AT.minute, 0, 0);
  return at.getTime() > now.getTime() ? at : null;
}

type Ctx = { primary: Currency; rate: number; names: Map<number, string> };

const money = (cents: number, c: Currency) => formatCurrency(cents / 100, c);

export function weeklyText(spent: number, top: { name: string; cents: number } | null, primary: Currency) {
  if (spent <= 0) {
    return { title: 'Your week in money', body: 'Nothing spent logged this week. Anything to add before Monday?' };
  }
  const topPart = top && top.cents > 0 ? ` Most went on ${top.name} (${money(top.cents, primary)}).` : '';
  return { title: 'Your week in money', body: `You spent ${money(spent, primary)} this week.${topPart}` };
}

export function weeklySummary(from: number, to: number, ctx: Ctx) {
  const s = spendByCategory(expenseByCategory(from, to), ctx.names, ctx.primary, ctx.rate);
  let top: { name: string; cents: number } | null = null;
  s.byCategory.forEach((cents, id) => {
    const name = id != null ? ctx.names.get(id) : undefined;
    if (!name || isNonSpendCategoryName(name)) return;
    if (!top || cents > top.cents) top = { name, cents };
  });
  return weeklyText(s.spent, top, ctx.primary);
}

export function budgetText(limit: number, spent: number, daysLeft: number, primary: Currency) {
  const left = limit - spent;
  if (left < 0) {
    return { title: 'Budget check-in', body: `You're ${money(-left, primary)} over this month's budget. Time to slow down.` };
  }
  const perDay = Math.floor(left / Math.max(1, daysLeft));
  return {
    title: 'Budget check-in',
    body: `${money(left, primary)} left for the last ${daysLeft} days. That's about ${money(perDay, primary)} a day.`,
  };
}

export type DigestInput = Ctx & { monthly: Money | null; monthSpent: number; now?: Date };

/** Build the pending digest reminders for the current data. */
export function digestRequests(input: DigestInput): ReminderRequest[] {
  const now = input.now ?? new Date();
  const out: ReminderRequest[] = [];
  if (isOn(WEEKLY_PREF)) {
    const { at, weekStart } = nextWeekly(now);
    out.push({
      identifier: WEEKLY_ID,
      ...weeklySummary(weekStart.getTime(), at.getTime(), input),
      trigger: { type: 'date', date: at.getTime() },
    });
  }
  const check = nextBudgetCheck(now);
  if (isOn(BUDGET_PREF) && input.monthly && check) {
    const limit = toPrimaryCents(input.monthly, input.primary, input.rate);
    const daysInMonth = new Date(check.getFullYear(), check.getMonth() + 1, 0).getDate();
    out.push({
      identifier: BUDGET_ID,
      ...budgetText(limit, input.monthSpent, daysInMonth - check.getDate() + 1, input.primary),
      trigger: { type: 'date', date: check.getTime() },
    });
  }
  return out;
}

export function syncDigests(input: DigestInput, askPermission = false) {
  return replaceReminders('digest-', digestRequests(input), askPermission);
}
