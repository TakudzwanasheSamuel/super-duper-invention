import React, { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import {
  AmountSheet,
  AmountText,
  AppText,
  Button,
  Card,
  ProgressRing,
  useBudgetColor,
  useToast,
} from '@/components/ui';
import { useBudgetStore } from '@/store/useBudgetStore';
import { useRateStore } from '@/store/useRateStore';
import { useUserStore } from '@/store/useUserStore';
import { budgetStatus, monthInfo, paceDelta, safeToSpendToday, toPrimaryCents } from '@/features/budget/compute';

export function MonthlyBudgetCard() {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const monthly = useBudgetStore(s => s.monthly);
  const spent = useBudgetStore(s => s.monthSpent);
  const setMonthly = useBudgetStore(s => s.setMonthly);
  const primary = useUserStore(s => s.primaryCurrency);
  const rate = useRateStore(s => s.lastRate) || 1;
  const m = monthInfo();

  const limit = monthly ? toPrimaryCents(monthly, primary, rate) : 0;
  const status = budgetStatus(spent, limit);
  const color = useBudgetColor(status.ratio);
  const perDay = safeToSpendToday(limit, spent, m.daysLeft);
  const pace = paceDelta(limit, spent, m);

  const sheet = (
    <AmountSheet
      visible={editing}
      title="Monthly budget"
      subtitle={`How much do you want to spend in ${m.label}? Savings don't count.`}
      initial={monthly}
      defaultCurrency={primary}
      confirmLabel="Save budget"
      removeLabel={monthly ? 'Remove budget' : undefined}
      onRemove={() => {
        setMonthly(null);
        setEditing(false);
        toast.show({ message: 'Monthly budget removed', tone: 'info' });
      }}
      onSubmit={v => {
        setMonthly(v);
        setEditing(false);
        toast.show({ message: 'Budget set. You got this 💪' });
      }}
      onClose={() => setEditing(false)}
    />
  );

  if (!monthly) {
    return (
      <Card variant="hero" testID="monthly-budget-empty">
        <View style={styles.emptyRow}>
          <View style={styles.emptyIcon}>
            <Ionicons name="flag" size={22} color={t.colors.primary} />
          </View>
          <View style={styles.flex}>
            <AppText variant="heading">Set a monthly budget</AppText>
            <AppText variant="caption" tone="muted">
              Get a daily “safe to spend” number and a heads-up before you overshoot.
            </AppText>
          </View>
        </View>
        <Button label="Set budget" icon="add" size="sm" onPress={() => setEditing(true)} style={styles.emptyBtn} />
        {sheet}
      </Card>
    );
  }

  return (
    <Card variant="hero" onPress={() => setEditing(true)} accessibilityLabel={`Monthly budget: ${Math.round(status.ratio * 100)} percent used. ${status.remaining >= 0 ? `${formatShort(status.remaining, primary)} left` : `Over by ${formatShort(-status.remaining, primary)}`}. Tap to edit`}
      testID="monthly-budget">
      <View style={styles.row}>
        <ProgressRing
          progress={status.ratio}
          color={color}
          size={128}
          stroke={13}
          accessibilityLabel={`${Math.round(status.ratio * 100)} percent of monthly budget used`}
        >
          <AppText variant="title" style={{ color }}>
            {Math.round(status.ratio * 100)}%
          </AppText>
          <AppText variant="caption" tone="muted">
            used
          </AppText>
        </ProgressRing>

        <View style={styles.flex}>
          <AppText variant="overline" tone="muted">
            {m.label} · {m.daysLeft} {m.daysLeft === 1 ? 'day' : 'days'} left
          </AppText>
          <AmountText value={spent / 100} currency={primary} variant="display" testID="month-spent" />
          <AppText variant="caption" tone="muted">
            of {formatShort(limit, primary)} budget
          </AppText>
          <View style={[styles.pill, { backgroundColor: status.level === 'over' ? t.colors.dangerSoft : t.colors.successSoft }]}>
            <AppText variant="caption" style={{ color: status.level === 'over' ? t.colors.danger : t.colors.success }} testID="budget-left">
              {status.remaining >= 0
                ? `${formatShort(perDay, primary)}/day for ${m.daysLeft} days`
                : `Over by ${formatShort(-status.remaining, primary)}`}
            </AppText>
          </View>
        </View>
      </View>
      {status.level !== 'over' ? (
        <AppText variant="caption" tone="faint" style={styles.pace}>
          {pace >= 0
            ? `${formatShort(pace, primary)} under pace. Nice.`
            : `${formatShort(-pace, primary)} ahead of pace. Ease up a little.`}
        </AppText>
      ) : null}
      {sheet}
    </Card>
  );
}

function formatShort(cents: number, currency: 'USD' | 'ZiG') {
  const v = cents / 100;
  const s = v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : v.toFixed(2);
  return currency === 'USD' ? `$${s}` : `ZiG ${s}`;
}

const useStyles = makeStyles(t => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xl },
  flex: { flex: 1, gap: 2 },
  pill: { alignSelf: 'flex-start', borderRadius: t.radius.pill, paddingHorizontal: 10, paddingVertical: 4, marginTop: 6 },
  pace: { marginTop: t.spacing.md },
  emptyRow: { flexDirection: 'row', gap: t.spacing.md, alignItems: 'center' },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.primarySoft,
  },
  emptyBtn: { alignSelf: 'flex-start', marginTop: t.spacing.md },
}));
