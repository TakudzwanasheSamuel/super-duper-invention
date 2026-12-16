import { getPref } from '@/api/prefs';
import { first } from '@/api/sql';
import { HIDE_AMOUNTS_PREF_KEY, parseThemeMode, THEME_PREF_KEY, useUserStore } from './useUserStore';
import { useCategoryStore } from './useCategoryStore';
import { useTransactionStore } from './useTransactionStore';
import { useRateStore } from './useRateStore';
import { useSubscriptionStore } from './useSubscriptionStore';
import { useGroceryStore } from './useGroceryStore';
import { useBudgetStore } from './useBudgetStore';
import { useGoalStore } from './useGoalStore';
import { useWalletStore } from './useWalletStore';
import { useIouStore } from './useIouStore';
import { useMukandoStore } from './useMukandoStore';

/**
 * Load every store from the database. Used at startup and after restoring a
 * backup, so the two can never drift apart.
 */
export function hydrateAllStores() {
  const user = useUserStore.getState();
  user.hydrateThemeMode(parseThemeMode(getPref(THEME_PREF_KEY)));
  user.hydrateHideAmounts(getPref(HIDE_AMOUNTS_PREF_KEY) === '1');

  const settings = first<{ isFirstLaunch: number }>('SELECT isFirstLaunch FROM settings ORDER BY id DESC LIMIT 1');
  if (settings && settings.isFirstLaunch === 0) user.setIsFirstLaunch(false);

  const row = first<{ userName: string; primaryCurrency: 'USD' | 'ZiG' }>(
    'SELECT userName, primaryCurrency FROM users ORDER BY id DESC LIMIT 1',
  );
  if (row?.userName) user.setUserName(row.userName);
  if (row?.primaryCurrency) user.setPrimaryCurrency(row.primaryCurrency);

  useCategoryStore.getState().fetchCategories();
  useTransactionStore.getState().fetchTransactions();
  useRateStore.getState().fetchLastRate();
  useRateStore.getState().fetchRateHistory();
  useSubscriptionStore.getState().fetchSubscriptions();
  useGroceryStore.getState().fetchGroceryItems();

  // Keep the transaction store's working rate in step with the stored rate.
  const lastRate = useRateStore.getState().lastRate;
  if (lastRate && lastRate > 0) useTransactionStore.setState({ currentExchangeRate: lastRate });

  useWalletStore.getState().fetch();
  useBudgetStore.getState().load();
  useGoalStore.getState().fetchGoals();
  useIouStore.getState().fetch();
  useMukandoStore.getState().fetch();
}
