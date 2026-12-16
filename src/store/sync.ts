import { useBudgetStore } from './useBudgetStore';
import { useCategoryStore } from './useCategoryStore';
import { useRateStore } from './useRateStore';
import { useTransactionStore } from './useTransactionStore';
import { useUserStore } from './useUserStore';
import { useWalletStore } from './useWalletStore';
import { loggingStreak } from '@/features/home/activity';
import { syncDailyNudge } from '@/features/notifications/daily';
import { syncDigests } from '@/features/notifications/digest';
import { refreshWidgets } from '@/widgets/refresh';

let unsubscribers: (() => void)[] = [];
let lastNudgeKey = '';
let digestTimer: ReturnType<typeof setTimeout> | null = null;

/** Rebuild the weekly summary and budget check-in with the latest figures. */
export function scheduleDigests(delayMs = 1500) {
  if (digestTimer) clearTimeout(digestTimer);
  digestTimer = setTimeout(() => {
    digestTimer = null;
    const b = useBudgetStore.getState();
    void syncDigests({
      primary: useUserStore.getState().primaryCurrency,
      rate: useRateStore.getState().lastRate || 1,
      names: new Map(useCategoryStore.getState().categories.map(c => [c.id, c.name])),
      monthly: b.monthly,
      monthSpent: b.monthSpent,
    });
  }, delayMs);
}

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
  const refresh = () => {
    useBudgetStore.getState().refresh();
    refreshWidgets();
  };
  unsubscribers = [
    useTransactionStore.subscribe((s, p) => {
      if (s.transactions === p.transactions) return;
      useWalletStore.getState().fetch();
      refresh();
    }),
    useWalletStore.subscribe((s, p) => s.wallets !== p.wallets && refresh()),
    useBudgetStore.subscribe((s, p) => {
      if (s.activeDays !== p.activeDays) nudgeFromActivity(s.activeDays);
      if (s.monthSpent !== p.monthSpent || s.monthly !== p.monthly) scheduleDigests();
    }),
    useRateStore.subscribe((s, p) => s.lastRate !== p.lastRate && refresh()),
    useUserStore.subscribe((s, p) => {
      if (s.primaryCurrency !== p.primaryCurrency) refresh();
      else if (s.hideAmounts !== p.hideAmounts || s.themeMode !== p.themeMode) refreshWidgets();
    }),
    useCategoryStore.subscribe((s, p) => s.categories !== p.categories && refresh()),
  ];
}

export function stopDerivedSync() {
  unsubscribers.forEach(u => u());
  unsubscribers = [];
  lastNudgeKey = '';
  if (digestTimer) clearTimeout(digestTimer);
  digestTimer = null;
}
