import React from 'react';
import { fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { initDB } from '@/api/db';
import { createIou } from '@/api/ious';
import { all } from '@/api/sql';
import { walletBalance } from '@/api/wallets';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useIouStore } from '@/store/useIouStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { useWalletStore } from '@/store/useWalletStore';
import { Ious } from '../Ious';

let cash: number;
beforeEach(() => {
  jest.useFakeTimers();
  initDB();
  useUserStore.setState({ primaryCurrency: 'USD', hideAmounts: false });
  useCategoryStore.getState().fetchCategories();
  useTransactionStore.setState({ transactions: [] });
  useWalletStore.getState().fetch();
  cash = useWalletStore.getState().wallets.find(w => w.method === 'cash')!.id;
  useWalletStore.getState().reconcile(cash, 10000);
  useIouStore.getState().fetch();
});
afterEach(() => jest.useRealTimers());

const open = () => {
  renderWithProviders(<Ious />);
  fireEvent.press(screen.getByRole('button', { name: 'Split a bill' }));
};

describe('Split a bill', () => {
  it('splits evenly, showing each share and your share', () => {
    createIou({ person: 'Mai', direction: 'lent', amount: 1, currency: 'USD' });
    useIouStore.getState().fetch();
    open();
    fireEvent.changeText(screen.getByPlaceholderText('e.g. Dinner at Chicken Inn'), 'Dinner');
    fireEvent.changeText(screen.getByLabelText('Total paid'), '30');
    const food = useCategoryStore.getState().categories.find(c => c.type === 'expense' && c.name === 'Food') ??
      useCategoryStore.getState().categories.find(c => c.type === 'expense')!;
    fireEvent.press(screen.getByTestId(`split-cat-${food.id}`));
    fireEvent.changeText(screen.getByPlaceholderText('Add a person'), 'Tendai');
    fireEvent.press(screen.getByRole('button', { name: 'Add person' }));
    fireEvent.press(screen.getByTestId('split-recent-Mai'));
    expect(screen.getByTestId('split-person-Tendai')).toHaveTextContent(/\$10\.00/);
    expect(screen.getByTestId('split-summary')).toHaveTextContent('Your share $10.00 · owed to you $20.00');

    fireEvent.press(screen.getByRole('button', { name: 'Split $30.00' }));
    expect(screen.getByText('2 people owe you $20.00')).toBeTruthy();
    expect(walletBalance(cash)).toBe(7000);
    expect(all<{ category_id: number }>("SELECT category_id FROM transactions WHERE note = 'Dinner (my share)'")).toEqual([
      { category_id: food.id },
    ]);
    expect(screen.getByTestId('iou-owed-to-you')).toHaveTextContent(/\$20\.01/);
  });

  it('takes custom amounts, can remove people, and explains problems', () => {
    open();
    fireEvent.press(screen.getByRole('button', { name: 'Split bill' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the total');

    fireEvent.changeText(screen.getByLabelText('Total paid'), '15');
    fireEvent.changeText(screen.getByPlaceholderText('Add a person'), 'Rudo');
    fireEvent.press(screen.getByRole('button', { name: 'Add person' }));
    fireEvent.changeText(screen.getByPlaceholderText('Add a person'), 'Farai');
    fireEvent.press(screen.getByRole('button', { name: 'Add person' }));
    fireEvent.press(screen.getByRole('button', { name: 'Remove Farai' }));
    fireEvent.press(screen.getByText('Custom amounts'));
    expect(screen.getByTestId('split-summary')).toHaveTextContent('Give everyone an amount');
    fireEvent.changeText(screen.getByLabelText("Rudo's share"), '20');
    expect(screen.getByTestId('split-summary')).toHaveTextContent('Shares add up to more than the total');
    fireEvent.changeText(screen.getByLabelText("Rudo's share"), '9');
    fireEvent.press(screen.getByRole('button', { name: 'Split $15.00' }));
    expect(screen.getByText('Rudo owes you $9.00')).toBeTruthy();
    expect(useIouStore.getState().ious.map(i => [i.person, i.amount])).toEqual([['Rudo', 900]]);
    expect(walletBalance(cash)).toBe(8500);
  });
});
