import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AppText, Button, CurrencyBadge, TextField } from '@/components/ui';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { useUserStore } from '@/store/useUserStore';
import { useRateStore } from '@/store/useRateStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { upsertUser } from '@/features/onboarding';
import { parseRate } from '@/components/me/ExchangeRateCard';

const OPTIONS = [
  { value: 'USD' as const, title: 'US dollars', blurb: 'Most of my money and prices are in USD' },
  { value: 'ZiG' as const, title: 'ZiG', blurb: 'Most of my money and prices are in ZiG' },
];

export default function CurrencyScreen() {
  const t = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { primaryCurrency, setPrimaryCurrency } = useUserStore();
  const [selected, setSelected] = useState(primaryCurrency);
  const [rate, setRate] = useState('');
  const [error, setError] = useState<string>();

  const next = () => {
    if (rate.trim()) {
      const r = parseRate(rate);
      if (!r) return setError('Enter a rate above 0, or leave it blank');
      useRateStore.getState().updateRate(r);
      useTransactionStore.setState({ currentExchangeRate: r });
    }
    setPrimaryCurrency(selected);
    upsertUser({ primaryCurrency: selected });
    router.push('/(auth)/finalize');
  };

  return (
    <OnboardingLayout
      step={2}
      showLogo={false}
      title="Your main currency"
      subtitle="Totals and budgets show in this. You can log in either currency any time."
      footer={<Button label="Continue" size="lg" fullWidth onPress={next} />}
    >
      {OPTIONS.map(o => {
        const on = selected === o.value;
        const color = o.value === 'USD' ? t.colors.usd : t.colors.zig;
        return (
          <Pressable
            key={o.value}
            testID={`currency-${o.value}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.title}
            onPress={() => setSelected(o.value)}
            style={[styles.option, on && { borderColor: color, backgroundColor: o.value === 'USD' ? t.colors.usdSoft : t.colors.zigSoft }]}
          >
            <CurrencyBadge currency={o.value} />
            <View style={styles.flex}>
              <AppText variant="heading">{o.title}</AppText>
              <AppText variant="caption" tone="muted">
                {o.blurb}
              </AppText>
            </View>
            <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? color : t.colors.textFaint} />
          </Pressable>
        );
      })}
      <TextField
        label="Today's rate: ZiG per US$1 (optional)"
        hint="Used to convert between currencies. Update it any time under Me."
        placeholder="e.g. 26.80"
        keyboardType="decimal-pad"
        value={rate}
        onChangeText={v => (setRate(v), setError(undefined))}
        error={error}
        testID="rate-input"
      />
    </OnboardingLayout>
  );
}

const useStyles = makeStyles(t => ({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    padding: t.spacing.lg,
    borderRadius: t.radius.xl,
    borderWidth: 1.5,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  flex: { flex: 1, gap: 2 },
}));
