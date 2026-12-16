import { create } from 'zustand';
import { ReminderRequest, replaceReminders } from '@/features/notifications/notify';
import { run } from '@/api/sql';
import { listWallets } from '@/api/wallets';
import { convertAmountCents } from '@/utils/finance';
import { autoLogDue, billingDateThisMonth, monthKeyOf } from '@/features/plan/subscriptions';
import { openLegacyDatabase } from '@/api/sqliteCompat';
import { SubscriptionRow } from '@/api/db';
import { useUserStore } from './useUserStore';
import { useTransactionStore } from './useTransactionStore';

const db = openLegacyDatabase('dark-luxury.db');

type State = {
  subscriptions: SubscriptionRow[];
};

type Actions = {
  fetchSubscriptions: () => void;
  addSubscription: (subscription: Omit<SubscriptionRow, 'id'>) => void;
  updateSubscription: (id: number, patch: Partial<Omit<SubscriptionRow, 'id'>>) => void;
  /** Log this month's payment (or salary). Returns the transaction id. */
  markPaid: (id: number, opts?: { timestamp?: number }) => number | null;
  /** Undo a markPaid: removes the transaction and clears the paid marker. */
  unmarkPaid: (id: number, transactionId: number | null, previousMonth: string | null) => void;
  /** Log every auto-log item whose day has come. Returns what was logged. */
  processAutoLog: (now?: Date) => SubscriptionRow[];
  getMonthlyIncome: () => number;
  deleteSubscription: (id: number) => void;
  getMonthlyDigitalBurn: () => number;
  scheduleSubscriptionNotifications: () => Promise<void>;
};

/**
 * Best-effort local notifications for upcoming subscription billing days.
 * - In Expo Go (`appOwnership === 'expo'`), notifications are not supported and
 *   we no-op silently to avoid crashes.
 * - In a dev build / EAS build, we lazily import `expo-notifications` and
 *   `expo-constants`, request permissions, then schedule a monthly reminder
 *   per subscription on its billing day.
 */
/** Monthly "Bill due today" / "Payday" reminders at 09:00 on each billing day. */
export function billReminders(subscriptions: SubscriptionRow[]): ReminderRequest[] {
  return subscriptions.map(sub => {
    const amount = `${sub.currency} ${(sub.amount / 100).toFixed(2)}`;
    const income = sub.type === 'income';
    return {
      identifier: `bill-${sub.id}`,
      title: income ? 'Payday' : 'Bill due today',
      body: income ? `${sub.service_name} (${amount}) is expected today.` : `${sub.service_name} renews today (${amount}).`,
      // Android monthly triggers need a day that exists in every month.
      trigger: { type: 'monthly', day: Math.min(Math.max(sub.billing_day, 1), 28), hour: 9, minute: 0 },
    };
  });
}

async function scheduleNotificationsSafely(subscriptions: SubscriptionRow[]) {
  await replaceReminders('bill-', billReminders(subscriptions));
}

