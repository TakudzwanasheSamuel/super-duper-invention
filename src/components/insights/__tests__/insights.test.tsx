import React from 'react';
import { act, fireEvent, renderWithProviders, screen, within } from '../../../../test/render';
import { initDB } from '@/api/db';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useRateStore } from '@/store/useRateStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import InsightsScreen from '@/app/(tabs)/insights';
import { shiftDays, TransactionEditSheet } from '../TransactionEditSheet';

const NOW = new Date(2026, 11, 16, 12);
const cat = (name: string) => useCategoryStore.getState().categories.find(c => c.name === name)!.id;
const add = (over: Record<string, unknown>) =>
  useTransactionStore.getState().addTransaction({
    type: 'expense', amount: 1000, currency: 'USD', rate: 1, category_id: cat('Groceries'),
    note: '', payment_method: 'cash', timestamp: NOW.getTime(), ...over,
  } as any);

beforeEach(() => {
  jest.useFakeTimers();
  initDB();
  useUserStore.setState({ primaryCurrency: 'USD', hideAmounts: false });
  useRateStore.setState({ lastRate: 25 });
  useTransactionStore.setState({ transactions: [], currentExchangeRate: 25, paymentMethodFilter: 'all' });
  useCategoryStore.getState().fetchCategories();
  act(() => {
    add({ amount: 6000, note: 'Pick n Pay', timestamp: new Date(2026, 11, 4, 10).getTime() });
    add({ amount: 2000, category_id: cat('Transport'), note: 'Kombi', payment_method: 'ecocash', timestamp: new Date(2026, 11, 11, 8).getTime() });
    add({ amount: 9000, category_id: cat('Savings'), timestamp: new Date(2026, 11, 12).getTime() });
    add({ type: 'income', amount: 50000, category_id: cat('Income'), note: 'Salary', payment_method: 'bank', timestamp: new Date(2026, 11, 1).getTime() });
    add({ amount: 10000, timestamp: new Date(2026, 10, 20).getTime() });
  });
});
afterEach(() => jest.useRealTimers());

describe('InsightsScreen', () => {
  it('summarises the month against last month', () => {
    renderWithProviders(<InsightsScreen now={NOW} />);
    expect(screen.getByTestId('insights-month')).toHaveTextContent('December 2026');
    const head = screen.getByTestId('insights-headline');
    expect(within(head).getByText(/80/)).toBeTruthy();
    expect(screen.getByTestId('insights-delta')).toHaveTextContent('20% less than November');
    expect(within(head).getByText(/Biggest: Groceries \(75%\)/)).toBeTruthy();
  });

  it('lists categories (excluding savings) and filters transactions by one', () => {
    renderWithProviders(<InsightsScreen now={NOW} />);
    expect(screen.queryByTestId(`legend-${cat('Savings')}`)).toBeNull();
    fireEvent.press(screen.getByTestId(`legend-${cat('Transport')}`));
    expect(screen.getByTestId('category-filter')).toHaveTextContent('Transport ✕');
    expect(screen.getByText('Kombi')).toBeTruthy();
    expect(screen.queryByText('Pick n Pay')).toBeNull();
    fireEvent.press(screen.getByTestId('category-filter'));
    expect(screen.getByText('Pick n Pay')).toBeTruthy();
  });

  it('shows cash flow: income, what was kept and the in/out chart', () => {
    renderWithProviders(<InsightsScreen now={NOW} />);
    expect(screen.getByTestId('insights-kept')).toHaveTextContent('In $500.00 · kept 84%');
    expect(screen.getByTestId('trend-value')).toHaveTextContent('Dec: in $500.00 · out $80.00 · kept 84%');
    fireEvent.press(screen.getByTestId('trend-month-2026-11'));
    expect(screen.getByTestId('trend-value')).toHaveTextContent('Nov: in $0.00 · out $100.00');
  });

  it('navigates months but not into the future', () => {
    renderWithProviders(<InsightsScreen now={NOW} />);
    fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByTestId('insights-month')).toHaveTextContent('December 2026');
    fireEvent.press(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByTestId('insights-month')).toHaveTextContent('November 2026');
    // No October data, so there is nothing to compare against.
    expect(screen.queryByTestId('insights-delta')).toBeNull();
  });

  it('jumps months from the trend chart', () => {
    renderWithProviders(<InsightsScreen now={NOW} />);
    fireEvent.press(screen.getByTestId('trend-month-2026-11'));
    expect(screen.getByTestId('insights-month')).toHaveTextContent('November 2026');
  });

  it('searches and filters transactions', () => {
    renderWithProviders(<InsightsScreen now={NOW} />);
    fireEvent.changeText(screen.getByTestId('tx-search'), 'kombi');
    expect(screen.getByText('Kombi')).toBeTruthy();
    expect(screen.queryByText('Salary')).toBeNull();

    fireEvent.changeText(screen.getByTestId('tx-search'), '');
    fireEvent.press(screen.getByTestId('type-income'));
    expect(screen.getByText('Salary')).toBeTruthy();
    expect(screen.queryByText('Kombi')).toBeNull();

    fireEvent.press(screen.getByTestId('type-all'));
    fireEvent.press(screen.getByTestId('filter-ecocash'));
    expect(screen.getByText('Kombi')).toBeTruthy();
    expect(screen.queryByText('Salary')).toBeNull();

    fireEvent.changeText(screen.getByTestId('tx-search'), 'nothing like this');
    expect(screen.getByTestId('tx-empty')).toBeTruthy();
  });

  it('masks figures in privacy mode', () => {
    useUserStore.setState({ hideAmounts: true });
    renderWithProviders(<InsightsScreen now={NOW} />);
    expect(screen.getAllByText('••••').length).toBeGreaterThan(0);
  });
});

