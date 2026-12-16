import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Screen, useToast } from '@/components/ui';
import { useSubscriptionStore } from '@/store/useSubscriptionStore';
import { HomeHeader } from '@/components/home/HomeHeader';
import { BalanceCard } from '@/components/home/BalanceCard';
import { SafeToSpendCard } from '@/components/home/SafeToSpendCard';
import { WalletsStrip } from '@/components/wallets/Wallets';
import { BudgetPeek } from '@/components/home/BudgetPeek';
import { ActivityFeed } from '@/components/home/ActivityFeed';
import { WrappedBanner } from '@/components/home/WrappedBanner';
import { PortalNotices } from '@/components/portal/PortalNotices';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useBudgetStore } from '@/store/useBudgetStore';
import { useWalletStore } from '@/store/useWalletStore';
import { useTheme } from '@/theme';

const enter = (i: number) => FadeInDown.delay(60 * i).springify().damping(18);

export default function HomeScreen() {
  const { colors } = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const toast = useToast();

  // Bills / salary set to log themselves get logged once their day comes.
  useEffect(() => {
    const logged = useSubscriptionStore.getState().processAutoLog();
    if (logged.length) {
      toast.show({ message: `Logged automatically: ${logged.map(s => s.service_name).join(', ')}`, tone: 'info' });
    }
  }, [toast]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    useTransactionStore.getState().fetchTransactions();
    useBudgetStore.getState().refresh();
    useWalletStore.getState().fetch();
    setRefreshing(false);
  }, []);

  return (
    <Screen
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
      }
    >
      <Animated.View entering={enter(0)}>
        <HomeHeader />
      </Animated.View>
      <Animated.View entering={enter(1)}>
        <PortalNotices />
      </Animated.View>
      <Animated.View entering={enter(1)}>
        <WrappedBanner />
      </Animated.View>
      <Animated.View entering={enter(1)}>
        <BalanceCard />
      </Animated.View>
      <Animated.View entering={enter(2)}>
        <WalletsStrip />
      </Animated.View>
      <Animated.View entering={enter(2)}>
        <SafeToSpendCard />
      </Animated.View>
      <Animated.View entering={enter(3)}>
        <BudgetPeek />
      </Animated.View>
      <Animated.View entering={enter(4)}>
        <ActivityFeed />
      </Animated.View>
    </Screen>
  );
}
