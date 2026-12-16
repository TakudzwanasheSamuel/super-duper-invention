import React from 'react';
import { act, fireEvent, renderWithProviders, screen, within } from '../../../test/render';
import { initDB } from '@/api/db';
import { getPref } from '@/api/prefs';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useGroceryStore } from '@/store/useGroceryStore';
import { useRateStore } from '@/store/useRateStore';
import { useSubscriptionStore } from '@/store/useSubscriptionStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { useWalletStore } from '@/store/useWalletStore';
import { all } from '@/api/sql';
import CategoryManager from '@/components/CategoryManager';
import SubscriptionManager from '@/components/SubscriptionManager';
import GroceryList from '@/components/GroceryList';
import { AppearanceCard } from '@/components/me/AppearanceCard';

const cat = (name: string) => useCategoryStore.getState().categories.find(c => c.name === name);

beforeEach(() => {
  jest.useFakeTimers();
  initDB();
  useUserStore.setState({ primaryCurrency: 'USD', themeMode: 'dark', hideAmounts: false });
  useRateStore.setState({ lastRate: 25 });
  useTransactionStore.setState({ transactions: [], currentExchangeRate: 25, paymentMethodFilter: 'all' });
  useCategoryStore.getState().fetchCategories();
  useSubscriptionStore.getState().fetchSubscriptions();
  useGroceryStore.getState().fetchGroceryItems();
});
afterEach(() => jest.useRealTimers());

