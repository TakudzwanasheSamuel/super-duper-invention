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
