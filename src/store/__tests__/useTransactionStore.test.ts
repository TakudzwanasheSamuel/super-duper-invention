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

describe('mobile money and undo support', () => {
  it('returns the inserted id so callers can undo', () => {
    const s = useTransactionStore.getState();
    const id = s.addTransaction({ ...base, amount: 100, timestamp: 1 });
    expect(typeof id).toBe('number');
    s.deleteTransaction(id!);
    expect(useTransactionStore.getState().transactions).toHaveLength(0);
  });

  it('totals spend per payment method in the primary currency', () => {
    const s = useTransactionStore.getState();
    useTransactionStore.setState({ currentExchangeRate: 20 });
    s.addTransaction({ ...base, amount: 500, payment_method: 'ecocash', timestamp: 1 });
    s.addTransaction({ ...base, amount: 2000, currency: 'ZiG', payment_method: 'innbucks', timestamp: 2 });
    s.addTransaction({ ...base, type: 'income', amount: 9999, payment_method: 'bank', timestamp: 3 });

    expect(useTransactionStore.getState().getSpendByMethod()).toEqual({
      cash: 0,
      card: 0,
      ecocash: 5,
      innbucks: 1,
      omari: 0,
      bank: 0,
    });
  });
});
