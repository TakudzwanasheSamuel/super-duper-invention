import React from 'react';
import { Tabs, useRouter } from 'expo-router';
import { TabBar } from '@/components/navigation/TabBar';
import { useTheme } from '@/theme';

export default function TabLayout() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Tabs
      tabBar={props => <TabBar {...props} onAdd={() => router.push('/add')} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        animation: 'shift',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
      <Tabs.Screen name="insights" options={{ title: 'Insights' }} />
      <Tabs.Screen name="me" options={{ title: 'Me' }} />
    </Tabs>
  );
}
