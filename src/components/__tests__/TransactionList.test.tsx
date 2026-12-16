import React from 'react';
import { render, screen } from '@testing-library/react-native';
import TransactionList from '@/components/TransactionList';
import { useCategoryStore } from '@/store/useCategoryStore';
import { TransactionRow } from '@/api/db';

const row = (over: Partial<TransactionRow>): TransactionRow => ({
  id: 1,
  type: 'expense',
  amount: 1250,
  currency: 'USD',
  rate: 1,
  category_id: 1,
  note: '',
  payment_method: 'cash',
  timestamp: Date.now(),
  ...over,
});

beforeEach(() => {
  useCategoryStore.setState({
    categories: [{ id: 1, name: 'Groceries', icon_name: 'shopping-cart', type: 'expense' }],
  });
});

describe('TransactionList', () => {
  it('shows an empty state', () => {
    render(<TransactionList transactions={[]} />);
    expect(screen.getByText(/No recent transactions yet/)).toBeTruthy();
  });

  it('renders signed amounts with the category name', () => {
    render(
      <TransactionList
        transactions={[
          row({ id: 1 }),
          row({ id: 2, type: 'income', amount: 500, currency: 'ZiG', category_id: null, note: 'Gig' }),
        ]}
      />,
    );
    expect(screen.getAllByText('Groceries').length).toBeGreaterThan(0);
    expect(screen.getByText('-$12.50')).toBeTruthy();
    expect(screen.getByText('+Z5.00')).toBeTruthy();
    expect(screen.getByText('Gig')).toBeTruthy();
    expect(screen.getByText('Uncategorized')).toBeTruthy();
  });
});
