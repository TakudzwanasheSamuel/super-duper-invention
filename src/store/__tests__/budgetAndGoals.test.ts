import { initDB } from '@/api/db';
import { getPref } from '@/api/prefs';
import { useBudgetStore } from '@/store/useBudgetStore';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useGoalStore } from '@/store/useGoalStore';
import { useRateStore } from '@/store/useRateStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { startDerivedSync, stopDerivedSync } from '@/store/sync';

const base = {
  type: 'expense' as const,
  currency: 'USD' as const,
  rate: 1,
  category_id: null,
  note: '',
  payment_method: 'cash' as const,
};

const cat = (name: string) => useCategoryStore.getState().categories.find(c => c.name === name)!.id;

beforeEach(() => {
  initDB();
  useUserStore.setState({ primaryCurrency: 'USD' });
  useRateStore.setState({ lastRate: 25 });
  useTransactionStore.setState({ transactions: [], currentExchangeRate: 25, paymentMethodFilter: 'all' });
  useCategoryStore.getState().fetchCategories();
  useBudgetStore.getState().load();
});

afterEach(() => stopDerivedSync());

describe('useBudgetStore', () => {
  it('computes the balance over ALL transactions, not just the latest 50', () => {
    const add = useTransactionStore.getState().addTransaction;
    add({ ...base, type: 'income', amount: 100000, timestamp: 1 });
    for (let i = 0; i < 60; i++) add({ ...base, amount: 100, timestamp: 1000 + i });

    expect(useTransactionStore.getState().transactions).toHaveLength(50);
    useBudgetStore.getState().refresh();
    expect(useBudgetStore.getState().balance).toBe(100000 - 6000);
  });

  it('splits this month into spent, saved and per-category, ignoring last month', () => {
    const add = useTransactionStore.getState().addTransaction;
    const now = Date.now();
    add({ ...base, amount: 1500, category_id: cat('Groceries'), timestamp: now });
    add({ ...base, amount: 2500, currency: 'ZiG', category_id: cat('Groceries'), timestamp: now });
    add({ ...base, amount: 4000, category_id: cat('Savings'), timestamp: now });
    add({ ...base, type: 'income', amount: 30000, category_id: cat('Income'), timestamp: now });
    add({ ...base, amount: 99900, category_id: cat('Groceries'), timestamp: now - 40 * 864e5 });

    useBudgetStore.getState().refresh();
    const s = useBudgetStore.getState();
    expect(s.monthSpent).toBe(1600);
    expect(s.monthSaved).toBe(4000);
    expect(s.monthIncome).toBe(30000);
    expect(s.spentByCategory[String(cat('Groceries'))]).toBe(1600);
  });

  it('persists the monthly budget and category limits', () => {
    const s = useBudgetStore.getState();
    s.setMonthly({ cents: 60000, currency: 'USD' });
    s.setCategoryBudget(cat('Transport'), { cents: 5000, currency: 'ZiG' });

    useBudgetStore.setState({ monthly: null, categoryBudgets: {} });
    useBudgetStore.getState().load();
    expect(useBudgetStore.getState().monthly).toEqual({ cents: 60000, currency: 'USD' });
    expect(useBudgetStore.getState().categoryBudgets[cat('Transport')]).toEqual({ cents: 5000, currency: 'ZiG' });

    useBudgetStore.getState().setMonthly(null);
    useBudgetStore.getState().removeCategoryBudget(cat('Transport'));
    useBudgetStore.getState().load();
    expect(useBudgetStore.getState().monthly).toBeNull();
    expect(useBudgetStore.getState().categoryBudgets).toEqual({});
    expect(getPref('budget.monthly')).toBe('');
  });

  it('drops a category limit when the category is deleted', () => {
    const id = cat('Tech');
    useBudgetStore.getState().setCategoryBudget(id, { cents: 100, currency: 'USD' });
    useCategoryStore.getState().deleteCategory(id);
    useBudgetStore.setState({ categoryBudgets: {} });
    useBudgetStore.getState().load();
    expect(useBudgetStore.getState().categoryBudgets[id]).toBeUndefined();
  });

  it('records active days for streaks', () => {
    useTransactionStore.getState().addTransaction({ ...base, amount: 1, timestamp: Date.now() });
    useBudgetStore.getState().refresh();
    expect(useBudgetStore.getState().activeDays).toHaveLength(1);
  });

  it('refreshes automatically when synced data changes', () => {
    startDerivedSync();
    useTransactionStore.getState().addTransaction({ ...base, type: 'income', amount: 777, timestamp: 1 });
    expect(useBudgetStore.getState().balance).toBe(777);
    useUserStore.setState({ primaryCurrency: 'ZiG' });
    expect(useBudgetStore.getState().balance).toBe(777 * 25);
  });
});

