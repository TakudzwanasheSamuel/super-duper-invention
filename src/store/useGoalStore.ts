import { create } from 'zustand';
import { openLegacyDatabase } from '@/api/sqliteCompat';
import { GoalRow } from '@/api/db';
import { useCategoryStore } from './useCategoryStore';
import { useRateStore } from './useRateStore';
import { useTransactionStore } from './useTransactionStore';
import { listWallets } from '@/api/wallets';

const db = openLegacyDatabase('dark-luxury.db');

export type NewGoal = Pick<GoalRow, 'name' | 'icon' | 'target_cents' | 'currency'> & {
  deadline?: number | null;
};

type State = { goals: GoalRow[] };

type Actions = {
  fetchGoals: () => void;
  addGoal: (g: NewGoal) => void;
  updateGoal: (id: number, g: Partial<NewGoal>) => void;
  deleteGoal: (id: number) => void;
  /**
   * Put money towards a goal. When `logTransaction` is set, also records an
   * expense in the "Savings" category so your balance reflects the money set
   * aside (savings are excluded from spending figures).
   */
  contribute: (id: number, cents: number, opts?: { logTransaction?: boolean }) => void;
  /**
   * Take money back out of a goal (capped at what's saved). Logs it as money
   * coming back from Savings, so it isn't counted as income.
   */
  withdraw: (id: number, cents: number) => number;
};

function ensureSavingsCategoryId(): number | null {
  const existing = useCategoryStore
    .getState()
    .categories.find(c => c.name.trim().toLowerCase() === 'savings');
  if (existing) return existing.id;
  useCategoryStore.getState().addCategory('Savings', 'expense', 'savings');
  return useCategoryStore.getState().categories.find(c => c.name === 'Savings')?.id ?? null;
}

export const useGoalStore = create<State & Actions>((set, get) => ({
  goals: [],

  fetchGoals: () => {
    db.transaction(tx => {
      tx.executeSql(
        'SELECT * FROM goals ORDER BY (saved_cents >= target_cents), created_at DESC',
        [],
        (_, { rows }) => set({ goals: rows._array }),
        () => true,
      );
    });
  },

  addGoal: g => {
    const name = g.name.trim();
    if (!name || g.target_cents <= 0) return;
    db.transaction(tx => {
      tx.executeSql(
        'INSERT INTO goals (name, icon, target_cents, saved_cents, currency, deadline, created_at) VALUES (?, ?, ?, 0, ?, ?, ?)',
        [name, g.icon || 'flag', g.target_cents, g.currency, g.deadline ?? null, Date.now()],
        undefined,
        () => true,
      );
    });
    get().fetchGoals();
  },

  updateGoal: (id, g) => {
    const cur = get().goals.find(x => x.id === id);
    if (!cur) return;
    const next = { ...cur, ...g, name: (g.name ?? cur.name).trim() };
    db.transaction(tx => {
      tx.executeSql(
        'UPDATE goals SET name = ?, icon = ?, target_cents = ?, currency = ?, deadline = ? WHERE id = ?',
        [next.name, next.icon, next.target_cents, next.currency, next.deadline ?? null, id],
        undefined,
        () => true,
      );
    });
    get().fetchGoals();
  },

  deleteGoal: id => {
    db.transaction(tx => {
      tx.executeSql('DELETE FROM goals WHERE id = ?', [id], undefined, () => true);
    });
    get().fetchGoals();
  },

  contribute: (id, cents, opts) => {
    const goal = get().goals.find(x => x.id === id);
    if (!goal || cents === 0) return;
    const saved = Math.max(0, goal.saved_cents + cents);
    db.transaction(tx => {
      tx.executeSql('UPDATE goals SET saved_cents = ? WHERE id = ?', [saved, id], undefined, () => true);
    });
    if (opts?.logTransaction && cents > 0) {
      // Money comes out of your most-used wallet in the goal's currency.
      const source = listWallets().find(w => w.currency === goal.currency);
      useTransactionStore.getState().addTransaction({
        type: 'expense',
        amount: cents,
        currency: goal.currency,
        rate: useRateStore.getState().lastRate || 1,
        category_id: ensureSavingsCategoryId(),
        note: `Saved for ${goal.name}`,
        payment_method: source?.method ?? 'cash',
        wallet_id: source?.id,
        timestamp: Date.now(),
      });
    }
    get().fetchGoals();
  },

  withdraw: (id, cents) => {
    const goal = get().goals.find(x => x.id === id);
    if (!goal || cents <= 0) return 0;
    const out = Math.min(cents, goal.saved_cents);
    if (out <= 0) return 0;
    db.transaction(tx => {
      tx.executeSql('UPDATE goals SET saved_cents = ? WHERE id = ?', [goal.saved_cents - out, id], undefined, () => true);
    });
    const target = listWallets().find(w => w.currency === goal.currency);
    useTransactionStore.getState().addTransaction({
      type: 'income',
      amount: out,
      currency: goal.currency,
      rate: useRateStore.getState().lastRate || 1,
      category_id: ensureSavingsCategoryId(),
      note: `From goal: ${goal.name}`,
      payment_method: target?.method ?? 'cash',
      wallet_id: target?.id,
      timestamp: Date.now(),
    });
    get().fetchGoals();
    return out;
  },
}));
