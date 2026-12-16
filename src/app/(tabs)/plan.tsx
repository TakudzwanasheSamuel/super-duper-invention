import React from 'react';
import GroceryList from '@/components/GroceryList';
import SubscriptionManager from '@/components/SubscriptionManager';
import SpendSplitVisual from '@/components/SpendSplitVisual';
import SavingsStreak from '@/components/SavingsStreak';
import { Card, Screen, SectionHeader } from '@/components/ui';

export default function PlanScreen() {
  return (
    <Screen title="Plan" subtitle="Goals, bills and your shopping list">
      <SectionHeader title="Savings streak" />
      <Card>
        <SavingsStreak />
      </Card>

      <SectionHeader title="How you pay" />
      <Card>
        <SpendSplitVisual />
      </Card>

      <SectionHeader title="Subscriptions" />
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
