import React from 'react';
import { act, fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { initDB } from '@/api/db';
import { createWallet, listTransfers, resolveWalletId, walletBalance } from '@/api/wallets';
import { useBudgetStore } from '@/store/useBudgetStore';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useRateStore } from '@/store/useRateStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { useWalletStore } from '@/store/useWalletStore';
import { startDerivedSync, stopDerivedSync } from '@/store/sync';
import { WalletsStrip } from '../Wallets';
import { parseBalance } from '../WalletSheets';
import { TransferSheet } from '../TransferSheet';
import { ActivityFeed } from '@/components/home/ActivityFeed';
import { BalanceCard } from '@/components/home/BalanceCard';

let cash: number;
let eco: number;

beforeEach(() => {
  jest.useFakeTimers();
  initDB();
  useUserStore.setState({ primaryCurrency: 'USD', hideAmounts: false });
  useRateStore.setState({ lastRate: 25 });
  useTransactionStore.setState({ transactions: [], currentExchangeRate: 25, paymentMethodFilter: 'all' });
  useCategoryStore.getState().fetchCategories();
  cash = resolveWalletId('cash', 'USD');
  eco = createWallet({ name: 'EcoCash', method: 'ecocash', currency: 'USD', opening_cents: 10000 });
  useWalletStore.getState().fetch();
  useBudgetStore.getState().load();
  startDerivedSync();
});
afterEach(() => {
  stopDerivedSync();
  jest.useRealTimers();
});

describe('parseBalance', () => {
  it.each([
    ['12.50', 1250],
    ['-3', -300],
    ['1,000', 100000],
    ['', null],
    ['-', null],
    ['abc', null],
  ])('%p -> %p', (v, out) => expect(parseBalance(v)).toBe(out));
});

describe('WalletsStrip', () => {
  it('asks for starting balances and makes the total real', () => {
    renderWithProviders(<WalletsStrip />);
    expect(screen.getByTestId('starting-balances')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId(`start-${cash}`), '40');
    fireEvent.changeText(screen.getByTestId(`start-${eco}`), '12.35');
    fireEvent.press(screen.getByRole('button', { name: 'Save balances' }));

    expect(walletBalance(cash)).toBe(4000);
    expect(walletBalance(eco)).toBe(1235);
    expect(useBudgetStore.getState().balance).toBe(5235);
    expect(screen.queryByTestId('starting-balances')).toBeNull();
  });

  it('can be skipped for later', () => {
    renderWithProviders(<WalletsStrip />);
    fireEvent.press(screen.getByRole('button', { name: 'Later' }));
    expect(useWalletStore.getState().setupDone).toBe(true);
  });

  it('fixes a wallet balance from its sheet', () => {
    useWalletStore.getState().markSetupDone();
    renderWithProviders(<WalletsStrip />);
    fireEvent.press(screen.getByTestId(`wallet-card-${eco}`));
    expect(screen.getByTestId('wallet-balance')).toHaveTextContent('$100.00');
    fireEvent.changeText(screen.getByTestId('wallet-actual'), '87.40');
    fireEvent.press(screen.getByRole('button', { name: 'Fix' }));
    expect(walletBalance(eco)).toBe(8740);
  });

  it('adds a ZiG wallet with a balance', () => {
    useWalletStore.getState().markSetupDone();
    renderWithProviders(<WalletsStrip />);
    fireEvent.press(screen.getByTestId('add-wallet'));
    fireEvent.press(screen.getByTestId('new-wallet-bank'));
    fireEvent.press(screen.getByRole('tab', { name: 'ZiG' }));
    fireEvent.changeText(screen.getByTestId('new-wallet-balance'), '1340');
    fireEvent.press(screen.getByRole('button', { name: 'Save wallet' }));
    const w = useWalletStore.getState().wallets.find(x => x.name === 'Bank ZiG')!;
    expect(w.balance).toBe(134000);
    expect(useBudgetStore.getState().holdings.ZiG).toBe(134000);
  });

  it('hides a wallet after a second tap, keeping its money in the total', () => {
    useWalletStore.getState().markSetupDone();
    renderWithProviders(<WalletsStrip />);
    fireEvent.press(screen.getByTestId(`wallet-card-${eco}`));
    fireEvent.press(screen.getByRole('button', { name: 'Hide wallet' }));
    fireEvent.press(screen.getByRole('button', { name: 'Tap again to hide wallet' }));
    expect(useWalletStore.getState().wallets.some(w => w.id === eco)).toBe(false);
    expect(useBudgetStore.getState().holdings.USD).toBe(10000);
  });
});

