import React from 'react';
import RateHistoryChart from '@/components/charts/RateHistoryChart';
import CategoryManager from '@/components/CategoryManager';
import { Card, Screen, SectionHeader } from '@/components/ui';
import { ExchangeRateCard } from '@/components/me/ExchangeRateCard';
import { ProfileCard } from '@/components/me/ProfileCard';
import { SecurityCard } from '@/components/me/SecurityCard';
import { AppearanceCard } from '@/components/me/AppearanceCard';
import { DataCard } from '@/components/me/DataCard';
import { CloudBackupCard } from '@/components/me/CloudBackupCard';
import { RemindersCard } from '@/components/me/RemindersCard';
import { useUserStore } from '@/store/useUserStore';

export default function MeScreen() {
  const userName = useUserStore(s => s.userName);
  return (
    <Screen title="Me" subtitle={userName ? `Signed in as ${userName}` : undefined}>
      <ExchangeRateCard />
      <Card>
        <RateHistoryChart />
      </Card>

      <SectionHeader title="Categories" />
      <Card>
        <CategoryManager />
      </Card>

      <SectionHeader title="Preferences" />
      <AppearanceCard />
      <RemindersCard />

      <SectionHeader title="Backup & export" />
      <CloudBackupCard />
      <DataCard />

      <SectionHeader title="Account" />
      <ProfileCard />
      <SecurityCard />
    </Screen>
  );
}
