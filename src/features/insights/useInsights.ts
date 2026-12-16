import { useMemo } from 'react';
import { expenseByDay, expenseByMonth, totalsByMonth } from '@/api/queries';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useRateStore } from '@/store/useRateStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import {
  categoryBreakdown,
  compareMonths,
  dailyTotals,
  MonthKey,
  monthBounds,
  monthlyTrend,
  shiftMonth,
  weekdayRhythm,
} from './compute';

/**
 * Everything the Insights screen shows for one month, computed in SQL over
 * all history. Recomputes when transactions, rate, currency or categories change.
 */
export function useInsights(month: MonthKey) {
  const transactions = useTransactionStore(s => s.transactions);
  const categories = useCategoryStore(s => s.categories);
  const primary = useUserStore(s => s.primaryCurrency);
  const rate = useRateStore(s => s.lastRate) || 1;

  return useMemo(() => {
    const ctx = { names: new Map(categories.map(c => [c.id, c.name])), primary, rate };
    const first = shiftMonth(month, -5);
    const range = { start: monthBounds(first).start, end: monthBounds(month).end };
    const byMonth = expenseByMonth(range.start, range.end);
    const b = monthBounds(month);
    const byDay = expenseByDay(b.start, b.end);
    const rhythmRows = expenseByDay(monthBounds(shiftMonth(month, -2)).start, b.end);

    const trend = monthlyTrend(byMonth, month, 6, ctx);
    // Same maths for income: savings withdrawals aren't income.
    const incomeTrend = monthlyTrend(totalsByMonth('income', range.start, range.end), month, 6, ctx);
    const income = incomeTrend[incomeTrend.length - 1].cents;
    const current = trend[trend.length - 1].cents;
    const previous = trend[trend.length - 2].cents;
    const breakdown = categoryBreakdown(byMonth, month, ctx);
    const daily = dailyTotals(byDay, month, ctx);
    const activeDays = daily.filter(v => v > 0).length;

    return {
      trend,
      incomeTrend,
      income,
      /** Share of income kept this month (null without income). */
      keptRate: income > 0 ? (income - current) / income : null,
      current,
      previous,
      change: compareMonths(current, previous),
      breakdown,
      daily,
      dailyAverage: activeDays ? Math.round(current / activeDays) : 0,
      rhythm: weekdayRhythm(rhythmRows, ctx),
      bounds: b,
    };
    // `transactions` is the change signal for the SQL-backed figures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, transactions, categories, primary, rate]);
}
