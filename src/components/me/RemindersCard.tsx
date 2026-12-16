import React, { useState } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { makeStyles, useTheme } from '@/theme';
import { AppText, Card, Chip, useToast } from '@/components/ui';
import { DailySetting, readDaily, syncDailyNudge, writeDaily } from '@/features/notifications/daily';
import { loggingStreak } from '@/features/home/activity';
import { useBudgetStore } from '@/store/useBudgetStore';

const TIMES = [
  { hour: 18, minute: 0 },
  { hour: 19, minute: 30 },
  { hour: 21, minute: 0 },
] as const;

const label = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

export function RemindersCard() {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const days = useBudgetStore(s => s.activeDays);
  const [setting, setSetting] = useState<DailySetting>(readDaily());

  const apply = async (next: DailySetting, ask: boolean) => {
    writeDaily(next);
    setSetting(next);
    const s = loggingStreak(days);
    const ok = await syncDailyNudge({ loggedToday: s.loggedToday, streak: s.count, askPermission: ask });
    if (next.enabled && !ok) {
      const off = { ...next, enabled: false };
      writeDaily(off);
      setSetting(off);
      toast.show({ message: 'Allow notifications for myBudget in your phone settings', tone: 'danger' });
    } else if (next.enabled && ask) {
      toast.show({ message: `Daily check-in set for ${label(next.hour, next.minute)}` });
    }
  };

  return (
    <Card>
      <View style={styles.body}>
        <AppText variant="heading">Reminders</AppText>
        <View style={styles.row}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Daily check-in</AppText>
            <AppText variant="caption" tone="muted">
              One nudge on days you haven&apos;t logged anything yet. Keeps your streak alive.
            </AppText>
          </View>
          <Switch
            testID="daily-toggle"
            accessibilityLabel="Daily check-in"
            value={setting.enabled}
            onValueChange={v => apply({ ...setting, enabled: v }, v)}
            trackColor={{ false: t.colors.borderStrong, true: t.colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
        {setting.enabled ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {TIMES.map(tm => (
              <Chip
                key={label(tm.hour, tm.minute)}
                label={label(tm.hour, tm.minute)}
                selected={setting.hour === tm.hour && setting.minute === tm.minute}
                onPress={() => apply({ enabled: true, ...tm }, false)}
              />
            ))}
          </ScrollView>
        ) : null}
        <AppText variant="caption" tone="faint">
          Bills and payday remind you at 09:00 on their day. Reminders need the installed app (not Expo Go).
        </AppText>
      </View>
    </Card>
  );
}

const useStyles = makeStyles(t => ({
  body: { gap: t.spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  flex: { flex: 1 },
  chips: { gap: 8 },
}));
