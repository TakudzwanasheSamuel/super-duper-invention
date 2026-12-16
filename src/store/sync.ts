import { useBudgetStore } from './useBudgetStore';
import { useCategoryStore } from './useCategoryStore';
import { useRateStore } from './useRateStore';
import { useTransactionStore } from './useTransactionStore';
import { useUserStore } from './useUserStore';
import { useWalletStore } from './useWalletStore';

let unsubscribers: (() => void)[] = [];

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
    useRateStore.subscribe((s, p) => s.lastRate !== p.lastRate && refresh()),
    useUserStore.subscribe((s, p) => s.primaryCurrency !== p.primaryCurrency && refresh()),
    useCategoryStore.subscribe((s, p) => s.categories !== p.categories && refresh()),
  ];
}

export function stopDerivedSync() {
  unsubscribers.forEach(u => u());
  unsubscribers = [];
}
