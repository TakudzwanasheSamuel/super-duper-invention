import React from 'react';
import { act, fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { QuickAddSheet } from '../QuickAddSheet';
import { initDB } from '@/api/db';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useRateStore } from '@/store/useRateStore';
import { useUserStore } from '@/store/useUserStore';
import * as Haptics from 'expo-haptics';

function press(...keys: string[]) {
  keys.forEach(k => fireEvent.press(screen.getByTestId(`key-${k}`)));
}

beforeEach(() => {
  jest.useFakeTimers();
  initDB();
  useUserStore.setState({ primaryCurrency: 'USD' });
  useRateStore.setState({ lastRate: 25 });
  useTransactionStore.setState({ transactions: [], currentExchangeRate: 25, paymentMethodFilter: 'all' });
  useCategoryStore.getState().fetchCategories();
});

afterEach(() => jest.useRealTimers());

const categoryId = (name: string) => useCategoryStore.getState().categories.find(c => c.name === name)!.id;

describe('QuickAddSheet', () => {
  it('logs an expense with category, method and note, then offers Undo', () => {
    const onClose = jest.fn();
    renderWithProviders(<QuickAddSheet onClose={onClose} />);

    press('1', '2', '.', '5');
    expect(screen.getByTestId('amount-display')).toHaveTextContent('$12.5');
    expect(screen.getByTestId('conversion')).toHaveTextContent(/^≈ ZiG 312\.50 · 1 USD = 25\.00 ZiG$/);

    fireEvent.press(screen.getByTestId(`category-${categoryId('Transport')}`));
    fireEvent.press(screen.getByTestId('method-ecocash'));
    fireEvent.press(screen.getByText('+ Add a note'));
    fireEvent.changeText(screen.getByTestId('note-input'), 'Kombi to town');
    fireEvent.press(screen.getByTestId('save-transaction'));

    const [tx] = useTransactionStore.getState().transactions;
    expect(tx).toMatchObject({
      type: 'expense',
      amount: 1250,
      currency: 'USD',
      payment_method: 'ecocash',
      note: 'Kombi to town',
      category_id: categoryId('Transport'),
      rate: 25,
    });
    expect(onClose).toHaveBeenCalled();
    expect(screen.getByText('Logged $12.50 · Transport')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(useTransactionStore.getState().transactions).toHaveLength(0);
  });

  it('refuses to save an empty amount', () => {
    const onClose = jest.fn();
    renderWithProviders(<QuickAddSheet onClose={onClose} />);
    fireEvent.press(screen.getByTestId('save-transaction'));
    expect(onClose).not.toHaveBeenCalled();
    expect(useTransactionStore.getState().transactions).toHaveLength(0);
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('error');
  });

  it('switches to income in ZiG and remembers choices next time', () => {
    const { unmount } = renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    fireEvent.press(screen.getByRole('tab', { name: 'Income' }));
    fireEvent.press(screen.getByTestId('currency-toggle'));
    fireEvent.press(screen.getByTestId('method-bank'));
    press('5', '0', '0');
    fireEvent.press(screen.getByTestId('save-transaction'));

    expect(useTransactionStore.getState().transactions[0]).toMatchObject({
      type: 'income',
      currency: 'ZiG',
      amount: 50000,
      payment_method: 'bank',
      category_id: categoryId('Income'),
    });
    act(() => jest.runOnlyPendingTimers());
    unmount();

    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    expect(screen.getByTestId('currency-toggle')).toHaveTextContent(/ZiG/);
    expect(screen.getByTestId('method-bank')).toBeSelected();
  });

  it('long-pressing delete clears the amount', () => {
    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    press('9', '9');
    fireEvent(screen.getByTestId('key-back'), 'longPress');
    expect(screen.getByTestId('amount-display')).toHaveTextContent('$0');
  });

  it('closes from the backdrop and the close button', () => {
    const onClose = jest.fn();
    renderWithProviders(<QuickAddSheet onClose={onClose} />);
    fireEvent.press(screen.getByRole('button', { name: 'Close quick add' }));
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
