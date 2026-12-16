import React from 'react';
import { fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { initDB } from '@/api/db';
import { walletBalance } from '@/api/wallets';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useMukandoStore } from '@/store/useMukandoStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { useWalletStore } from '@/store/useWalletStore';
import { Mukando } from '../Mukando';

let cash: number;
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 16, 15) });
  initDB();
  useUserStore.setState({ primaryCurrency: 'USD', hideAmounts: false });
  useCategoryStore.getState().fetchCategories();
  useTransactionStore.setState({ transactions: [] });
  useWalletStore.getState().fetch();
  cash = useWalletStore.getState().wallets.find(w => w.method === 'cash')!.id;
  useWalletStore.getState().reconcile(cash, 10000);
  useMukandoStore.getState().fetch();
});
afterEach(() => jest.useRealTimers());

describe('Mukando', () => {
  it('creates a group with a pot preview and validation', () => {
    renderWithProviders(<Mukando />);
    expect(screen.getByText('In a mukando?')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Add your group' }));
    fireEvent.changeText(screen.getByPlaceholderText('e.g. Family mukando'), 'Family');
    fireEvent.changeText(screen.getByPlaceholderText('0.00'), '20');
    fireEvent.changeText(screen.getByPlaceholderText('e.g. 6'), '5');
    expect(screen.getByTestId('mukando-pot-preview')).toHaveTextContent('Pot each round: $100.00');
    fireEvent.changeText(screen.getByPlaceholderText('e.g. 3'), '9');
    fireEvent.press(screen.getByRole('button', { name: 'Save group' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Your turn must be between 1 and 5');

    fireEvent.changeText(screen.getByPlaceholderText('e.g. 3'), '2');
    fireEvent.press(screen.getByText('Every week'));
    fireEvent.press(screen.getByRole('button', { name: 'Save group' }));
    const g = useMukandoStore.getState().groups[0];
    expect(g).toMatchObject({ name: 'Family', contribution: 2000, members: 5, my_turn: 2, frequency: 'weekly' });
    expect(screen.getByText('Family added · pot $100.00')).toBeTruthy();
    expect(screen.getByTestId(`mukando-${g.id}-status`)).toHaveTextContent('Round 1 is unpaid');
  });

  it('pays rounds, collects the payout and undoes from the schedule', () => {
    const id = useMukandoStore.getState().add({
      name: 'Workmates', contribution: 2000, currency: 'USD', frequency: 'weekly', members: 4, myTurn: 2,
      startAt: new Date(2026, 11, 9, 12).getTime(),
    });
    renderWithProviders(<Mukando />);
    expect(screen.getByTestId(`mukando-${id}-status`)).toHaveTextContent('2 rounds unpaid');

    fireEvent.press(screen.getByRole('button', { name: 'Pay round 1' }));
    fireEvent.press(screen.getByRole('button', { name: 'Pay $20.00' }));
    expect(walletBalance(cash)).toBe(8000);
    expect(screen.getByTestId(`mukando-${id}-round-1-paid`, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId(`mukando-${id}-status`)).toHaveTextContent('Round 2 is unpaid');

    fireEvent.press(screen.getByRole('button', { name: 'Pay round 2' }));
    fireEvent.press(screen.getByTestId('mukando-wallet-none'));
    fireEvent.press(screen.getByRole('button', { name: 'Pay $20.00' }));
    expect(walletBalance(cash)).toBe(8000);
    expect(screen.getByTestId(`mukando-${id}-status`)).toHaveTextContent('Your turn! $80.00 pot');

    fireEvent.press(screen.getByRole('button', { name: 'Got my payout' }));
    fireEvent.press(screen.getByRole('button', { name: 'Record payout' }));
    expect(walletBalance(cash)).toBe(16000);
    expect(screen.getByText('$80.00 payout from Workmates 🎉')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Got my payout' })).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: /Workmates\. 2 of 4 rounds paid/ }));
    expect(screen.getByTestId('mukando-schedule-3')).toHaveTextContent(/Upcoming/);
    fireEvent.press(screen.getAllByRole('button', { name: 'Undo' })[0]);
    expect(walletBalance(cash)).toBe(18000);
    fireEvent.press(screen.getByRole('button', { name: 'Undo payout' }));
    expect(walletBalance(cash)).toBe(10000);
  });

  it('hides finished groups and deletes them', () => {
    const id = useMukandoStore.getState().add({
      name: 'Old', contribution: 100, currency: 'USD', frequency: 'monthly', members: 2, myTurn: 1, startAt: Date.now(),
    });
    renderWithProviders(<Mukando />);
    fireEvent.press(screen.getByRole('button', { name: /Old\. 0 of 2 rounds paid/ }));
    fireEvent.press(screen.getByRole('button', { name: 'Finish & hide' }));
    expect(screen.queryByTestId(`mukando-${id}`)).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Finished groups (1)' }));
    fireEvent.press(screen.getByRole('button', { name: /Old\./ }));
    fireEvent.press(screen.getByRole('button', { name: 'Delete group' }));
    fireEvent.press(screen.getByRole('button', { name: 'Tap again to delete' }));
    expect(useMukandoStore.getState().groups).toEqual([]);
  });
});
