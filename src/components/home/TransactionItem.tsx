import React from 'react';
import { Pressable, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AmountText, AppText } from '@/components/ui';
import type { CategoryRow, TransactionRow } from '@/api/db';
import { paymentMethodLabel } from '@/constants/paymentMethods';
import { timeOfDay } from '@/utils/dates';

export function categoryColor(categoryId: number | null, chart: readonly string[]) {
  if (categoryId == null) return chart[2];
  return chart[Math.abs(categoryId) % chart.length];
}

export function TransactionItem({
  tx,
  category,
  masked,
  onPress,
}: {
  tx: TransactionRow;
  category?: CategoryRow;
  masked?: boolean;
  onPress?: () => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const name = category?.name ?? 'Uncategorized';
  const color = tx.type === 'income' ? t.colors.success : categoryColor(tx.category_id, t.colors.chart);
  const title = tx.note?.trim() || name;
  const sign = tx.type === 'income' ? 1 : -1;

  return (
    <Pressable
      testID={`tx-${tx.id}`}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={styles.row}
    >
      <View style={[styles.icon, { backgroundColor: color + '24' }]}>
        <MaterialIcons name={(category?.icon_name || 'category') as any} size={20} color={color} />
      </View>
      <View style={styles.text}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" tone="faint" numberOfLines={1}>
          {title !== name ? `${name} · ` : ''}
          {paymentMethodLabel(tx.payment_method)} · {timeOfDay(tx.timestamp)}
        </AppText>
      </View>
      <AmountText
        value={(tx.amount / 100) * sign}
        currency={tx.currency}
        variant="number"
        showSign={tx.type === 'income'}
        tone="auto"
        masked={masked}
        testID={`tx-amount-${tx.id}`}
      />
    </Pressable>
  );
}

const useStyles = makeStyles(t => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    paddingVertical: t.spacing.md,
    paddingHorizontal: t.spacing.lg,
    backgroundColor: t.colors.surface,
  },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
}));
