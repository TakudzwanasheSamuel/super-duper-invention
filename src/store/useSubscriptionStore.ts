import { create } from 'zustand';
import { run } from '@/api/sql';
import { listWallets } from '@/api/wallets';
import { convertAmountCents } from '@/utils/finance';
import { autoLogDue, billingDateThisMonth, monthKeyOf } from '@/features/plan/subscriptions';
import { Platform } from 'react-native';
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
async function scheduleNotificationsSafely(subscriptions: SubscriptionRow[]) {
  let Constants: any;
  let Notifications: any;
  try {
    // Lazy so Expo Go / tests never load the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Constants = require('expo-constants').default;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require('expo-notifications');
  } catch {
    // Modules not available in this build — silently skip.
    return;
  }

  // Expo Go drops support for remote/local push notifications in SDK 53+.
  if (Constants?.appOwnership === 'expo') return;

  try {
    const settings = await Notifications.getPermissionsAsync();
    let granted = settings.granted || settings.status === 'granted';
    if (!granted) {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.granted || req.status === 'granted';
    }
    if (!granted) return;

    // Android 8+ requires a channel before notifications can be posted.
    // Must match the `defaultChannel` declared in app.json's expo-notifications plugin config.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Subscription reminders',
        importance: Notifications.AndroidImportance?.DEFAULT ?? 3,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF6B4A',
      });
    }

    // Clear previously scheduled myBudget reminders to avoid duplicates.
    await Notifications.cancelAllScheduledNotificationsAsync();

    for (const sub of subscriptions) {
      const day = Math.min(Math.max(sub.billing_day, 1), 28);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: sub.type === 'income' ? 'Payday' : 'Bill due today',
          body:
            sub.type === 'income'
              ? `Payday: ${sub.service_name} (${sub.currency} ${(sub.amount / 100).toFixed(2)}) is expected today.`
              : `${sub.service_name} renews today (${sub.currency} ${(sub.amount / 100).toFixed(2)}).`,
          color: '#FF6B4A',
        },
        trigger: {
          day,
          hour: 9,
          minute: 0,
          repeats: true,
          channelId: 'default',
        },
      });
    }
  } catch (error) {
    // Swallow scheduling failures — UI shouldn't crash because reminders failed.
    if (__DEV__) console.warn('Subscription notification scheduling skipped:', error);
  }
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
