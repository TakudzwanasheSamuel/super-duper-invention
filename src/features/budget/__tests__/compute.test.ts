import {
  balanceFromTotals,
  budgetStatus,
  goalProgress,
  incomeAndExpense,
  monthInfo,
  paceDelta,
  safeToSpendToday,
  spendByCategory,
  toPrimaryCents,
} from '../compute';

describe('monthInfo', () => {
  it('describes the month around a date', () => {
    const m = monthInfo(new Date(2026, 11, 16, 9, 30)); // 16 Dec 2026
    expect(m.daysInMonth).toBe(31);
    expect(m.dayOfMonth).toBe(16);
    expect(m.daysLeft).toBe(16);
    expect(new Date(m.start)).toEqual(new Date(2026, 11, 1));
    expect(new Date(m.end)).toEqual(new Date(2027, 0, 1));
    expect(m.label).toBe('December');
  });

  it('counts the last day as one day left', () => {
    expect(monthInfo(new Date(2027, 1, 28)).daysLeft).toBe(1);
  });
});

describe('totals', () => {
  const rows = [
    { type: 'income' as const, currency: 'USD' as const, total: 50000 },
    { type: 'expense' as const, currency: 'ZiG' as const, total: 25000 },
    { type: 'expense' as const, currency: 'USD' as const, total: 1000 },
  ];

  it('computes a converted balance', () => {
    expect(balanceFromTotals(rows, 'USD', 25)).toBe(50000 - 1000 - 1000);
    expect(balanceFromTotals(rows, 'ZiG', 25)).toBe(1250000 - 25000 - 25000);
  });

  it('splits income and expense', () => {
    expect(incomeAndExpense(rows, 'USD', 25)).toEqual({ income: 50000, expense: 2000 });
  });

  it('converts budgets to the primary currency', () => {
    expect(toPrimaryCents({ cents: 2500, currency: 'ZiG' }, 'USD', 25)).toBe(100);
  });
});

describe('spendByCategory', () => {
  it('excludes savings from spend but tracks it separately', () => {
    const names = new Map([
      [1, 'Groceries'],
      [6, 'Savings'],
    ]);
    const r = spendByCategory(
      [
        { category_id: 1, currency: 'USD', total: 1000 },
        { category_id: 1, currency: 'ZiG', total: 2500 },
        { category_id: 6, currency: 'USD', total: 5000 },
        { category_id: null, currency: 'USD', total: 300 },
      ],
      names,
      'USD',
      25,
    );
    expect(r.byCategory.get(1)).toBe(1100);
    expect(r.byCategory.get(null)).toBe(300);
    expect(r.spent).toBe(1400);
    expect(r.saved).toBe(5000);
  });
});

describe('budgetStatus', () => {
  it.each([
    [0, 1000, 'ok'],
    [799, 1000, 'ok'],
    [800, 1000, 'warn'],
    [1000, 1000, 'warn'],
    [1001, 1000, 'over'],
  ])('%p of %p is %p', (spent, limit, level) => {
    expect(budgetStatus(spent, limit).level).toBe(level);
  });

  it('reports remaining and handles a zero limit', () => {
    expect(budgetStatus(300, 1000).remaining).toBe(700);
    expect(budgetStatus(300, 0).ratio).toBe(0);
  });
});

describe('safeToSpendToday', () => {
  it('spreads what is left over the remaining days', () => {
    expect(safeToSpendToday(60000, 30000, 15)).toBe(2000);
    expect(safeToSpendToday(60000, 70000, 15)).toBe(0);
    expect(safeToSpendToday(1000, 0, 0)).toBe(1000);
  });
});

describe('paceDelta', () => {
  it('compares against an even spread', () => {
    expect(paceDelta(31000, 10000, { dayOfMonth: 15, daysInMonth: 31 })).toBe(5000);
    expect(paceDelta(31000, 20000, { dayOfMonth: 15, daysInMonth: 31 })).toBe(-5000);
  });
});

describe('goalProgress', () => {
  it('caps the ratio and flags completion', () => {
    expect(goalProgress(2500, 10000)).toEqual({ ratio: 0.25, remaining: 7500, done: false });
    expect(goalProgress(12000, 10000)).toEqual({ ratio: 1, remaining: 0, done: true });
  });
});

describe('budgetAlert', () => {
  const { budgetAlert } = jest.requireActual('../compute');
  it.each([
    [7000, 500, 10000, null],
    [7000, 1500, 10000, { level: 'warn', ratio: 0.85, remaining: 1500 }],
    [8500, 2000, 10000, { level: 'over', ratio: 1.05, remaining: -500 }],
    [7000, 4000, 10000, { level: 'over', ratio: 1.1, remaining: -1000 }],
    [10500, 100, 10000, null],
    [100, 100, 0, null],
  ])('%p + %p of %p', (before, added, limit, out) => expect(budgetAlert(before, added, limit)).toEqual(out));
});
