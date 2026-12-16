import React from 'react';
import GroceryList from '@/components/GroceryList';
import SubscriptionManager from '@/components/SubscriptionManager';
import SpendSplitVisual from '@/components/SpendSplitVisual';
import { Card, Screen, SectionHeader } from '@/components/ui';
import { MonthlyBudgetCard } from '@/components/plan/MonthlyBudgetCard';
import { CategoryBudgets } from '@/components/plan/CategoryBudgets';
import { Goals } from '@/components/plan/Goals';
import { Ious } from '@/components/plan/Ious';
import { Mukando } from '@/components/plan/Mukando';
import { monthInfo } from '@/features/budget/compute';

export default function PlanScreen() {
  const m = monthInfo();
  return (
    <Screen title="Plan" subtitle={`${m.label} · ${m.daysLeft} ${m.daysLeft === 1 ? 'day' : 'days'} to go`}>
      <MonthlyBudgetCard />
      <CategoryBudgets />
      <Goals />
      <Ious />
      <Mukando />

      <SectionHeader title="How you pay" />
      <Card>
        <SpendSplitVisual />
      </Card>

      <SectionHeader title="Bills & income" />
      <Card>
        <SubscriptionManager />
      </Card>

      <SectionHeader title="Grocery list" />
      <Card>
        <GroceryList />
      </Card>
    </Screen>
  );
}
