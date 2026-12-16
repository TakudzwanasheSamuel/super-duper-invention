/**
 * Days until the next billing day (0 = today). Billing days past the end of
 * a short month fall on its last day, matching how most services bill.
 */
export function daysUntilBilling(billingDay: number, now: Date = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueIn = (y: number, m: number) => {
    const last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(billingDay, last));
  };
  let due = dueIn(today.getFullYear(), today.getMonth());
  if (due < today) due = dueIn(today.getFullYear(), today.getMonth() + 1);
  return Math.round((due.getTime() - today.getTime()) / 864e5);
}

export function dueLabel(days: number): string {
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due in ${days} days`;
}

/** Validate the add-subscription form. Returns an error message or null. */
export function validateSubscription(name: string, amountCents: number, day: number): string | null {
  if (!name.trim()) return 'Enter the service name';
  if (amountCents <= 0) return 'Enter an amount above 0';
  if (!Number.isInteger(day) || day < 1 || day > 31) return 'Billing day must be 1–31';
  return null;
}

export const monthKeyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** This month's billing date (day clamped to the month's length), at 09:00. */
export function billingDateThisMonth(billingDay: number, now: Date = new Date()): Date {
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return new Date(now.getFullYear(), now.getMonth(), Math.min(billingDay, last), 9, 0, 0, 0);
}

export type RecurringStatus =
  | { kind: 'paid'; nextInDays: number }
  | { kind: 'due' }
  | { kind: 'overdue'; days: number }
  | { kind: 'upcoming'; days: number };

/** Where a recurring bill/income stands this month. */
export function recurringStatus(
  item: { billing_day: number; last_paid_month?: string | null },
  now: Date = new Date(),
): RecurringStatus {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = billingDateThisMonth(item.billing_day, now);
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const diff = Math.round((dueDay.getTime() - today.getTime()) / 864e5);
  if (item.last_paid_month === monthKeyOf(now)) {
    const next = billingDateThisMonth(item.billing_day, new Date(now.getFullYear(), now.getMonth() + 1, 1));
    const nextDay = new Date(next.getFullYear(), next.getMonth(), next.getDate());
    return { kind: 'paid', nextInDays: Math.round((nextDay.getTime() - today.getTime()) / 864e5) };
  }
  if (diff > 0) return { kind: 'upcoming', days: diff };
  if (diff === 0) return { kind: 'due' };
  return { kind: 'overdue', days: -diff };
}

export function statusLabel(s: RecurringStatus, income: boolean): string {
  switch (s.kind) {
    case 'paid':
      return income ? 'Received ✓' : 'Paid ✓';
    case 'due':
      return income ? 'Expected today' : 'Due today';
    case 'overdue':
      return income ? `Expected ${s.days} ${s.days === 1 ? 'day' : 'days'} ago` : `Overdue by ${s.days} ${s.days === 1 ? 'day' : 'days'}`;
    case 'upcoming':
      return s.days === 1 ? (income ? 'Expected tomorrow' : 'Due tomorrow') : `${income ? 'Expected' : 'Due'} in ${s.days} days`;
  }
}

/** Items that should be logged automatically now (billing day reached, not yet logged this month). */
export function autoLogDue<T extends { auto_log?: number; billing_day: number; last_paid_month?: string | null }>(
  items: T[],
  now: Date = new Date(),
): T[] {
  return items.filter(i => {
    if (!i.auto_log) return false;
    const s = recurringStatus(i, now);
    return s.kind === 'due' || s.kind === 'overdue';
  });
}