describe('TransferSheet', () => {
  it('cashes out with IMTT, logging only the fee as spending', () => {
    renderWithProviders(<TransferSheet visible fromId={eco} onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId(`to-${cash}`));
    fireEvent.changeText(screen.getByTestId('transfer-amount'), '50');
    fireEvent.press(screen.getByTestId('imtt'));
    fireEvent.press(screen.getByTestId('save-transfer'));

    expect(walletBalance(eco)).toBe(10000 - 5000 - 100);
    expect(walletBalance(cash)).toBe(5000);
    expect(useBudgetStore.getState().monthSpent).toBe(100);
    expect(useCategoryStore.getState().categories.some(c => c.name === 'Fees & charges')).toBe(true);
    expect(screen.getByText('Moved $50.00 to Cash USD')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(walletBalance(eco)).toBe(10000);
    expect(listTransfers()).toHaveLength(0);
  });

  it('buys ZiG with USD at the rate, allowing the received amount to be edited', () => {
    const zig = createWallet({ method: 'cash', currency: 'ZiG' });
    useWalletStore.getState().fetch();
    renderWithProviders(<TransferSheet visible fromId={eco} onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId(`to-${zig}`));
    fireEvent.changeText(screen.getByTestId('transfer-amount'), '20');
    expect(screen.getByTestId('transfer-received').props.value).toBe('500.00');
    fireEvent.changeText(screen.getByTestId('transfer-received'), '520');
    fireEvent.press(screen.getByTestId('save-transfer'));
    expect(walletBalance(zig)).toBe(52000);
    expect(walletBalance(eco)).toBe(8000);
  });

  it('validates destination and amount', () => {
    renderWithProviders(<TransferSheet visible fromId={eco} onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId('save-transfer'));
    expect(screen.getByText('Choose where the money goes')).toBeTruthy();
    fireEvent.press(screen.getByTestId(`to-${cash}`));
    fireEvent.press(screen.getByTestId('save-transfer'));
    expect(screen.getByText('Enter an amount above 0')).toBeTruthy();
  });

  it('warns what the source will be left with', () => {
    renderWithProviders(<TransferSheet visible fromId={eco} onClose={jest.fn()} />);
    fireEvent.changeText(screen.getByTestId('transfer-amount'), '30');
    expect(screen.getByText('EcoCash will have $70.00')).toBeTruthy();
  });
});

describe('Home integration', () => {
  it('shows transfers on the timeline and per-currency holdings', () => {
    act(() => {
      useWalletStore.getState().transfer({ from: eco, to: cash, amountFrom: 2000, amountTo: 2000, note: 'Spar' });
    });
    renderWithProviders(
      <>
        <BalanceCard />
        <ActivityFeed />
      </>,
    );
    expect(screen.getByText('EcoCash → Cash USD')).toBeTruthy();
    expect(screen.getByText(/^Spar · /)).toBeTruthy();
    expect(screen.getByTestId('holdings')).toHaveTextContent('$100.00 + ZiG 0.00 · 1 USD = 25.00 ZiG');

    const id = listTransfers()[0].id;
    fireEvent.press(screen.getByTestId(`delete-transfer-${id}`));
    expect(listTransfers()).toHaveLength(0);
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(listTransfers()[0]).toMatchObject({ amount_from: 2000, note: 'Spar' });
  });
});
