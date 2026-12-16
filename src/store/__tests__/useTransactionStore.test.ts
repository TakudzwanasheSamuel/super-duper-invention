import { initDB } from '@/api/db';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';

const base = {
  type: 'expense' as const,
  currency: 'USD' as const,
  rate: 1,
  category_id: null,
  note: '',
  payment_method: 'cash' as const,
};

beforeEach(() => {
  initDB();
  useTransactionStore.setState({
    transactions: [],
    currentExchangeRate: 1,
    paymentMethodFilter: 'all',
  });
  useUserStore.setState({ primaryCurrency: 'USD' });
});

describe('useTransactionStore', () => {
  it('persists a transaction and reloads it newest-first', () => {
    const { addTransaction } = useTransactionStore.getState();
    addTransaction({ ...base, amount: 500, timestamp: 1 });
    addTransaction({ ...base, amount: 900, timestamp: 2 });

    const rows = useTransactionStore.getState().transactions;
    expect(rows.map(r => r.amount)).toEqual([900, 500]);
  });

  it('updates and deletes', () => {
    const s = useTransactionStore.getState();
    s.addTransaction({ ...base, amount: 500, timestamp: 1 });
    const row = useTransactionStore.getState().transactions[0];

    s.updateTransaction({ ...row, amount: 750, note: 'Lunch' });
    expect(useTransactionStore.getState().transactions[0]).toMatchObject({
      amount: 750,
      note: 'Lunch',
    });

    s.deleteTransaction(row.id);
    expect(useTransactionStore.getState().transactions).toHaveLength(0);
  });

  it('filters by payment method', () => {
    const s = useTransactionStore.getState();
    s.addTransaction({ ...base, amount: 100, payment_method: 'card', timestamp: 1 });
    s.addTransaction({ ...base, amount: 200, payment_method: 'cash', timestamp: 2 });

    s.setPaymentMethodFilter('card');
    expect(useTransactionStore.getState().transactions.map(r => r.amount)).toEqual([100]);
  });

  it('computes a converted balance in the primary currency', () => {
    const s = useTransactionStore.getState();
    useTransactionStore.setState({ currentExchangeRate: 25 });
    s.addTransaction({ ...base, type: 'income', amount: 10000, timestamp: 1 });
    s.addTransaction({ ...base, amount: 2500, currency: 'ZiG', timestamp: 2 });

    expect(useTransactionStore.getState().getConvertedBalance()).toBe(99);
  });

  it('splits card and cash spend', () => {
    const s = useTransactionStore.getState();
    s.addTransaction({ ...base, amount: 300, payment_method: 'card', timestamp: 1 });
    s.addTransaction({ ...base, amount: 700, payment_method: 'cash', timestamp: 2 });
    s.addTransaction({ ...base, type: 'income', amount: 5000, payment_method: 'cash', timestamp: 3 });

    expect(useTransactionStore.getState().getCardSpend()).toBe(3);
    expect(useTransactionStore.getState().getCashSpend()).toBe(7);
  });
});
