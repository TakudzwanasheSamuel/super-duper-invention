import React, { useMemo } from 'react';
import { View } from 'react-native';
import { makeStyles, useTheme } from '@/theme';
import { AppText, IconButton } from '@/components/ui';
import { greeting } from '@/features/home/greeting';
import { loggingStreak } from '@/features/home/activity';
import { useUserStore } from '@/store/useUserStore';
import { useBudgetStore } from '@/store/useBudgetStore';

export function HomeHeader({ now = new Date() }: { now?: Date }) {
  const t = useTheme();
  const styles = useStyles();
  const userName = useUserStore(s => s.userName);
  const hide = useUserStore(s => s.hideAmounts);
  const setHide = useUserStore(s => s.setHideAmounts);
  const days = useBudgetStore(s => s.activeDays);
  const hour = now.getHours();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const g = useMemo(() => greeting(now, userName), [userName, hour, now.toDateString()]);
  const streak = loggingStreak(days, now);

  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <AppText variant="title" accessibilityRole="header" testID="greeting">
          {g.title}
        </AppText>
        <AppText variant="body" tone="muted">
          {g.subtitle}
        </AppText>
      </View>
      {streak.count > 0 ? (
        <View
          testID="streak"
          accessibilityLabel={`${streak.count} day logging streak${streak.atRisk ? '. Log something today to keep it' : ''}`}
          style={[styles.streak, { backgroundColor: streak.atRisk ? t.colors.dangerSoft : t.colors.primarySoft }]}
        >
          <AppText variant="bodyStrong">🔥</AppText>
          <AppText variant="bodyStrong" style={{ color: streak.atRisk ? t.colors.danger : t.colors.primary }}>
            {streak.count}
          </AppText>
        </View>
      ) : null}
      <IconButton
        icon={hide ? 'eye-off-outline' : 'eye-outline'}
        label={hide ? 'Show amounts' : 'Hide amounts'}
        size={40}
        onPress={() => setHide(!hide)}
        testID="privacy-toggle"
      />
    </View>
  );
}

const useStyles = makeStyles(t => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, paddingTop: t.spacing.lg },
  text: { flex: 1, gap: 2 },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: t.radius.pill,
  },
}));
