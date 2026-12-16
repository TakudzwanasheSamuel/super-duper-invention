import React from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { makeStyles } from '@/theme';
import { AppText, Card, ProgressRing, SectionHeader, useBudgetColor } from '@/components/ui';
import { useBudgetStore } from '@/store/useBudgetStore';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useRateStore } from '@/store/useRateStore';
import { useUserStore } from '@/store/useUserStore';
import { budgetStatus, toPrimaryCents } from '@/features/budget/compute';
import type { CategoryRow } from '@/api/db';

/** Mini rings for category budgets, most at risk first. Hidden when none are set. */
export function BudgetPeek() {
  const styles = useStyles();
  const router = useRouter();
  const budgets = useBudgetStore(s => s.categoryBudgets);
  const spentBy = useBudgetStore(s => s.spentByCategory);
  const categories = useCategoryStore(s => s.categories);
  const primary = useUserStore(s => s.primaryCurrency);
  const rate = useRateStore(s => s.lastRate) || 1;

  const items = categories
    .filter(c => budgets[c.id])
    .map(c => ({ c, ratio: budgetStatus(spentBy[String(c.id)] ?? 0, toPrimaryCents(budgets[c.id], primary, rate)).ratio }))
    .sort((a, b) => b.ratio - a.ratio);

  if (items.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <SectionHeader title="Budgets" action="Manage" onAction={() => router.push('/plan')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {items.map(({ c, ratio }) => (
          <Peek key={c.id} category={c} ratio={ratio} onPress={() => router.push('/plan')} />
        ))}
      </ScrollView>
    </View>
  );
}

function Peek({ category, ratio, onPress }: { category: CategoryRow; ratio: number; onPress: () => void }) {
  const styles = useStyles();
  const color = useBudgetColor(ratio);
  return (
    <Card
      onPress={onPress}
      padding={14}
      style={styles.card}
      accessibilityLabel={`${category.name} ${Math.round(ratio * 100)} percent of budget used`}
      testID={`peek-${category.id}`}
    >
      <View style={styles.body}>
        <ProgressRing progress={ratio} size={58} stroke={6} color={color}>
          <MaterialIcons name={(category.icon_name || 'category') as any} size={20} color={color} />
        </ProgressRing>
        <AppText variant="caption" numberOfLines={1}>
          {category.name}
        </AppText>
        <AppText variant="caption" style={{ color }}>
          {Math.round(ratio * 100)}%
        </AppText>
      </View>
    </Card>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.md },
  scroll: { gap: t.spacing.md, paddingRight: t.spacing.xl },
  card: { width: 104 },
  body: { alignItems: 'center', gap: 4 },
}));
