import { useBudgetStore } from './useBudgetStore';
import { useCategoryStore } from './useCategoryStore';
import { useRateStore } from './useRateStore';
import { useTransactionStore } from './useTransactionStore';
import { useUserStore } from './useUserStore';
import { useWalletStore } from './useWalletStore';
import { loggingStreak } from '@/features/home/activity';
import { syncDailyNudge } from '@/features/notifications/daily';

let unsubscribers: (() => void)[] = [];
let lastNudgeKey = '';

/** Reschedule the daily "log today" nudge when today's logging status changes. */
function nudgeFromActivity(days: string[]) {
  const s = loggingStreak(days);
  const key = `${new Date().toDateString()}|${s.loggedToday}|${s.count}`;
  if (key === lastNudgeKey) return;
  lastNudgeKey = key;
  void syncDailyNudge({ loggedToday: s.loggedToday, streak: s.count });
}

/**
 * Keep derived figures (balance, month totals, budgets, streaks) in step with
 * the data they are computed from. Safe to call more than once.
 */
export function startDerivedSync() {
  stopDerivedSync();
  const refresh = () => useBudgetStore.getState().refresh();
  unsubscribers = [
    useTransactionStore.subscribe((s, p) => {
      if (s.transactions === p.transactions) return;
      useWalletStore.getState().fetch();
      refresh();
    }),
    useWalletStore.subscribe((s, p) => s.wallets !== p.wallets && refresh()),
    useBudgetStore.subscribe((s, p) => s.activeDays !== p.activeDays && nudgeFromActivity(s.activeDays)),
    useRateStore.subscribe((s, p) => s.lastRate !== p.lastRate && refresh()),
    useUserStore.subscribe((s, p) => s.primaryCurrency !== p.primaryCurrency && refresh()),
    useCategoryStore.subscribe((s, p) => s.categories !== p.categories && refresh()),
  ];
}

export function stopDerivedSync() {
  unsubscribers.forEach(u => u());
  unsubscribers = [];
  lastNudgeKey = '';
}
