import React from 'react';
import { act, fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { initDB } from '@/api/db';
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
  // A fresh database already has a cash wallet in the main currency.
  useWalletStore.getState().fetch();
  cash = useWalletStore.getState().wallets.find(w => w.method === 'cash')!.id;
  useWalletStore.getState().reconcile(cash, 10000);
  useWalletStore.getState().addWallet({ method: 'ecocash', currency: 'USD', balanceCents: 0 });
  useIouStore.getState().fetch();
});
afterEach(() => jest.useRealTimers());

function newIou(name: string, amount: string) {
  fireEvent.press(screen.getByRole('button', { name: '+ New IOU' }));
  fireEvent.changeText(screen.getByPlaceholderText('Name'), name);
  fireEvent.changeText(screen.getByPlaceholderText('0.00'), amount);
}

describe('Lent & borrowed', () => {
  it('starts empty and validates', () => {
    renderWithProviders(<Ious />);
    expect(screen.getByText('Who owes who?')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Add an IOU' }));
    fireEvent.press(screen.getByRole('button', { name: 'Save IOU' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Who is it with?');
  });

  it('lends from the default wallet, then gets paid back', () => {
    renderWithProviders(<Ious />);
    newIou('Tendai', '20');
    fireEvent.press(screen.getByTestId('iou-due-week'));
    fireEvent.press(screen.getByRole('button', { name: 'Save IOU' }));

    const iou = useIouStore.getState().ious[0];
    expect(iou).toMatchObject({ person: 'Tendai', direction: 'lent', amount: 2000, remaining: 2000 });
    expect(iou.due_at).not.toBeNull();
    expect(walletBalance(cash)).toBe(8000);
    expect(screen.getByText('Tendai owes you $20.00')).toBeTruthy();
    expect(screen.getByTestId('iou-owed-to-you')).toHaveTextContent(/\$20\.00/);
    expect(screen.getByRole('button', { name: /Tendai\. Owes you \$20\.00\. Due in 7 days/ })).toBeTruthy();

    fireEvent.press(screen.getByTestId(`iou-${iou.id}`));
    fireEvent.press(screen.getByRole('button', { name: 'They paid me back' }));
    fireEvent.changeText(screen.getByTestId('amount-sheet-input'), '5');
    fireEvent.press(screen.getByRole('button', { name: 'Record payment' }));
    expect(screen.getByText('$5.00 recorded · $15.00 left')).toBeTruthy();
    expect(walletBalance(cash)).toBe(8500);

    fireEvent.press(screen.getByRole('button', { name: 'They paid me back' }));
    fireEvent.press(screen.getByRole('button', { name: 'Record payment' }));
    expect(screen.getByText('All square with Tendai 🤝')).toBeTruthy();
    expect(screen.getByText('All square. Nobody owes anybody. 🤝')).toBeTruthy();
    expect(walletBalance(cash)).toBe(10000);
  });

  it('borrows with no cash moving, picks a recent name, forgives and deletes', () => {
    renderWithProviders(<Ious />);
    newIou('Mai', '3');
    fireEvent.press(screen.getByText('I borrowed'));
    fireEvent.press(screen.getByTestId('iou-wallet-none'));
    fireEvent.press(screen.getByRole('button', { name: 'Save IOU' }));
    expect(walletBalance(cash)).toBe(10000);
    expect(screen.getByTestId('iou-you-owe')).toHaveTextContent(/\$3\.00/);

    fireEvent.press(screen.getByRole('button', { name: '+ New IOU' }));
    fireEvent.press(screen.getByTestId('iou-person-Mai'));
    expect(screen.getByPlaceholderText('Name').props.value).toBe('Mai');
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    const id = useIouStore.getState().ious[0].id;
    fireEvent.press(screen.getByTestId(`iou-${id}`));
    fireEvent.press(screen.getByRole('button', { name: 'Mark settled' }));
    expect(useIouStore.getState().ious[0].settled_at).not.toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Show settled (1)' }));

    fireEvent.press(screen.getByTestId(`iou-${id}`));
    expect(screen.getByRole('button', { name: 'Reopen' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Delete IOU' }));
    fireEvent.press(screen.getByRole('button', { name: 'Tap again to delete' }));
    expect(useIouStore.getState().ious).toEqual([]);
    act(() => jest.runOnlyPendingTimers());
  });

  it('pays back from a chosen wallet', () => {
    const ecocash = useWalletStore.getState().wallets.find(w => w.method === 'ecocash')!.id;
    renderWithProviders(<Ious />);
    newIou('Rudo', '10');
    fireEvent.press(screen.getByText('I borrowed'));
    fireEvent.press(screen.getByRole('button', { name: 'Save IOU' }));
    expect(walletBalance(cash)).toBe(11000);

    fireEvent.press(screen.getByTestId(`iou-${useIouStore.getState().ious[0].id}`));
    fireEvent.press(screen.getByRole('button', { name: 'I paid them back' }));
    fireEvent.press(screen.getByTestId(`iou-pay-wallet-${ecocash}`));
    fireEvent.press(screen.getByRole('button', { name: 'Record payment' }));
    expect(walletBalance(ecocash)).toBe(-1000);
    expect(walletBalance(cash)).toBe(11000);
  });
});
