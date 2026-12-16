import { daysUntilBilling, dueLabel, validateSubscription } from '../subscriptions';

describe('daysUntilBilling', () => {
  const now = new Date(2026, 11, 16, 15);
  it.each([
    [16, 0],
    [17, 1],
    [31, 15],
    [15, 30], // next is 15 Jan
    [1, 16],
  ])('day %p is %p days away', (day, days) => expect(daysUntilBilling(day, now)).toBe(days));

  it('clamps to the end of short months', () => {
    expect(daysUntilBilling(31, new Date(2027, 1, 20))).toBe(8); // 28 Feb
    expect(daysUntilBilling(30, new Date(2027, 1, 28))).toBe(0);
  });

  it('labels', () => {
    expect(dueLabel(0)).toBe('Due today');
    expect(dueLabel(1)).toBe('Due tomorrow');
    expect(dueLabel(9)).toBe('Due in 9 days');
  });
});

describe('validateSubscription', () => {
  it('checks each field', () => {
    expect(validateSubscription(' ', 100, 1)).toMatch(/name/);
    expect(validateSubscription('DStv', 0, 1)).toMatch(/amount/);
    expect(validateSubscription('DStv', 100, 32)).toMatch(/1–31/);
    expect(validateSubscription('DStv', 100, 1.5)).toMatch(/1–31/);
    expect(validateSubscription('DStv', 100, 5)).toBeNull();
  });
});

describe('recurringStatus', () => {
  const { recurringStatus, statusLabel, autoLogDue, billingDateThisMonth } = jest.requireActual('../subscriptions');
  const now = new Date(2026, 11, 16, 15);
  it.each([
    [{ billing_day: 20 }, { kind: 'upcoming', days: 4 }, 'Due in 4 days'],
    [{ billing_day: 17 }, { kind: 'upcoming', days: 1 }, 'Due tomorrow'],
    [{ billing_day: 16 }, { kind: 'due' }, 'Due today'],
    [{ billing_day: 13 }, { kind: 'overdue', days: 3 }, 'Overdue by 3 days'],
    [{ billing_day: 13, last_paid_month: '2026-12' }, { kind: 'paid', nextInDays: 28 }, 'Paid ✓'],
    [{ billing_day: 13, last_paid_month: '2026-11' }, { kind: 'overdue', days: 3 }, 'Overdue by 3 days'],
  ])('%j', (item, status, label) => {
    expect(recurringStatus(item, now)).toEqual(status);
    expect(statusLabel(status, false)).toBe(label);
  });

  it('words income differently', () => {
    expect(statusLabel({ kind: 'paid', nextInDays: 1 }, true)).toBe('Received ✓');
    expect(statusLabel({ kind: 'overdue', days: 1 }, true)).toBe('Expected 1 day ago');
  });

  it('clamps the billing date and finds auto-log items', () => {
    expect(billingDateThisMonth(31, new Date(2027, 1, 3)).getDate()).toBe(28);
    const items = [
      { id: 1, auto_log: 1, billing_day: 10 },
      { id: 2, auto_log: 1, billing_day: 20 },
      { id: 3, auto_log: 0, billing_day: 10 },
      { id: 4, auto_log: 1, billing_day: 10, last_paid_month: '2026-12' },
    ];
    expect(autoLogDue(items, now).map((i: { id: number }) => i.id)).toEqual([1]);
  });
});
