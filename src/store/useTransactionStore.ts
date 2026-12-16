import { create } from 'zustand';
import { openLegacyDatabase } from '@/api/sqliteCompat';
import { TransactionRow } from '@/api/db';
import { useUserStore } from './useUserStore';
import { PAYMENT_METHODS, PaymentMethod } from '@/constants/paymentMethods';
import { convertAmountCents } from '@/utils/finance';
import { resolveWalletId } from '@/api/wallets';

const db = openLegacyDatabase('dark-luxury.db');

export type PaymentMethodFilter = 'all' | PaymentMethod;

type State = {
  transactions: TransactionRow[];
  currentExchangeRate: number;
  paymentMethodFilter: PaymentMethodFilter;
};

type Actions = {
  /** Inserts and refreshes; returns the new row id (or null on failure). */
  addTransaction: (transaction: Omit<TransactionRow, 'id'>) => number | null;
  updateTransaction: (transaction: TransactionRow) => void;
  deleteTransaction: (id: number) => void;
  fetchTransactions: () => void;
  updateRate: (newRate: number) => void;
  getConvertedBalance: () => number;
  setPaymentMethodFilter: (filter: PaymentMethodFilter) => void;
  /** Expense totals (whole units, primary currency) per payment method. */
  getSpendByMethod: () => Record<PaymentMethod, number>;
  getCardSpend: () => number;
  getCashSpend: () => number;
};

export const useTransactionStore = create<State & Actions>((set, get) => ({
  transactions: [],
  currentExchangeRate: 1.0, // Default rate
  paymentMethodFilter: 'all',

  fetchTransactions: () => {
    const { paymentMethodFilter } = get();
    let query = 'SELECT * FROM transactions';
    const params: (string | number)[] = [];

    if (paymentMethodFilter !== 'all') {
      query += ' WHERE payment_method = ?';
      params.push(paymentMethodFilter);
    }

    query += ' ORDER BY timestamp DESC LIMIT 50';

    db.transaction(tx => {
      tx.executeSql(
        query,
        params,
        (_, { rows }) => {
          set({ transactions: rows._array });
        },
        (_, error) => {
          console.error('Error fetching transactions:', error);
          return true;
        }
      );
    });
  },

  addTransaction: (transaction) => {
    let insertedId: number | null = null;
    const walletId =
      transaction.wallet_id ?? resolveWalletId(transaction.payment_method ?? 'cash', transaction.currency);
    db.transaction(tx => {
      tx.executeSql(
        'INSERT INTO transactions (type, amount, currency, rate, category_id, note, payment_method, timestamp, wallet_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          transaction.type,
          transaction.amount,
          transaction.currency,
          transaction.rate,
          transaction.category_id,
          transaction.note,
          transaction.payment_method,
          transaction.timestamp,
          walletId,
        ],
        () => {
          tx.executeSql('SELECT last_insert_rowid() AS id', [], (_, { rows }) => {
            insertedId = rows._array[0]?.id ?? null;
          });
          get().fetchTransactions();
        },
        (_, error) => {
          console.error('Error adding transaction:', error);
          return true;
        }
      );
    });
    return insertedId;
  },

  updateTransaction: (transaction) => {
    const walletId =
      transaction.wallet_id ?? resolveWalletId(transaction.payment_method ?? 'cash', transaction.currency);
    db.transaction(tx => {
      tx.executeSql(
        'UPDATE transactions SET type=?, amount=?, currency=?, rate=?, category_id=?, note=?, payment_method=?, timestamp=?, wallet_id=? WHERE id=?',
        [
          transaction.type,
          transaction.amount,
          transaction.currency,
          transaction.rate,
          transaction.category_id,
          transaction.note,
          transaction.payment_method,
          transaction.timestamp,
          walletId,
          transaction.id,
        ],
        () => { get().fetchTransactions(); },
        (_, error) => { console.error('Error updating transaction:', error); return true; }
      );
    });
  },

  deleteTransaction: (id) => {
    db.transaction(tx => {
      tx.executeSql(
        'DELETE FROM transactions WHERE id = ?',
        [id],
        () => { get().fetchTransactions(); },
        (_, error) => { console.error('Error deleting transaction:', error); return true; }
      );
    });
  },

  updateRate: (newRate) => {
    const timestamp = Date.now();
    db.transaction(tx => {
      tx.executeSql(
        'INSERT INTO rates_history (rate, timestamp) VALUES (?, ?)',
        [newRate, timestamp],
        () => {
          set({ currentExchangeRate: newRate });
        },
        (_, error) => {
          console.error('Error updating rate:', error);
          return true;
        }
      );
    });
  },

  getConvertedBalance: () => {
    const { transactions, currentExchangeRate } = get();
    const { primaryCurrency } = useUserStore.getState();

    const totalInCents = transactions.reduce((total, trans) => {
      let amountInCents = trans.amount;

      if (trans.currency !== primaryCurrency) {
        if (primaryCurrency === 'USD') {
          amountInCents = Math.round(trans.amount / currentExchangeRate);
        } else {
          amountInCents = Math.round(trans.amount * currentExchangeRate);
        }
      }

      return total + (trans.type === 'income' ? amountInCents : -amountInCents);
    }, 0);

    return totalInCents / 100;
  },

  setPaymentMethodFilter: (filter: PaymentMethodFilter) => {
    set({ paymentMethodFilter: filter });
    get().fetchTransactions();
  },

  getCardSpend: () => {
    const { transactions, currentExchangeRate } = get();
    const { primaryCurrency } = useUserStore.getState();

    const cardSpend = transactions
      .filter(t => t.payment_method === 'card' && t.type === 'expense')
      .reduce((total, trans) => {
        let amountInCents = trans.amount;
        if (trans.currency !== primaryCurrency) {
          if (primaryCurrency === 'USD') {
            amountInCents = Math.round(trans.amount / currentExchangeRate);
          } else {
            amountInCents = Math.round(trans.amount * currentExchangeRate);
          }
        }
        return total + amountInCents;
      }, 0);

    return cardSpend / 100;
  },

  getCashSpend: () => {
    const { transactions, currentExchangeRate } = get();
    const { primaryCurrency } = useUserStore.getState();

    const cashSpend = transactions
      .filter(t => t.payment_method === 'cash' && t.type === 'expense')
      .reduce((total, trans) => {
        let amountInCents = trans.amount;
        if (trans.currency !== primaryCurrency) {
          if (primaryCurrency === 'USD') {
            amountInCents = Math.round(trans.amount / currentExchangeRate);
          } else {
            amountInCents = Math.round(trans.amount * currentExchangeRate);
          }
        }
        return total + amountInCents;
      }, 0);

    return cashSpend / 100;
  },

  getSpendByMethod: () => {
    const { transactions, currentExchangeRate } = get();
    const { primaryCurrency } = useUserStore.getState();
    const out = Object.fromEntries(PAYMENT_METHODS.map(m => [m, 0])) as Record<PaymentMethod, number>;
    for (const t of transactions) {
      if (t.type !== 'expense' || !(t.payment_method in out)) continue;
      out[t.payment_method] += convertAmountCents(t.amount, t.currency, primaryCurrency, currentExchangeRate);
    }
    for (const m of PAYMENT_METHODS) out[m] = out[m] / 100;
    return out;
  },
}));
