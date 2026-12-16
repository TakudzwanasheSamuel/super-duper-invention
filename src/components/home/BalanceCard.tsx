import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AmountText, AppText, CurrencyBadge } from '@/components/ui';
import { useBudgetStore } from '@/store/useBudgetStore';
import { useRateStore } from '@/store/useRateStore';
import { useUserStore } from '@/store/useUserStore';
import { convertAmountCents, formatCurrency } from '@/utils/finance';

type Currency = 'USD' | 'ZiG';

/**
 * The balance hero. Tap to flip between USD and ZiG; the card does a quick
 * 3D turn so it feels like turning a note over.
 */
export function BalanceCard() {
  const t = useTheme();
  const styles = useStyles();
  const primary = useUserStore(s => s.primaryCurrency);
  const hide = useUserStore(s => s.hideAmounts);
  const rate = useRateStore(s => s.lastRate) || 1;
  const balance = useBudgetStore(s => s.balance);
  const holdings = useBudgetStore(s => s.holdings);
  const income = useBudgetStore(s => s.monthIncome);
  const spent = useBudgetStore(s => s.monthSpent);
  const saved = useBudgetStore(s => s.monthSaved);
  const [shown, setShown] = useState<Currency>(primary);
  const turn = useSharedValue(0);

  const conv = (cents: number) => convertAmountCents(cents, primary, shown, rate) / 100;
  const other: Currency = shown === 'USD' ? 'ZiG' : 'USD';

  const flip = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    turn.value = withSequence(withTiming(90, { duration: 140 }), withTiming(0, { duration: 160 }));
    setTimeout(() => setShown(other), 140);
  };

  const anim = useAnimatedStyle(() => ({
    transform: [{ perspective: 800 }, { rotateY: `${turn.value}deg` }],
  }));

  return (
    <Animated.View style={anim}>
      <Pressable
        testID="balance-card"
        accessibilityRole="button"
        accessibilityLabel={`Balance in ${shown}. Tap to show ${other}`}
        onPress={flip}
      >
        <LinearGradient
          colors={t.colors.gradientHero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.card}
        >
          <View style={styles.glow} pointerEvents="none" />
          <View style={styles.top}>
            <AppText variant="overline" tone="muted">
              Total balance
            </AppText>
            <View style={styles.badgeRow}>
              <CurrencyBadge currency={shown} />
              <Ionicons name="swap-horizontal" size={16} color={t.colors.textFaint} />
            </View>
          </View>

          <AmountText
            testID="balance-amount"
            value={conv(balance)}
            currency={shown}
            variant="hero"
            tone={balance < 0 ? 'danger' : 'default'}
            masked={hide}
          />
          <AppText variant="caption" tone="faint" testID="holdings">
            {hide
              ? 'Amounts hidden'
              : `${formatCurrency(holdings.USD / 100, 'USD')} + ${formatCurrency(holdings.ZiG / 100, 'ZiG')} · 1 USD = ${rate.toFixed(2)} ZiG`}
          </AppText>

          <View style={styles.stats}>
            <Stat icon="arrow-down" label="In" value={conv(income)} currency={shown} tone="success" hide={hide} />
            <Stat icon="arrow-up" label="Out" value={conv(spent)} currency={shown} tone="danger" hide={hide} />
            <Stat icon="leaf" label="Saved" value={conv(saved)} currency={shown} tone="info" hide={hide} />
          </View>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

function Stat({
  icon,
  label,
  value,
  currency,
  tone,
  hide,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  currency: Currency;
  tone: 'success' | 'danger' | 'info';
  hide: boolean;
}) {
  const t = useTheme();
  const styles = useStyles();
  const color = tone === 'success' ? t.colors.success : tone === 'danger' ? t.colors.danger : t.colors.info;
  const soft = tone === 'success' ? t.colors.successSoft : tone === 'danger' ? t.colors.dangerSoft : t.colors.infoSoft;
  return (
    <View style={styles.stat}>
      <View style={[styles.statIcon, { backgroundColor: soft }]}>
        <Ionicons name={icon} size={14} color={color} />
      </View>
      <View style={styles.statText}>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {label}
        </AppText>
        <AmountText value={value} currency={currency} variant="number" masked={hide} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(t => ({
  card: {
    borderRadius: t.radius.xxl,
    padding: t.spacing.xl,
    gap: 6,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  glow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    right: -60,
    top: -90,
    backgroundColor: t.colors.primary,
    opacity: t.isDark ? 0.1 : 0.08,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stats: { flexDirection: 'row', gap: t.spacing.sm, marginTop: t.spacing.md },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  statIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  statText: { flex: 1 },
}));