describe('CategoryManager', () => {
  it('creates a category with an icon', () => {
    renderWithProviders(<CategoryManager />);
    fireEvent.press(screen.getByRole('button', { name: 'New expense category' }));
    fireEvent.changeText(screen.getByLabelText('Name'), 'Airtime');
    fireEvent.press(screen.getByRole('button', { name: 'Tech icon' }));
    fireEvent.press(screen.getByRole('button', { name: 'Create category' }));
    expect(cat('Airtime')).toMatchObject({ type: 'expense', icon_name: 'computer' });
  });

  it('renames and needs two taps to delete', () => {
    renderWithProviders(<CategoryManager />);
    const id = cat('Tech')!.id;
    fireEvent.press(screen.getByTestId(`cat-${id}`));
    fireEvent.changeText(screen.getByLabelText('Name'), 'Gadgets');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(cat('Gadgets')?.id).toBe(id);

    fireEvent.press(screen.getByTestId(`cat-${id}`));
    fireEvent.press(screen.getByRole('button', { name: 'Delete category' }));
    expect(cat('Gadgets')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Tap again to delete' }));
    expect(cat('Gadgets')).toBeUndefined();
  });

  it('requires a name', () => {
    renderWithProviders(<CategoryManager />);
    fireEvent.press(screen.getByRole('button', { name: 'New income category' }));
    fireEvent.press(screen.getByRole('button', { name: 'Create category' }));
    expect(screen.getByText('Enter a name')).toBeTruthy();
  });
});

describe('SubscriptionManager', () => {
  it('treats a bill added after its day as already paid this month', () => {
    jest.setSystemTime(new Date(2026, 11, 16, 12));
    renderWithProviders(<SubscriptionManager />);
    fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    fireEvent.changeText(screen.getByLabelText('Service'), 'Netflix');
    fireEvent.changeText(screen.getByLabelText('Amount'), '9.99');
    fireEvent.changeText(screen.getByLabelText('Day of month'), '3');
    fireEvent.press(screen.getByRole('button', { name: 'Add bill' }));
    const [sub] = useSubscriptionStore.getState().subscriptions;
    expect(sub.last_paid_month).toBe('2026-12');
    expect(screen.getByTestId(`sub-status-${sub.id}`)).toHaveTextContent(/^Paid ✓/);
  });

  it('adds a bill, schedules its reminder, marks it paid with undo, and removes it', async () => {
    renderWithProviders(<SubscriptionManager />);
    fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    fireEvent.press(screen.getByRole('button', { name: 'Add bill' }));
    expect(screen.getByText('Enter the service name')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Service'), 'DStv Compact');
    fireEvent.changeText(screen.getByLabelText('Amount'), '29');
    fireEvent.changeText(screen.getByLabelText('Day of month'), String(new Date().getDate()));
    fireEvent.press(screen.getByRole('button', { name: 'Add bill' }));

    const [sub] = useSubscriptionStore.getState().subscriptions;
    expect(sub).toMatchObject({ service_name: 'DStv Compact', amount: 2900, type: 'expense', category_id: cat('Subscriptions')!.id });
    expect(screen.getByTestId('subs-burn')).toHaveTextContent('$29.00');
    await act(async () => {});
    const Notifications = jest.requireMock('expo-notifications');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: `bill-${sub.id}`,
        content: expect.objectContaining({ title: 'Bill due today' }),
        trigger: expect.objectContaining({ type: 'monthly', hour: 9, minute: 0 }),
      }),
    );

    expect(screen.getByTestId(`sub-status-${sub.id}`)).toHaveTextContent(/^Due today/);
    fireEvent.press(screen.getByTestId(`pay-${sub.id}`));
    expect(useTransactionStore.getState().transactions[0]).toMatchObject({ amount: 2900, note: 'DStv Compact', type: 'expense' });
    expect(screen.getByTestId(`sub-status-${sub.id}`)).toHaveTextContent(/^Paid ✓/);
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(useTransactionStore.getState().transactions).toHaveLength(0);
    expect(screen.getByTestId(`sub-status-${sub.id}`)).toHaveTextContent(/^Due today/);

    fireEvent.press(screen.getByTestId(`sub-${sub.id}`));
    fireEvent.press(screen.getByRole('button', { name: 'Remove bill' }));
    expect(useSubscriptionStore.getState().subscriptions).toHaveLength(0);
  });

  it('adds salary into a wallet, totals income separately and can auto-log', () => {
    jest.setSystemTime(new Date(2026, 11, 25, 12));
    const { resolveWalletId } = jest.requireActual('@/api/wallets');
    const { useWalletStore } = jest.requireActual('@/store/useWalletStore');
    const bank = resolveWalletId('bank', 'USD');
    useWalletStore.getState().fetch();
    renderWithProviders(<SubscriptionManager />);
    fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    fireEvent.press(screen.getByRole('tab', { name: 'Income' }));
    fireEvent.changeText(screen.getByLabelText('Name'), 'Salary');
    fireEvent.changeText(screen.getByLabelText('Amount'), '850');
    fireEvent.changeText(screen.getByLabelText('Day of month'), '25');
    fireEvent.press(screen.getByTestId(`recurring-wallet-${bank}`));
    fireEvent(screen.getByTestId('new-auto-log'), 'valueChange', true);
    fireEvent.press(screen.getByRole('button', { name: 'Add income' }));

    const sub = useSubscriptionStore.getState().subscriptions[0];
    expect(sub).toMatchObject({ type: 'income', wallet_id: bank, auto_log: 1, category_id: cat('Income')!.id });
    expect(screen.getByTestId('subs-income')).toHaveTextContent('$850.00');
    expect(screen.getByTestId('subs-burn')).toHaveTextContent('$0.00');

    act(() => {
      useSubscriptionStore.getState().processAutoLog();
    });
    expect(useTransactionStore.getState().transactions[0]).toMatchObject({ type: 'income', amount: 85000, wallet_id: bank });
    expect(useSubscriptionStore.getState().processAutoLog()).toHaveLength(0);
  });
});

describe('GroceryList', () => {
  it('adds items, ticks them and logs the basket across currencies with Undo', () => {
    useGroceryStore.getState().addGroceryItem({ name: 'Bread', default_price: 100, currency: 'USD' });
    useGroceryStore.getState().addGroceryItem({ name: 'Mealie-meal', default_price: 25000, currency: 'ZiG' });
    renderWithProviders(<GroceryList />);

    const [bread, mealie] = useGroceryStore.getState().groceryItems;
    fireEvent.press(screen.getByTestId(`grocery-${bread.id}`));
    fireEvent.press(screen.getByTestId(`grocery-${mealie.id}`));
    expect(screen.getByRole('checkbox', { name: 'Bread' })).toBeChecked();

    let eco = 0;
    act(() => {
      eco = useWalletStore.getState().addWallet({ method: 'ecocash', currency: 'USD' });
    });
    fireEvent.press(screen.getByTestId(`basket-wallet-${eco}`));
    fireEvent.changeText(screen.getByLabelText('Shop (optional)'), 'OK Mart');
    fireEvent.press(screen.getByTestId('log-basket'));
    const [tx] = useTransactionStore.getState().transactions;
    expect(tx).toMatchObject({
      amount: 100 + 1000,
      currency: 'USD',
      payment_method: 'ecocash',
      wallet_id: eco,
      note: 'Groceries at OK Mart',
      category_id: cat('Groceries')!.id,
    });
    expect(all<{ store: string }>("SELECT store FROM grocery_prices WHERE store <> ''")).toEqual([
      { store: 'OK Mart' },
      { store: 'OK Mart' },
    ]);
    expect(useGroceryStore.getState().groceryItems.every(i => !i.is_checked)).toBe(true);

    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(useTransactionStore.getState().transactions).toHaveLength(0);
  });

  it('edits only the item you opened', () => {
    useGroceryStore.getState().addGroceryItem({ name: 'Bread', default_price: 100, currency: 'USD' });
    useGroceryStore.getState().addGroceryItem({ name: 'Milk', default_price: 120, currency: 'USD' });
    renderWithProviders(<GroceryList />);
    fireEvent.press(screen.getByRole('button', { name: 'Edit Bread' }));
    fireEvent.changeText(screen.getByLabelText('Item'), 'Brown bread');
    fireEvent.changeText(screen.getByLabelText('Usual price (USD)'), '1.20');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const names = useGroceryStore.getState().groceryItems.map(i => [i.name, i.default_price]);
    expect(names).toEqual([
      ['Brown bread', 120],
      ['Milk', 120],
    ]);
  });
});