describe('TransactionEditSheet', () => {
  it('edits amount, method and date', () => {
    const tx = useTransactionStore.getState().transactions.find(t => t.note === 'Kombi')!;
    const onClose = jest.fn();
    renderWithProviders(<TransactionEditSheet tx={tx} onClose={onClose} />);
    fireEvent.changeText(screen.getByTestId('edit-amount'), '3.50');
    fireEvent.press(screen.getByTestId('edit-method-innbucks'));
    fireEvent.press(screen.getByRole('button', { name: 'Previous day' }));
    expect(screen.getByTestId('edit-date')).toHaveTextContent('Thu 10 Dec 2026 · 08:00');
    fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    const saved = useTransactionStore.getState().transactions.find(t => t.id === tx.id)!;
    expect(saved).toMatchObject({ amount: 350, payment_method: 'innbucks' });
    expect(new Date(saved.timestamp).getDate()).toBe(10);
    expect(onClose).toHaveBeenCalled();
  });

  it('rejects a bad amount and deletes with undo', () => {
    const tx = useTransactionStore.getState().transactions.find(t => t.note === 'Kombi')!;
    const { rerender } = renderWithProviders(<TransactionEditSheet tx={tx} onClose={jest.fn()} />);
    fireEvent.changeText(screen.getByTestId('edit-amount'), '0');
    fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText('Enter an amount above 0')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Delete transaction' }));
    expect(useTransactionStore.getState().transactions.find(t => t.note === 'Kombi')).toBeUndefined();
    rerender(<TransactionEditSheet tx={null} onClose={jest.fn()} />);
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(useTransactionStore.getState().transactions.find(t => t.note === 'Kombi')).toBeTruthy();
  });

  it('shifts days keeping the time', () => {
    const ts = new Date(2026, 11, 31, 14, 5).getTime();
    const next = new Date(shiftDays(ts, 1));
    expect([next.getFullYear(), next.getMonth(), next.getDate(), next.getHours(), next.getMinutes()]).toEqual([2027, 0, 1, 14, 5]);
  });
});
