import React from 'react';
import { act, fireEvent, renderWithProviders, screen, within } from '../../../../test/render';
import { initDB } from '@/api/db';
import { useBudgetStore } from '@/store/useBudgetStore';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useGoalStore } from '@/store/useGoalStore';
import { useRateStore } from '@/store/useRateStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { MonthlyBudgetCard } from '../MonthlyBudgetCard';
import { CategoryBudgets } from '../CategoryBudgets';
import { Goals } from '../Goals';

const cat = (name: string) => useCategoryStore.getState().categories.find(c => c.name === name)!.id;

beforeEach(() => {
  jest.useFakeTimers();
  initDB();
  useUserStore.setState({ primaryCurrency: 'USD' });
  useRateStore.setState({ lastRate: 25 });
  useTransactionStore.setState({ transactions: [], currentExchangeRate: 25 });
  useCategoryStore.getState().fetchCategories();
  useBudgetStore.getState().load();
  useGoalStore.getState().fetchGoals();
});
afterEach(() => jest.useRealTimers());

function spend(cents: number, name = 'Groceries') {
  useTransactionStore.getState().addTransaction({
    type: 'expense', amount: cents, currency: 'USD', rate: 1, category_id: cat(name),
    note: '', payment_method: 'cash', timestamp: Date.now(),
  });
  useBudgetStore.getState().refresh();
}

describe('MonthlyBudgetCard', () => {
  it('prompts to set a budget, then shows progress', () => {
    renderWithProviders(<MonthlyBudgetCard />);
    expect(screen.getByTestId('monthly-budget-empty')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Set budget' }));
    fireEvent.changeText(screen.getByTestId('amount-sheet-input'), '600');
    fireEvent.press(screen.getByRole('button', { name: 'Save budget' }));

    expect(useBudgetStore.getState().monthly).toEqual({ cents: 60000, currency: 'USD' });
    expect(
      screen.getByRole('button', { name: 'Monthly budget: 0 percent used. $600.00 left. Tap to edit' }),
    ).toBeTruthy();
  });

  it('flags overspending', () => {
    useBudgetStore.getState().setMonthly({ cents: 1000, currency: 'USD' });
    act(() => spend(1500));
    renderWithProviders(<MonthlyBudgetCard />);
    expect(screen.getByTestId('budget-left')).toHaveTextContent('Over by $5.00');
  });

  it('validates the amount', () => {
    renderWithProviders(<MonthlyBudgetCard />);
    fireEvent.press(screen.getByRole('button', { name: 'Set budget' }));
    fireEvent.press(screen.getByRole('button', { name: 'Save budget' }));
    expect(screen.getByText('Enter an amount above 0')).toBeTruthy();
  });
});

describe('CategoryBudgets', () => {
  it('adds a limit for a picked category and shows usage', () => {
    act(() => spend(4500, 'Transport'));
    renderWithProviders(<CategoryBudgets />);
    fireEvent.press(screen.getByText('+ Add'));
    fireEvent.press(screen.getByTestId(`budget-pick-${cat('Transport')}`));
    fireEvent.changeText(screen.getByTestId('amount-sheet-input'), '50');
    fireEvent.press(screen.getByRole('button', { name: 'Save limit' }));

    const row = screen.getByTestId(`budget-row-${cat('Transport')}`);
    expect(within(row).getByText('$45.00 / $50.00')).toBeTruthy();
  });

  it('does not offer savings as a budget category', () => {
    renderWithProviders(<CategoryBudgets />);
    fireEvent.press(screen.getByText('+ Add'));
    expect(screen.queryByTestId(`budget-pick-${cat('Savings')}`)).toBeNull();
  });

  it('removes a limit', () => {
    useBudgetStore.getState().setCategoryBudget(cat('Tech'), { cents: 100, currency: 'USD' });
    renderWithProviders(<CategoryBudgets />);
    fireEvent.press(screen.getByTestId(`budget-row-${cat('Tech')}`));
    fireEvent.press(screen.getByRole('button', { name: 'Remove limit' }));
    expect(useBudgetStore.getState().categoryBudgets).toEqual({});
  });
});

describe('Goals', () => {
  it('creates a goal and celebrates when it is reached', () => {
    renderWithProviders(<Goals />);
    fireEvent.press(screen.getByRole('button', { name: 'Create a goal' }));
    fireEvent.changeText(screen.getByLabelText('Name'), 'Phone');
    fireEvent.changeText(screen.getByLabelText('Target'), '100');
    fireEvent.press(screen.getByRole('button', { name: 'Create goal' }));

    const goal = useGoalStore.getState().goals[0];
    expect(goal).toMatchObject({ name: 'Phone', target_cents: 10000 });

    fireEvent.press(screen.getByRole('button', { name: 'Add money' }));
    fireEvent.changeText(screen.getByTestId('amount-sheet-input'), '100');
    fireEvent.press(screen.getAllByRole('button', { name: 'Add money' }).at(-1)!);

    expect(useGoalStore.getState().goals[0].saved_cents).toBe(10000);
    expect(screen.getByText('Goal reached: Phone 🎉')).toBeTruthy();
    expect(screen.getByTestId('confetti')).toBeTruthy();
  });

  it('sets a deadline, shows the weekly plan and takes money out from the detail sheet', () => {
    renderWithProviders(<Goals />);
    fireEvent.press(screen.getByRole('button', { name: 'Create a goal' }));
    fireEvent.changeText(screen.getByLabelText('Name'), 'Laptop');
    fireEvent.changeText(screen.getByLabelText('Target'), '520');
    fireEvent.press(screen.getByRole('button', { name: '6 months' }));
    fireEvent.press(screen.getByRole('button', { name: 'Create goal' }));
    const goal = useGoalStore.getState().goals[0];
    expect(goal.deadline).toBeGreaterThan(Date.now());
    expect(screen.getByText(/^\$\d+\.\d{2}\/week to make \w{3} \d{4}$/)).toBeTruthy();

    act(() => useGoalStore.getState().contribute(goal.id, 5000));
    fireEvent.press(screen.getByTestId(`goal-open-${goal.id}`));
    expect(screen.getByTestId('goal-saved')).toHaveTextContent('$50.00');
    fireEvent.press(screen.getByRole('button', { name: 'Take money out' }));
    fireEvent.changeText(screen.getByTestId('amount-sheet-input'), '20');
    fireEvent.press(screen.getByRole('button', { name: 'Take out' }));
    expect(useGoalStore.getState().goals[0].saved_cents).toBe(3000);
    expect(screen.getByText('$20.00 taken out of Laptop')).toBeTruthy();
  });

  it('deletes a goal after a second tap', () => {
    useGoalStore.getState().addGoal({ name: 'Bike', icon: 'flag', target_cents: 100, currency: 'USD' });
    renderWithProviders(<Goals />);
    const id = useGoalStore.getState().goals[0].id;
    fireEvent.press(screen.getByTestId(`goal-open-${id}`));
    fireEvent.press(screen.getByRole('button', { name: 'Delete goal' }));
    fireEvent.press(screen.getByRole('button', { name: 'Tap again to delete goal' }));
    expect(useGoalStore.getState().goals).toHaveLength(0);
  });

  it('validates new goals', () => {
    renderWithProviders(<Goals />);
    fireEvent.press(screen.getByText('+ New goal'));
    fireEvent.press(screen.getByRole('button', { name: 'Create goal' }));
    expect(screen.getByText('Give your goal a name')).toBeTruthy();
  });
});
