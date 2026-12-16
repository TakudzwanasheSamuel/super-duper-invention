import { create } from 'zustand';
import { openLegacyDatabase } from '@/api/sqliteCompat';
import { CategoryBudgetRow } from '@/api/db';
import { getPref, setPref } from '@/api/prefs';
import { activeDays, expenseByCategory, totalsByCategory } from '@/api/queries';
import { holdingsByCurrency } from '@/api/wallets';
import { convertAmountCents } from '@/utils/finance';
import {
  Money,
  monthInfo,
  spendByCategory,
} from '@/features/budget/compute';
import { useCategoryStore } from './useCategoryStore';
import { useRateStore } from './useRateStore';
import { useUserStore } from './useUserStore';

const db = openLegacyDatabase('dark-luxury.db');
const MONTHLY_KEY = 'budget.monthly';

type State = {
  monthly: Money | null;
  categoryBudgets: Record<number, Money>;
  /** All figures below are cents in the primary currency. */
  balance: number;
  /** Money actually held per currency (cents), from wallets. */
  holdings: { USD: number; ZiG: number };
  monthIncome: number;
  monthSpent: number;
  monthSaved: number;
  spentByCategory: Record<string, number>;
  /** Local YYYY-MM-DD days with activity, newest first. */
  activeDays: string[];
};

type Actions = {
  load: () => void;
  refresh: () => void;
  setMonthly: (m: Money | null) => void;
  setCategoryBudget: (categoryId: number, m: Money) => void;
  removeCategoryBudget: (categoryId: number) => void;
};

function readMonthly(): Money | null {
  try {
    const raw = getPref(MONTHLY_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (typeof p.cents === 'number' && p.cents > 0 && (p.currency === 'USD' || p.currency === 'ZiG')) {
      return { cents: p.cents, currency: p.currency };
    }
  } catch {
    // fall through
  }
  return null;
}

export const useBudgetStore = create<State & Actions>((set, get) => ({
  monthly: null,
  categoryBudgets: {},
  balance: 0,
  holdings: { USD: 0, ZiG: 0 },
  monthIncome: 0,
  monthSpent: 0,
  monthSaved: 0,
  spentByCategory: {},
  activeDays: [],

  load: () => {
    const budgets: Record<number, Money> = {};
    db.transaction(tx => {
      tx.executeSql(
        'SELECT category_id, limit_cents, currency FROM category_budgets',
        [],
        (_, { rows }) => {
          (rows._array as CategoryBudgetRow[]).forEach(r => {
            budgets[r.category_id] = { cents: r.limit_cents, currency: r.currency };
          });
        },
        () => true,
      );
    });
    set({ monthly: readMonthly(), categoryBudgets: budgets });
    get().refresh();
  },

  refresh: () => {
    const primary = useUserStore.getState().primaryCurrency;
    const rate = useRateStore.getState().lastRate || 1;
    const names = new Map(useCategoryStore.getState().categories.map(c => [c.id, c.name]));
    const m = monthInfo();

    const holdings = holdingsByCurrency();
    const byCat = spendByCategory(expenseByCategory(m.start, m.end), names, primary, rate);
    // Money taken back out of savings is not income, and reduces what was saved.
    const inc = spendByCategory(totalsByCategory('income', m.start, m.end), names, primary, rate);
    const income = inc.spent;

    const spentByCategory: Record<string, number> = {};
    byCat.byCategory.forEach((v, k) => {
      spentByCategory[String(k)] = v;
    });

    set({
      // Real holdings (wallet opening balances, transfers and fees included),
      // shown in the primary currency at today's rate.
      balance:
        convertAmountCents(holdings.USD, 'USD', primary, rate) + convertAmountCents(holdings.ZiG, 'ZiG', primary, rate),
      holdings,
      monthIncome: income,
      monthSpent: byCat.spent,
      monthSaved: byCat.saved - inc.saved,
      spentByCategory,
      activeDays: activeDays(),
    });
  },

  setMonthly: m => {
    if (m && m.cents > 0) {
      setPref(MONTHLY_KEY, JSON.stringify(m));
      set({ monthly: m });
    } else {
      setPref(MONTHLY_KEY, '');
      set({ monthly: null });
    }
  },

  setCategoryBudget: (categoryId, m) => {
    if (m.cents <= 0) return get().removeCategoryBudget(categoryId);
    db.transaction(tx => {
      tx.executeSql(
        `INSERT INTO category_budgets (category_id, limit_cents, currency) VALUES (?, ?, ?)
         ON CONFLICT(category_id) DO UPDATE SET limit_cents = excluded.limit_cents, currency = excluded.currency`,
        [categoryId, m.cents, m.currency],
        undefined,
        () => true,
      );
    });
    set({ categoryBudgets: { ...get().categoryBudgets, [categoryId]: m } });
  },

  removeCategoryBudget: categoryId => {
    db.transaction(tx => {
      tx.executeSql('DELETE FROM category_budgets WHERE category_id = ?', [categoryId], undefined, () => true);
    });
    const next = { ...get().categoryBudgets };
    delete next[categoryId];
    set({ categoryBudgets: next });
  },
}));
