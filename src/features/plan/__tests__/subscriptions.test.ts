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
