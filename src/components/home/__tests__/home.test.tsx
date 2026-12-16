import React from 'react';
import { act, fireEvent, renderWithProviders, screen, within } from '../../../../test/render';
import { initDB } from '@/api/db';
import { useBudgetStore } from '@/store/useBudgetStore';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useRateStore } from '@/store/useRateStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { startDerivedSync, stopDerivedSync } from '@/store/sync';
import { getPref } from '@/api/prefs';
import { HomeHeader } from '../HomeHeader';
import { BalanceCard } from '../BalanceCard';
import { SafeToSpendCard } from '../SafeToSpendCard';
import { BudgetPeek } from '../BudgetPeek';
import { ActivityFeed } from '../ActivityFeed';
import HomeScreen from '@/app/(tabs)/index';

const { mockRouter } = jest.requireMock('expo-router');
const cat = (name: string) => useCategoryStore.getState().categories.find(c => c.name === name)!.id;

function log(over: Partial<Parameters<ReturnType<typeof useTransactionStore.getState>['addTransaction']>[0]> = {}) {
  return useTransactionStore.getState().addTransaction({
    type: 'expense', amount: 1000, currency: 'USD', rate: 1, category_id: cat('Groceries'),
    note: '', payment_method: 'cash', timestamp: Date.now(), ...over,
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  initDB();
  useUserStore.setState({ primaryCurrency: 'USD', userName: 'Taku', hideAmounts: false });
  useRateStore.setState({ lastRate: 25 });
  useTransactionStore.setState({ transactions: [], currentExchangeRate: 25, paymentMethodFilter: 'all' });
  useCategoryStore.getState().fetchCategories();
  useBudgetStore.getState().load();
  startDerivedSync();
});
afterEach(() => {
  stopDerivedSync();
  jest.useRealTimers();
});

describe('HomeHeader', () => {
  it('greets by first name and toggles privacy (persisted)', () => {
    renderWithProviders(<HomeHeader now={new Date(2026, 11, 16, 8)} />);
    expect(screen.getByTestId('greeting')).toHaveTextContent(/, Taku$/);
    fireEvent.press(screen.getByRole('button', { name: 'Hide amounts' }));
    expect(useUserStore.getState().hideAmounts).toBe(true);
    expect(getPref('privacy.hideAmounts')).toBe('1');
    expect(screen.getByRole('button', { name: 'Show amounts' })).toBeTruthy();
  });

  it('shows the logging streak', () => {
    act(() => {
      log();
    });
    renderWithProviders(<HomeHeader />);
    expect(screen.getByLabelText('1 day logging streak')).toBeTruthy();
  });
});

describe('BalanceCard', () => {
  it('shows the all-time balance and flips currency', () => {
    act(() => {
      log({ type: 'income', amount: 50000, category_id: cat('Income') });
      log({ amount: 2000 });
    });
    renderWithProviders(<BalanceCard />);
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('$480.00');

    fireEvent.press(screen.getByTestId('balance-card'));
    act(() => jest.advanceTimersByTime(200));
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('ZiG 12,000.00');
  });

  it('masks amounts in privacy mode', () => {
    useUserStore.setState({ hideAmounts: true });
    renderWithProviders(<BalanceCard />);
    expect(screen.getByTestId('balance-amount')).toHaveTextContent('••••');
  });
});

describe('SafeToSpendCard', () => {
  it('nudges to set a budget', () => {
    renderWithProviders(<SafeToSpendCard />);
    fireEvent.press(screen.getByTestId('safe-to-spend-cta'));
    expect(mockRouter.push).toHaveBeenCalledWith('/plan');
  });

  it('shows a daily allowance once a budget exists', () => {
    useBudgetStore.getState().setMonthly({ cents: 1_000_000, currency: 'USD' });
    renderWithProviders(<SafeToSpendCard />);
    expect(screen.getByTestId('safe-amount')).toBeTruthy();
  });

  it('switches tone when over budget', () => {
    useBudgetStore.getState().setMonthly({ cents: 500, currency: 'USD' });
    act(() => {
      log({ amount: 1000 });
    });
    renderWithProviders(<SafeToSpendCard />);
    expect(screen.getByText('Over budget')).toBeTruthy();
  });
});

describe('BudgetPeek', () => {
  it('renders nothing without category budgets', () => {
    renderWithProviders(<BudgetPeek />);
    expect(screen.queryByText('Budgets')).toBeNull();
  });

  it('orders categories by risk', () => {
    useBudgetStore.getState().setCategoryBudget(cat('Transport'), { cents: 10000, currency: 'USD' });
    useBudgetStore.getState().setCategoryBudget(cat('Groceries'), { cents: 1000, currency: 'USD' });
    act(() => {
      log({ amount: 900 });
    });
    renderWithProviders(<BudgetPeek />);
    const peeks = screen.getAllByTestId(/^peek-/).map(p => p.props.testID);
    expect(peeks).toEqual([`peek-${cat('Groceries')}`, `peek-${cat('Transport')}`]);
  });
});

describe('ActivityFeed', () => {
  it('shows an empty state', () => {
    renderWithProviders(<ActivityFeed />);
    expect(screen.getByTestId('activity-empty')).toBeTruthy();
  });

  it('groups by day and shows method + signed amounts', () => {
    act(() => {
      log({ note: 'Bread', payment_method: 'ecocash' });
      log({ type: 'income', amount: 2500, category_id: cat('Income'), payment_method: 'bank' });
    });
    renderWithProviders(<ActivityFeed />);
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('Bread')).toBeTruthy();
    expect(screen.getByText(/Groceries · EcoCash/)).toBeTruthy();
    expect(screen.getByText('+$25.00')).toBeTruthy();
    expect(screen.getByText('−$10.00')).toBeTruthy();
  });

  it('deletes with Undo restoring the row', () => {
    let id: number | null = null;
    act(() => {
      id = log({ note: 'Airtime' });
    });
    renderWithProviders(<ActivityFeed />);
    fireEvent.press(screen.getByTestId(`delete-${id}`));
    expect(useTransactionStore.getState().transactions).toHaveLength(0);
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(useTransactionStore.getState().transactions[0]).toMatchObject({ note: 'Airtime', amount: 1000 });
  });

  it('links to all activity', () => {
    act(() => {
      log();
    });
    renderWithProviders(<ActivityFeed />);
    fireEvent.press(screen.getByText('See all'));
    expect(mockRouter.push).toHaveBeenCalledWith('/insights');
  });
});

describe('HomeScreen', () => {
  it('composes the dashboard', () => {
    act(() => {
      log({ note: 'Sadza' });
    });
    renderWithProviders(<HomeScreen />);
    expect(screen.getByTestId('balance-card')).toBeTruthy();
    expect(screen.getByTestId('safe-to-spend-cta')).toBeTruthy();
    expect(within(screen.getByTestId(/^tx-\d+$/)).getByText('Sadza')).toBeTruthy();
  });
});
