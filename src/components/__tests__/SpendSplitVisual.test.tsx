import React from 'react';
import { renderWithProviders, screen } from '../../../test/render';
import SpendSplitVisual, { toShares } from '@/components/SpendSplitVisual';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { TransactionRow } from '@/api/db';

const zero = { cash: 0, card: 0, ecocash: 0, innbucks: 0, omari: 0, bank: 0 };

describe('toShares', () => {
  it('drops zero methods and sorts by amount', () => {
    expect(toShares({ ...zero, cash: 25, ecocash: 75 })).toEqual([
      { method: 'ecocash', amount: 75, share: 0.75 },
      { method: 'cash', amount: 25, share: 0.25 },
    ]);
    expect(toShares(zero)).toEqual([]);
  });
});

describe('SpendSplitVisual', () => {
  const row = (over: Partial<TransactionRow>): TransactionRow => ({
    id: 1, type: 'expense', amount: 0, currency: 'ZiG', rate: 1, category_id: null,
    note: '', payment_method: 'cash', timestamp: 1, ...over,
  });

  it('shows an empty state with no spending', () => {
    useTransactionStore.setState({ transactions: [] });
    renderWithProviders(<SpendSplitVisual />);
    expect(screen.getByText('No spending yet')).toBeTruthy();
  });

  it('labels amounts in the primary currency, not a hardcoded $', () => {
    useUserStore.setState({ primaryCurrency: 'ZiG' });
    useTransactionStore.setState({
      currentExchangeRate: 1,
      transactions: [
        row({ id: 1, amount: 3000, payment_method: 'omari' }),
        row({ id: 2, amount: 1000, payment_method: 'cash' }),
      ],
    });
    renderWithProviders(<SpendSplitVisual />);
    expect(screen.getByText("O'mari")).toBeTruthy();
    expect(screen.getByText('ZiG 30.00')).toBeTruthy();
    expect(screen.getByText('75%')).toBeTruthy();
    expect(screen.queryByText(/\$/)).toBeNull();
  });
});
