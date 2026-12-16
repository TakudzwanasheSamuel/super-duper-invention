import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { PAYMENT_METHOD_INFO, PAYMENT_METHODS, PaymentMethod } from '@/constants/paymentMethods';
import { formatCurrency, formatShare } from '@/utils/finance';
import { makeStyles, useTheme } from '@/theme';
import { AppText, EmptyState } from '@/components/ui';

export type MethodShare = { method: PaymentMethod; amount: number; share: number };

/** Non-zero methods, largest first, with their share of the total. */
export function toShares(byMethod: Record<PaymentMethod, number>): MethodShare[] {
  const total = PAYMENT_METHODS.reduce((sum, m) => sum + byMethod[m], 0);
  if (total <= 0) return [];
  return PAYMENT_METHODS.filter(m => byMethod[m] > 0)
    .map(m => ({ method: m, amount: byMethod[m], share: byMethod[m] / total }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * How you pay: a stacked bar plus a ranked list across cash, card, mobile
 * money and bank. Read-only — it no longer filters the app-wide transaction
 * list (which used to change the Home balance as a side-effect).
 */
export default function SpendSplitVisual() {
  const t = useTheme();
  const styles = useStyles();
  const transactions = useTransactionStore(s => s.transactions);
  const getSpendByMethod = useTransactionStore(s => s.getSpendByMethod);
  const primary = useUserStore(s => s.primaryCurrency);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shares = useMemo(() => toShares(getSpendByMethod()), [transactions, primary, getSpendByMethod]);
  const colorFor = (m: PaymentMethod) => t.colors.chart[PAYMENT_METHODS.indexOf(m) % t.colors.chart.length];

  if (shares.length === 0) {
    return <EmptyState icon="card-outline" title="No spending yet" message="Your payment mix shows up here." />;
  }

  return (
    <View style={styles.body} testID="spend-split">
      <View style={styles.bar} accessibilityLabel="Spending by payment method">
        {shares.map(s => (
          <View key={s.method} style={{ flex: s.share, backgroundColor: colorFor(s.method) }} />
        ))}
      </View>
      {shares.map(s => (
        <View key={s.method} style={styles.row}>
          <View style={[styles.icon, { backgroundColor: colorFor(s.method) + '26' }]}>
            <Ionicons name={PAYMENT_METHOD_INFO[s.method].icon} size={16} color={colorFor(s.method)} />
          </View>
          <AppText variant="bodyStrong" style={styles.flex}>
            {PAYMENT_METHOD_INFO[s.method].label}
          </AppText>
          <AppText variant="caption" tone="muted">
            {formatShare(s.share)}
          </AppText>
          <AppText variant="number" style={styles.amount}>
            {formatCurrency(s.amount, primary)}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(t => ({
  body: { gap: t.spacing.md },
  bar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  amount: { minWidth: 84, textAlign: 'right' },
}));