describe('Grocery prices', () => {
  it('shows price changes, the basket trend, shop chips and the cheapest shop', () => {
    jest.setSystemTime(new Date(2026, 9, 1));
    const id = useGroceryStore.getState().addGroceryItem({ name: 'Cooking oil', default_price: 400, currency: 'USD' });
    useGroceryStore.getState().addGroceryItem({ name: 'Salt', default_price: 100, currency: 'USD' });
    const item = () => useGroceryStore.getState().groceryItems.find(i => i.id === id)!;

    jest.setSystemTime(new Date(2026, 10, 1));
    useGroceryStore.getState().updateGroceryItem({ ...item(), is_checked: true });
    useGroceryStore.getState().finalizeShopping({ store: 'TM' });
    jest.setSystemTime(new Date(2026, 11, 1));
    useGroceryStore.getState().updateGroceryItem({ ...item(), default_price: 450, is_checked: true });
    useGroceryStore.getState().finalizeShopping({ store: 'OK Mart' });

    renderWithProviders(<GroceryList />);
    expect(screen.getByTestId(`price-change-${id}`)).toHaveTextContent('▲ 13%');
    expect(screen.getByTestId('basket-trend')).toHaveTextContent('▲ Your list costs 10% more than on 1 Oct');

    fireEvent.press(screen.getByRole('button', { name: 'Edit Cooking oil' }));
    expect(screen.getByTestId('cheapest-shop')).toHaveTextContent('Cheapest at TM: $4.00 (vs $4.50 at OK Mart)');
    expect(screen.getByTestId('price-history')).toHaveTextContent(/1 Dec 2026 · OK Mart/);
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    fireEvent.press(screen.getByTestId(`grocery-${id}`));
    fireEvent.press(screen.getByTestId('shop-TM'));
    expect(screen.getByLabelText('Shop (optional)').props.value).toBe('TM');
  });

  it('drops an item’s prices when it is removed', () => {
    const id = useGroceryStore.getState().addGroceryItem({ name: 'Rice', default_price: 300, currency: 'USD' });
    useGroceryStore.getState().deleteGroceryItem(id);
    expect(all('SELECT * FROM grocery_prices')).toEqual([]);
  });
});

describe('AppearanceCard', () => {
  it('switches theme, currency and privacy, persisting each', () => {
    renderWithProviders(<AppearanceCard />);
    fireEvent.press(screen.getByRole('tab', { name: '☀️ Daylight' }));
    expect(useUserStore.getState().themeMode).toBe('light');
    expect(getPref('themeMode')).toBe('light');

    fireEvent.press(screen.getByRole('tab', { name: 'ZiG' }));
    expect(useUserStore.getState().primaryCurrency).toBe('ZiG');

    fireEvent(screen.getByTestId('hide-amounts'), 'valueChange', true);
    expect(getPref('privacy.hideAmounts')).toBe('1');
  });

  it('re-renders in light colours', () => {
    const { rerender } = renderWithProviders(<AppearanceCard />);
    act(() => useUserStore.setState({ themeMode: 'light' }));
    rerender(<AppearanceCard />);
    expect(within(screen.getByTestId('theme-picker')).getByRole('tab', { name: '☀️ Daylight' })).toBeSelected();
  });
});