describe('useGoalStore', () => {
  beforeEach(() => useGoalStore.getState().fetchGoals());

  it('creates, contributes (logging savings) and deletes goals', () => {
    const g = useGoalStore.getState();
    g.addGoal({ name: '  Rent deposit ', icon: 'home', target_cents: 50000, currency: 'USD' });
    const goal = useGoalStore.getState().goals[0];
    expect(goal).toMatchObject({ name: 'Rent deposit', saved_cents: 0, target_cents: 50000 });

    useGoalStore.getState().contribute(goal.id, 12000, { logTransaction: true });
    expect(useGoalStore.getState().goals[0].saved_cents).toBe(12000);
    const [tx] = useTransactionStore.getState().transactions;
    expect(tx).toMatchObject({ amount: 12000, category_id: cat('Savings'), note: 'Saved for Rent deposit' });

    useBudgetStore.getState().refresh();
    expect(useBudgetStore.getState().monthSpent).toBe(0);
    expect(useBudgetStore.getState().monthSaved).toBe(12000);

    useGoalStore.getState().deleteGoal(goal.id);
    expect(useGoalStore.getState().goals).toHaveLength(0);
  });

  it('ignores invalid goals and never goes below zero', () => {
    useGoalStore.getState().addGoal({ name: ' ', icon: 'flag', target_cents: 100, currency: 'USD' });
    useGoalStore.getState().addGoal({ name: 'x', icon: 'flag', target_cents: 0, currency: 'USD' });
    expect(useGoalStore.getState().goals).toHaveLength(0);

    useGoalStore.getState().addGoal({ name: 'Phone', icon: 'phone-portrait', target_cents: 100, currency: 'USD' });
    const id = useGoalStore.getState().goals[0].id;
    useGoalStore.getState().contribute(id, -500);
    expect(useGoalStore.getState().goals[0].saved_cents).toBe(0);
  });

  it('creates a Savings category if the user deleted it', () => {
    useCategoryStore.getState().deleteCategory(cat('Savings'));
    useGoalStore.getState().addGoal({ name: 'Trip', icon: 'airplane', target_cents: 100, currency: 'USD' });
    const id = useGoalStore.getState().goals[0].id;
    useGoalStore.getState().contribute(id, 50, { logTransaction: true });
    expect(useTransactionStore.getState().transactions[0].category_id).toBe(cat('Savings'));
  });

  it('updates a goal', () => {
    useGoalStore.getState().addGoal({ name: 'Laptop', icon: 'laptop', target_cents: 100, currency: 'USD' });
    const id = useGoalStore.getState().goals[0].id;
    useGoalStore.getState().updateGoal(id, { target_cents: 90000, name: 'MacBook' });
    expect(useGoalStore.getState().goals[0]).toMatchObject({ name: 'MacBook', target_cents: 90000 });
  });
});

describe('income excludes savings withdrawals', () => {
  it('nets money taken back out of savings', () => {
    const add = useTransactionStore.getState().addTransaction;
    add({ ...base, amount: 5000, category_id: cat('Savings'), timestamp: Date.now() });
    add({ ...base, type: 'income', amount: 2000, category_id: cat('Savings'), timestamp: Date.now() });
    add({ ...base, type: 'income', amount: 30000, category_id: cat('Income'), timestamp: Date.now() });
    useBudgetStore.getState().refresh();
    expect(useBudgetStore.getState().monthIncome).toBe(30000);
    expect(useBudgetStore.getState().monthSaved).toBe(3000);
  });
});

describe('goal withdrawals and plans', () => {
  beforeEach(() => useGoalStore.getState().fetchGoals());

  it('takes money out (capped), back into a wallet, without counting as income', () => {
    const g = useGoalStore.getState();
    g.addGoal({ name: 'Trip', icon: 'airplane', target_cents: 10000, currency: 'USD' });
    const id = useGoalStore.getState().goals[0].id;
    useGoalStore.getState().contribute(id, 4000, { logTransaction: true });
    expect(useGoalStore.getState().withdraw(id, 9999)).toBe(4000);
    expect(useGoalStore.getState().goals[0].saved_cents).toBe(0);
    expect(useTransactionStore.getState().transactions[0]).toMatchObject({ type: 'income', amount: 4000, note: 'From goal: Trip' });
    useBudgetStore.getState().refresh();
    expect(useBudgetStore.getState().monthIncome).toBe(0);
    expect(useBudgetStore.getState().monthSaved).toBe(0);
    expect(useGoalStore.getState().withdraw(id, 100)).toBe(0);
  });

  it('works out a weekly plan', () => {
    const { goalPlan, endOfMonthIn } = jest.requireActual('@/features/budget/compute');
    const now = new Date(2026, 11, 16).getTime();
    expect(goalPlan(10000, 10000, null, now)).toEqual({ kind: 'done' });
    expect(goalPlan(0, 10000, null, now)).toEqual({ kind: 'open' });
    expect(goalPlan(0, 10000, now - 1, now)).toEqual({ kind: 'late', remaining: 10000 });
    const deadline = now + 10 * 7 * 864e5;
    expect(goalPlan(2000, 10000, deadline, now)).toEqual({ kind: 'plan', perWeek: 800, weeksLeft: 10, remaining: 8000 });
    expect(new Date(endOfMonthIn(6, new Date(2026, 11, 16)))).toEqual(new Date(2027, 5, 30, 23, 59, 59));
  });
});
