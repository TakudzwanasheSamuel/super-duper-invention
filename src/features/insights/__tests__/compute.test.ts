import {
  categoryBreakdown,
  compareMonths,
  dailyTotals,
  monthBounds,
  monthKey,
  monthLabel,
  monthlyTrend,
  shiftMonth,
  weekdayRhythm,
} from '../compute';

const names = new Map<number, string>([
  [1, 'Groceries'], [2, 'Transport'], [3, 'Tech'], [4, 'Food'], [5, 'Rent'], [6, 'Savings'], [7, 'Fun'], [8, 'Health'],
]);
const ctx = { names, primary: 'USD' as const, rate: 25 };

describe('month helpers', () => {
  it('builds and shifts keys across years', () => {
    expect(monthKey(new Date(2026, 11, 16))).toBe('2026-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(monthLabel('2026-12')).toBe('December 2026');
    expect(monthLabel('2026-12', true)).toBe('Dec');
  });

  it('knows month bounds', () => {
    const b = monthBounds('2027-02');
    expect(b.days).toBe(28);
    expect(new Date(b.start)).toEqual(new Date(2027, 1, 1));
    expect(new Date(b.end)).toEqual(new Date(2027, 2, 1));
    expect(b.firstWeekday).toBe(1); // 1 Feb 2027 is a Monday
  });
});

describe('monthlyTrend', () => {
  it('fills missing months with zero and skips savings', () => {
    const trend = monthlyTrend(
      [
        { month: '2026-11', category_id: 1, currency: 'USD', total: 1000 },
        { month: '2026-12', category_id: 1, currency: 'ZiG', total: 2500 },
        { month: '2026-12', category_id: 6, currency: 'USD', total: 9999 },
        { month: '2026-05', category_id: 1, currency: 'USD', total: 5 },
      ],
      '2026-12',
      3,
      ctx,
    );
    expect(trend).toEqual([
      { month: '2026-10', label: 'Oct', cents: 0 },
      { month: '2026-11', label: 'Nov', cents: 1000 },
      { month: '2026-12', label: 'Dec', cents: 100 },
    ]);
  });
});

describe('categoryBreakdown', () => {
  it('sorts by size, excludes savings and computes shares', () => {
    const s = categoryBreakdown(
      [
        { month: '2026-12', category_id: 1, currency: 'USD', total: 3000 },
        { month: '2026-12', category_id: 2, currency: 'USD', total: 1000 },
        { month: '2026-12', category_id: null, currency: 'USD', total: 1000 },
        { month: '2026-12', category_id: 6, currency: 'USD', total: 50000 },
        { month: '2026-11', category_id: 3, currency: 'USD', total: 50000 },
      ],
      '2026-12',
      ctx,
    );
    expect(s.map(x => [x.name, x.share])).toEqual([
      ['Groceries', 0.6],
      ['Transport', 0.2],
      ['Uncategorized', 0.2],
    ]);
  });

  it('folds the long tail into Other', () => {
    const rows = [1, 2, 3, 4, 5, 7, 8].map((id, i) => ({
      month: '2026-12', category_id: id, currency: 'USD' as const, total: 1000 - i * 100,
    }));
    const s = categoryBreakdown(rows, '2026-12', ctx, 5);
    expect(s).toHaveLength(6);
    expect(s[5]).toMatchObject({ categoryId: -1, name: 'Other (2)', cents: 500 + 400 });
  });

  it('is empty without spend', () => {
    expect(categoryBreakdown([], '2026-12', ctx)).toEqual([]);
  });
});

describe('dailyTotals & weekdayRhythm', () => {
  const rows = [
    { day: '2026-12-04', weekday: 5, category_id: 1, currency: 'USD' as const, total: 1000 },
    { day: '2026-12-04', weekday: 5, category_id: 2, currency: 'USD' as const, total: 500 },
    { day: '2026-12-11', weekday: 5, category_id: 1, currency: 'USD' as const, total: 500 },
    { day: '2026-12-07', weekday: 1, category_id: 6, currency: 'USD' as const, total: 9999 },
    { day: '2026-12-31', weekday: 4, category_id: 1, currency: 'ZiG' as const, total: 2500 },
  ];

  it('totals per day of month', () => {
    const d = dailyTotals(rows, '2026-12', ctx);
    expect(d).toHaveLength(31);
    expect(d[3]).toBe(1500);
    expect(d[6]).toBe(0);
    expect(d[30]).toBe(100);
  });

  it('averages per weekday over active days, Monday first', () => {
    const r = weekdayRhythm(rows, ctx);
    expect(r.map(x => x.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(r.find(x => x.label === 'Fri')!.cents).toBe(1000);
    expect(r.find(x => x.label === 'Mon')!.cents).toBe(0);
  });
});

describe('compareMonths', () => {
  it.each([
    [800, 1000, -20, 'down'],
    [1200, 1000, 20, 'up'],
    [1000, 1000, 0, 'flat'],
    [500, 0, null, 'up'],
    [0, 0, null, 'flat'],
  ])('%p vs %p', (cur, prev, pct, direction) => {
    expect(compareMonths(cur, prev)).toEqual({ pct, direction });
  });
});
