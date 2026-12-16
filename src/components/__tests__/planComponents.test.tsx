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
  it('adds, totals in the primary currency, schedules a reminder and removes', async () => {
    renderWithProviders(<SubscriptionManager />);
    fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    fireEvent.press(screen.getByRole('button', { name: 'Add subscription' }));
    expect(screen.getByText('Enter the service name')).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Service'), 'DStv Compact');
    fireEvent.changeText(screen.getByLabelText('Amount'), '29');
    fireEvent.changeText(screen.getByLabelText('Billing day'), '5');
    fireEvent.press(screen.getByRole('button', { name: 'Add subscription' }));

    const [sub] = useSubscriptionStore.getState().subscriptions;
    await act(async () => {});
    const Notifications = jest.requireMock('expo-notifications');
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: expect.objectContaining({ day: 5, hour: 9, repeats: true }) }),
    );
    expect(sub).toMatchObject({ service_name: 'DStv Compact', amount: 2900, billing_day: 5, category_id: cat('Subscriptions')!.id });
    expect(screen.getByTestId('subs-burn')).toHaveTextContent('$29.00');

    fireEvent.press(screen.getByTestId(`sub-${sub.id}`));
    fireEvent.press(screen.getByRole('button', { name: 'Remove subscription' }));
    expect(useSubscriptionStore.getState().subscriptions).toHaveLength(0);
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

    fireEvent.press(screen.getByRole('button', { name: 'EcoCash' }));
    fireEvent.press(screen.getByTestId('log-basket'));
    const [tx] = useTransactionStore.getState().transactions;
    expect(tx).toMatchObject({ amount: 100 + 1000, currency: 'USD', payment_method: 'ecocash', category_id: cat('Groceries')!.id });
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
