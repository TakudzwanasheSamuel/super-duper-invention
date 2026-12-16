import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import {
  AmountSheet,
  AppText,
  Card,
  Chip,
  EmptyState,
  ProgressBar,
  SectionHeader,
  useBudgetColor,
} from '@/components/ui';
import { useBudgetStore } from '@/store/useBudgetStore';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useRateStore } from '@/store/useRateStore';
import { useUserStore } from '@/store/useUserStore';
import { budgetStatus, toPrimaryCents } from '@/features/budget/compute';
import { formatCurrency, isNonSpendCategoryName } from '@/utils/finance';
import type { CategoryRow } from '@/api/db';

type Editing = { categoryId: number | null } | null;

export function CategoryBudgets() {
  const styles = useStyles();
  const [editing, setEditing] = useState<Editing>(null);
  const [pick, setPick] = useState<number | null>(null);

  const categories = useCategoryStore(s => s.categories);
  const budgets = useBudgetStore(s => s.categoryBudgets);
  const spentBy = useBudgetStore(s => s.spentByCategory);
  const setBudget = useBudgetStore(s => s.setCategoryBudget);
  const removeBudget = useBudgetStore(s => s.removeCategoryBudget);
  const primary = useUserStore(s => s.primaryCurrency);
  const rate = useRateStore(s => s.lastRate) || 1;

  const expenseCats = useMemo(
    () => categories.filter(c => c.type === 'expense' && !isNonSpendCategoryName(c.name)),
    [categories],
  );
  const withBudget = expenseCats
    .filter(c => budgets[c.id])
    .map(c => {
      const limit = toPrimaryCents(budgets[c.id], primary, rate);
      const spent = spentBy[String(c.id)] ?? 0;
      return { c, limit, spent, status: budgetStatus(spent, limit) };
    })
    .sort((a, b) => b.status.ratio - a.status.ratio);
  const available = expenseCats.filter(c => !budgets[c.id]);

  const open = (categoryId: number | null) => {
    setPick(categoryId);
    setEditing({ categoryId });
  };
  const targetId = editing?.categoryId ?? pick;
  const target = categories.find(c => c.id === targetId);

  return (
    <View style={styles.wrap}>
      <SectionHeader
        title="Category budgets"
        action={available.length ? '+ Add' : undefined}
        onAction={() => open(null)}
      />
      <Card padding={0}>
        {withBudget.length === 0 ? (
          <EmptyState
            icon="pricetags-outline"
            title="No category limits yet"
            message="Cap the categories that get away from you, like takeaways or airtime."
            actionLabel={available.length ? 'Add a limit' : undefined}
            onAction={() => open(null)}
          />
        ) : (
          withBudget.map(({ c, limit, spent, status }, i) => (
            <BudgetRow
              key={c.id}
              category={c}
              limit={limit}
              spent={spent}
              ratio={status.ratio}
              primary={primary}
              divider={i > 0}
              onPress={() => open(c.id)}
            />
          ))
        )}
      </Card>

      <AmountSheet
        visible={editing != null}
        title={target ? `${target.name} budget` : 'New category budget'}
        subtitle="Monthly limit for this category"
        initial={targetId != null ? budgets[targetId] ?? null : null}
        defaultCurrency={primary}
        confirmLabel="Save limit"
        confirmDisabled={targetId == null}
        removeLabel={editing?.categoryId != null ? 'Remove limit' : undefined}
        onRemove={() => {
          if (editing?.categoryId != null) removeBudget(editing.categoryId);
          setEditing(null);
        }}
        onSubmit={v => {
          if (targetId != null) setBudget(targetId, v);
          setEditing(null);
        }}
        onClose={() => setEditing(null)}
        header={
          editing?.categoryId == null ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {available.map(c => (
                <Chip
                  key={c.id}
                  testID={`budget-pick-${c.id}`}
                  label={c.name}
                  icon={c.icon_name}
                  selected={pick === c.id}
                  onPress={() => setPick(c.id)}
                />
              ))}
            </ScrollView>
          ) : null
        }
      />
    </View>
  );
}

function BudgetRow({
  category,
  limit,
  spent,
  ratio,
  primary,
  divider,
  onPress,
}: {
  category: CategoryRow;
  limit: number;
  spent: number;
  ratio: number;
  primary: 'USD' | 'ZiG';
  divider: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const color = useBudgetColor(ratio);
  const over = spent > limit;
  return (
    <Pressable
      testID={`budget-row-${category.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${category.name}: ${formatCurrency(spent / 100, primary)} of ${formatCurrency(limit / 100, primary)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, divider && styles.divider, pressed && { backgroundColor: t.colors.surfaceRaised }]}
    >
      <View style={[styles.icon, { backgroundColor: color + '22' }]}>
        <MaterialIcons name={(category.icon_name || 'category') as any} size={18} color={color} />
      </View>
      <View style={styles.flex}>
        <View style={styles.rowTop}>
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.flex}>
            {category.name}
          </AppText>
          <AppText variant="caption" style={{ color: over ? t.colors.danger : t.colors.textMuted }}>
            {formatCurrency(spent / 100, primary)} / {formatCurrency(limit / 100, primary)}
          </AppText>
        </View>
        <ProgressBar progress={ratio} color={color} />
        {over ? (
          <AppText variant="caption" tone="danger">
            Over by {formatCurrency((spent - limit) / 100, primary)}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.lg },
  row: { flexDirection: 'row', gap: t.spacing.md, padding: t.spacing.lg, alignItems: 'center' },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.border },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 6 },
  chips: { gap: 8 },
}));