export const useSubscriptionStore = create<State & Actions>((set, get) => ({
  subscriptions: [],

  fetchSubscriptions: () => {
    db.transaction(tx => {
      tx.executeSql(
        'SELECT * FROM subscriptions',
        [],
        (_, { rows }) => {
          set({ subscriptions: rows._array });
        },
        (_, error) => {
          console.error('Error fetching subscriptions:', error);
          return true;
        }
      );
    });
  },

  addSubscription: (subscription) => {
    db.transaction(tx => {
      tx.executeSql(
        'INSERT INTO subscriptions (service_name, amount, currency, billing_day, category_id, type, wallet_id, auto_log, last_paid_month) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          subscription.service_name,
          subscription.amount,
          subscription.currency,
          subscription.billing_day,
          subscription.category_id,
          subscription.type ?? 'expense',
          subscription.wallet_id ?? null,
          subscription.auto_log ?? 0,
          subscription.last_paid_month ?? null,
        ],
        () => {
          get().fetchSubscriptions();
          // Re-schedule reminders whenever subscriptions change.
          get().scheduleSubscriptionNotifications();
        },
        (_, error) => {
          console.error('Error adding subscription:', error);
          return true;
        }
      );
    });
  },

  deleteSubscription: (id) => {
    db.transaction(tx => {
      tx.executeSql('DELETE FROM subscriptions WHERE id = ?', [id], () => {
        get().fetchSubscriptions();
        get().scheduleSubscriptionNotifications();
      }, () => true);
    });
  },

  getMonthlyDigitalBurn: () => {
    const { subscriptions } = get();
    const { primaryCurrency } = useUserStore.getState();
    const { currentExchangeRate } = useTransactionStore.getState();

    const totalInCents = subscriptions.filter(sub => (sub.type ?? 'expense') === 'expense').reduce((total, sub) => {
      let amountInCents = sub.amount;
      if (sub.currency !== primaryCurrency) {
        if (primaryCurrency === 'USD') {
          amountInCents = Math.round(sub.amount / currentExchangeRate);
        } else {
          amountInCents = Math.round(sub.amount * currentExchangeRate);
        }
      }
      return total + amountInCents;
    }, 0);

    return totalInCents / 100;
  },

  getMonthlyIncome: () => {
    const { primaryCurrency } = useUserStore.getState();
    const rate = useTransactionStore.getState().currentExchangeRate || 1;
    return (
      get()
        .subscriptions.filter(s => s.type === 'income')
        .reduce((t, s) => t + convertAmountCents(s.amount, s.currency, primaryCurrency, rate), 0) / 100
    );
  },

  updateSubscription: (id, patch) => {
    const cur = get().subscriptions.find(s => s.id === id);
    if (!cur) return;
    const n = { ...cur, ...patch };
    run(
      'UPDATE subscriptions SET service_name = ?, amount = ?, currency = ?, billing_day = ?, category_id = ?, type = ?, wallet_id = ?, auto_log = ?, last_paid_month = ? WHERE id = ?',
      [n.service_name, n.amount, n.currency, n.billing_day, n.category_id, n.type ?? 'expense', n.wallet_id ?? null, n.auto_log ?? 0, n.last_paid_month ?? null, id],
    );
    get().fetchSubscriptions();
    get().scheduleSubscriptionNotifications();
  },

  markPaid: (id, opts) => {
    const sub = get().subscriptions.find(s => s.id === id);
    if (!sub) return null;
    const wallet = sub.wallet_id != null ? listWallets(true).find(w => w.id === sub.wallet_id) : undefined;
    const txId = useTransactionStore.getState().addTransaction({
      type: sub.type ?? 'expense',
      amount: sub.amount,
      currency: wallet?.currency ?? sub.currency,
      rate: useTransactionStore.getState().currentExchangeRate || 1,
      category_id: sub.category_id,
      note: sub.service_name,
      payment_method: wallet?.method ?? (sub.type === 'income' ? 'bank' : 'cash'),
      wallet_id: wallet?.id,
      timestamp: opts?.timestamp ?? Date.now(),
    });
    run('UPDATE subscriptions SET last_paid_month = ? WHERE id = ?', [monthKeyOf(new Date(opts?.timestamp ?? Date.now())), id]);
    get().fetchSubscriptions();
    return txId;
  },

  unmarkPaid: (id, transactionId, previousMonth) => {
    if (transactionId != null) useTransactionStore.getState().deleteTransaction(transactionId);
    run('UPDATE subscriptions SET last_paid_month = ? WHERE id = ?', [previousMonth, id]);
    get().fetchSubscriptions();
  },

  processAutoLog: (now = new Date()) => {
    const due = autoLogDue(get().subscriptions, now);
    for (const s of due) {
      get().markPaid(s.id, { timestamp: Math.min(billingDateThisMonth(s.billing_day, now).getTime(), now.getTime()) });
    }
    return due;
  },

  scheduleSubscriptionNotifications: async () => {
    const { subscriptions } = get();
    await scheduleNotificationsSafely(subscriptions);
  },
}));
