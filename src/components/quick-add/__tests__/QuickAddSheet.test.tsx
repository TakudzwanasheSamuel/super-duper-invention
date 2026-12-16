import React from 'react';
import { act, fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { QuickAddSheet } from '../QuickAddSheet';
import { initDB } from '@/api/db';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useRateStore } from '@/store/useRateStore';
import { useUserStore } from '@/store/useUserStore';
import { useWalletStore } from '@/store/useWalletStore';
import { createWallet } from '@/api/wallets';
import { startDerivedSync, stopDerivedSync } from '@/store/sync';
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
  useWalletStore.getState().fetch();
});

afterEach(() => jest.useRealTimers());

const categoryId = (name: string) => useCategoryStore.getState().categories.find(c => c.name === name)!.id;

describe('QuickAddSheet', () => {
  it('files the spend by what you type, until you pick a category yourself', () => {
    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    press('3');
    fireEvent.press(screen.getByTestId('add-note'));
    fireEvent.changeText(screen.getByTestId('note-input'), 'Econet bundle');
    expect(screen.getByTestId(`category-${categoryId('Tech')}`).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('auto-category')).toHaveTextContent(/^Filed under Tech because of “econet”\./);

    fireEvent.press(screen.getByTestId(`category-${categoryId('Groceries')}`));
    expect(screen.queryByTestId('auto-category')).toBeNull();
    fireEvent.changeText(screen.getByTestId('note-input'), 'Kombi');
    fireEvent.press(screen.getByTestId('save-transaction'));
    expect(useTransactionStore.getState().transactions[0]).toMatchObject({ note: 'Kombi', category_id: categoryId('Groceries') });
  });

  it('logs an expense with category, method and note, then offers Undo', () => {
    const onClose = jest.fn();
    renderWithProviders(<QuickAddSheet onClose={onClose} />);

    press('1', '2', '.', '5');
    expect(screen.getByTestId('amount-display')).toHaveTextContent('$12.5');
    expect(screen.getByTestId('conversion')).toHaveTextContent(/^≈ ZiG 312\.50 · 1 USD = 25\.00 ZiG$/);

    fireEvent.press(screen.getByTestId(`category-${categoryId('Transport')}`));
    fireEvent.press(screen.getByTestId('method-ecocash'));
    fireEvent.press(screen.getByTestId('add-note'));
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

  it('picks a wallet, shows its balance and books the transaction to it', () => {
    const eco = createWallet({ name: 'EcoCash', method: 'ecocash', currency: 'USD', opening_cents: 2000 });
    useWalletStore.getState().fetch();
    startDerivedSync();
    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    expect(screen.getByTestId(`wallet-${eco}`)).toHaveTextContent('EcoCash · $20.00');
    expect(screen.queryByTestId('method-ecocash')).toBeNull();
    fireEvent.press(screen.getByTestId(`wallet-${eco}`));
    press('5');
    fireEvent.press(screen.getByTestId('save-transaction'));
    expect(useTransactionStore.getState().transactions[0]).toMatchObject({ wallet_id: eco, payment_method: 'ecocash' });
    expect(useWalletStore.getState().wallets.find(w => w.id === eco)?.balance).toBe(1500);
    stopDerivedSync();
  });

  it('defaults to the cash wallet for a first-time user', () => {
    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    const cash = useWalletStore.getState().wallets.find(w => w.method === 'cash')!;
    expect(screen.getByTestId(`wallet-${cash.id}`)).toBeSelected();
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

    useWalletStore.getState().fetch();
    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    expect(screen.getByTestId('currency-toggle')).toHaveTextContent(/ZiG/);
    const bank = useWalletStore.getState().wallets.find(w => w.method === 'bank' && w.currency === 'ZiG')!;
    expect(screen.getByTestId(`wallet-${bank.id}`)).toBeSelected();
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

describe('QuickAddSheet dates and repeats', () => {
  it('backdates to yesterday or further, keeping the time of day', () => {
    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    press('3');
    fireEvent.press(screen.getByTestId('date-yesterday'));
    fireEvent.press(screen.getByTestId('save-transaction'));
    const [tx] = useTransactionStore.getState().transactions;
    const d = new Date(tx.timestamp);
    const y = new Date();
    y.setDate(y.getDate() - 1);
    expect(d.toDateString()).toBe(y.toDateString());
    expect(screen.getByText(/· yesterday$/)).toBeTruthy();
  });

  it('steps back through earlier days', () => {
    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId('date-earlier'));
    fireEvent.press(screen.getByRole('button', { name: 'Earlier day' }));
    const d = new Date();
    d.setDate(d.getDate() - 3);
    expect(screen.getByTestId('date-label')).toHaveTextContent(new RegExp(`^\\w{3} ${d.getDate()} `));
    fireEvent.press(screen.getByRole('button', { name: 'Later day' }));
    fireEvent.press(screen.getByRole('button', { name: 'Later day' }));
    expect(screen.getByTestId('date-yesterday')).toBeSelected();
  });

  it('offers repeated spends and fills the draft in one tap', () => {
    const add = (note: string, amount: number) =>
      useTransactionStore.getState().addTransaction({
        type: 'expense', amount, currency: 'USD', rate: 1, category_id: categoryId('Transport'),
        note, payment_method: 'cash', timestamp: Date.now() - 864e5,
      });
    add('Kombi', 150);
    add('Kombi', 150);
    add('Bread', 100);
    add('Transfer fee', 40);

    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    expect(screen.getByTestId('repeat-0')).toHaveTextContent('↺ Kombi · $1.50');
    expect(screen.queryByText(/Transfer fee/)).toBeNull();
    fireEvent.press(screen.getByTestId('repeat-0'));
    expect(screen.getByTestId('amount-display')).toHaveTextContent('$1.50');
    expect(screen.getByTestId('note-input').props.value).toBe('Kombi');
    expect(screen.queryByTestId('repeat-0')).toBeNull();
    fireEvent.press(screen.getByTestId('save-transaction'));
    expect(useTransactionStore.getState().transactions.filter(t => t.note === 'Kombi')).toHaveLength(3);
  });
});

describe('QuickAddSheet budget alerts', () => {
  const { useBudgetStore } = jest.requireActual('@/store/useBudgetStore');
  it('warns when an entry crosses 80% of a category budget', () => {
    useBudgetStore.getState().load();
    useBudgetStore.getState().setCategoryBudget(categoryId('Transport'), { cents: 1000, currency: 'USD' });
    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId(`category-${categoryId('Transport')}`));
    press('9');
    fireEvent.press(screen.getByTestId('save-transaction'));
    expect(screen.getByText('Logged $9.00 · Transport. Transport at 90%, $1.00 left')).toBeTruthy();
  });

  it('flags going over the monthly budget', () => {
    useBudgetStore.getState().load();
    useBudgetStore.getState().setMonthly({ cents: 500, currency: 'USD' });
    renderWithProviders(<QuickAddSheet onClose={jest.fn()} />);
    press('8');
    fireEvent.press(screen.getByTestId('save-transaction'));
    expect(screen.getByText(/Monthly budget is over by \$3\.00$/)).toBeTruthy();
  });
});
