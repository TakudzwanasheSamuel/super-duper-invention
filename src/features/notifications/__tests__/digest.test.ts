import { initDB } from '@/api/db';
import { run } from '@/api/sql';
import { getPref } from '@/api/prefs';
import {
  BUDGET_ID, BUDGET_PREF, budgetText, digestRequests, isOn, nextBudgetCheck, nextWeekly, setOn, syncDigests,
  WEEKLY_ID, WEEKLY_PREF, weeklySummary, weeklyText,
} from '../digest';

const N = jest.requireMock('expo-notifications');

describe('timing', () => {
  it('fires on the coming Sunday at 18:00 and covers Monday to then', () => {
    // Wednesday 16 Dec 2026, 10:00
    const { at, weekStart } = nextWeekly(new Date(2026, 11, 16, 10, 0));
    expect(at).toEqual(new Date(2026, 11, 20, 18, 0));
    expect(weekStart).toEqual(new Date(2026, 11, 14));
  });

  it('moves to next week once Sunday 18:00 has passed', () => {
    expect(nextWeekly(new Date(2026, 11, 20, 17, 59)).at).toEqual(new Date(2026, 11, 20, 18, 0));
    expect(nextWeekly(new Date(2026, 11, 20, 18, 0)).at).toEqual(new Date(2026, 11, 27, 18, 0));
  });

  it('checks the budget on the 20th, only while it is still ahead', () => {
    expect(nextBudgetCheck(new Date(2026, 11, 5))).toEqual(new Date(2026, 11, 20, 9, 0));
    expect(nextBudgetCheck(new Date(2026, 11, 20, 9, 0))).toBeNull();
  });
});

describe('text', () => {
  it('summarises the week', () => {
    expect(weeklyText(4210, { name: 'Groceries', cents: 1800 }, 'USD').body).toBe(
      'You spent $42.10 this week. Most went on Groceries ($18.00).',
    );
    expect(weeklyText(0, null, 'USD').body).toMatch(/Nothing spent/);
    expect(weeklyText(500, null, 'ZiG').body).toBe('You spent ZiG 5.00 this week.');
  });

  it('gives a per-day figure, or how far over', () => {
    expect(budgetText(30000, 18000, 12, 'USD').body).toBe("$120.00 left for the last 12 days. That's about $10.00 a day.");
    expect(budgetText(30000, 32550, 12, 'USD').body).toBe("You're $25.50 over this month's budget. Time to slow down.");
  });
});

describe('with data', () => {
  beforeEach(() => initDB());
  const names = () => new Map([[1, 'Groceries'], [2, 'Transport'], [3, 'Savings']]);
  const add = (cat: number, cents: number, ts: number, currency = 'USD') =>
    run('INSERT INTO transactions (amount, currency, type, category_id, timestamp) VALUES (?, ?, ?, ?, ?)', [cents, currency, 'expense', cat, ts]);

  it('totals spending in the primary currency and ignores savings', () => {
    const from = new Date(2026, 11, 14).getTime();
    const to = new Date(2026, 11, 20, 18).getTime();
    add(1, 1000, from + 1000);
    add(2, 300, from + 2000);
    add(2, 3000, from + 3000, 'ZiG'); // $1.00 at 30
    add(3, 50000, from + 4000);
    add(1, 9999, to + 1000); // after the cut-off
    const t = weeklySummary(from, to, { primary: 'USD', rate: 30, names: names() });
    expect(t.body).toBe('You spent $14.00 this week. Most went on Groceries ($10.00).');
  });

  it('builds only the reminders that are switched on', () => {
    const now = new Date(2026, 11, 16, 10);
    const base = { primary: 'USD' as const, rate: 1, names: names(), monthSpent: 10000, now };
    expect(digestRequests({ ...base, monthly: { cents: 40000, currency: 'USD' } })).toEqual([]);

    setOn(WEEKLY_PREF, true);
    expect(digestRequests({ ...base, monthly: null }).map(r => r.identifier)).toEqual([WEEKLY_ID]);

    setOn(BUDGET_PREF, true);
    // No monthly budget: no check-in.
    expect(digestRequests({ ...base, monthly: null }).map(r => r.identifier)).toEqual([WEEKLY_ID]);
    // Already past the 20th: nothing until next month.
    const early = digestRequests({ ...base, now: new Date(2026, 11, 3), monthly: { cents: 40000, currency: 'USD' } });
    const check = early.find(r => r.identifier === BUDGET_ID)!;
    expect(check.trigger).toEqual({ type: 'date', date: new Date(2026, 11, 20, 9).getTime() });
    expect(check.body).toBe("$300.00 left for the last 12 days. That's about $25.00 a day.");
    expect(digestRequests({ ...base, monthly: { cents: 40000, currency: 'USD' } }).map(r => r.identifier)).toEqual([WEEKLY_ID, BUDGET_ID]);
  });

  it('stores switches as prefs and schedules under its own prefix', async () => {
    setOn(WEEKLY_PREF, true);
    expect(getPref(WEEKLY_PREF)).toBe('1');
    expect(isOn(BUDGET_PREF)).toBe(false);
    N.__scheduled.set('daily-log', {});
    await syncDigests({ primary: 'USD', rate: 1, names: names(), monthly: null, monthSpent: 0 });
    expect([...N.__scheduled.keys()].sort()).toEqual(['daily-log', WEEKLY_ID]);
    setOn(WEEKLY_PREF, false);
    await syncDigests({ primary: 'USD', rate: 1, names: names(), monthly: null, monthSpent: 0 });
    expect([...N.__scheduled.keys()]).toEqual(['daily-log']);
  });
});
