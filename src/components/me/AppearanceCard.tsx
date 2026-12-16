import React from 'react';
import { Switch, View } from 'react-native';
import { makeStyles, useTheme } from '@/theme';
import { AppText, Card, SegmentedControl } from '@/components/ui';
import { ThemeMode, useUserStore } from '@/store/useUserStore';
import { upsertUser } from '@/features/onboarding';

export function AppearanceCard() {
  const t = useTheme();
  const styles = useStyles();
  const { themeMode, setThemeMode, hideAmounts, setHideAmounts, primaryCurrency, setPrimaryCurrency } = useUserStore();

  return (
    <Card>
      <View style={styles.body}>
        <AppText variant="heading">Appearance</AppText>
        <View style={styles.block}>
          <AppText variant="caption" tone="muted">
            Theme
          </AppText>
          <SegmentedControl<ThemeMode>
            testID="theme-picker"
            segments={[
              { value: 'dark', label: '🌙 Dusk' },
              { value: 'light', label: '☀️ Daylight' },
              { value: 'system', label: 'Auto' },
            ]}
            value={themeMode}
            onChange={setThemeMode}
          />
        </View>
        <View style={styles.block}>
          <AppText variant="caption" tone="muted">
            Main currency
          </AppText>
          <SegmentedControl
            testID="primary-currency"
            segments={[
              { value: 'USD', label: 'USD', accent: t.colors.usd },
              { value: 'ZiG', label: 'ZiG', accent: t.colors.zig },
            ]}
            value={primaryCurrency}
            onChange={c => {
              setPrimaryCurrency(c);
              upsertUser({ primaryCurrency: c });
            }}
          />
        </View>
        <View style={styles.row}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Hide amounts</AppText>
            <AppText variant="caption" tone="muted">
              Mask figures when someone&apos;s looking over your shoulder
            </AppText>
          </View>
          <Switch
            testID="hide-amounts"
            accessibilityLabel="Hide amounts"
            value={hideAmounts}
            onValueChange={setHideAmounts}
            trackColor={{ false: t.colors.borderStrong, true: t.colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>
    </Card>
  );
}

const useStyles = makeStyles(t => ({
  body: { gap: t.spacing.lg },
  block: { gap: t.spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  flex: { flex: 1 },
}));
