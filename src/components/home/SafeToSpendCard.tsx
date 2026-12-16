import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AmountText, AppText, Card, ProgressBar, useBudgetColor } from '@/components/ui';
import { useBudgetStore } from '@/store/useBudgetStore';
import { useRateStore } from '@/store/useRateStore';
import { useUserStore } from '@/store/useUserStore';
import { budgetStatus, monthInfo, safeToSpendToday, toPrimaryCents } from '@/features/budget/compute';

export function SafeToSpendCard() {
  const t = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const monthly = useBudgetStore(s => s.monthly);
  const spent = useBudgetStore(s => s.monthSpent);
  const primary = useUserStore(s => s.primaryCurrency);
  const hide = useUserStore(s => s.hideAmounts);
  const rate = useRateStore(s => s.lastRate) || 1;
  const m = monthInfo();

  const limit = monthly ? toPrimaryCents(monthly, primary, rate) : 0;
  const status = budgetStatus(spent, limit);
  const color = useBudgetColor(status.ratio);

  if (!monthly) {
    return (
      <Card onPress={() => router.push('/plan')} accessibilityLabel="Set a monthly budget" testID="safe-to-spend-cta">
        <View style={styles.row}>
          <View style={[styles.icon, { backgroundColor: t.colors.primarySoft }]}>
            <Ionicons name="sparkles" size={20} color={t.colors.primary} />
          </View>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Know what you can spend today</AppText>
            <AppText variant="caption" tone="muted">
              Set a monthly budget and we’ll do the maths.
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={20} color={t.colors.textFaint} />
        </View>
      </Card>
    );
  }

  const perDay = safeToSpendToday(limit, spent, m.daysLeft) / 100;
  const over = status.level === 'over';

  return (
    <Card onPress={() => router.push('/plan')} accessibilityLabel="Open plan" testID="safe-to-spend">
      <View style={styles.row}>
        <View style={styles.flex}>
          <AppText variant="overline" tone="muted">
            {over ? 'Over budget' : 'Safe to spend today'}
          </AppText>
          {over ? (
            <AppText variant="title" tone="danger">
              Pause the extras for a bit
            </AppText>
          ) : (
            <AmountText value={perDay} currency={primary} variant="display" masked={hide} testID="safe-amount" />
          )}
        </View>
        <View style={styles.right}>
          <AppText variant="caption" tone="muted">
            {Math.round(status.ratio * 100)}% of budget
          </AppText>
          <AppText variant="caption" tone="faint">
            {m.daysLeft} {m.daysLeft === 1 ? 'day' : 'days'} left
          </AppText>
        </View>
      </View>
      <ProgressBar progress={status.ratio} color={color} style={styles.bar} />
    </Card>
  );
}

const useStyles = makeStyles(t => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  flex: { flex: 1 },
  right: { alignItems: 'flex-end' },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bar: { marginTop: t.spacing.md },
}));
