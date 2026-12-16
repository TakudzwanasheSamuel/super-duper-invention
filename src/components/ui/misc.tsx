import React from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { usePressScale } from './usePressScale';

type IoniconName = keyof typeof Ionicons.glyphMap;

/** Round icon-only button. `label` is required for screen readers. */
export function IconButton({
  icon,
  label,
  onPress,
  size = 44,
  tone = 'surface',
  style,
  testID,
}: {
  icon: IoniconName;
  label: string;
  onPress?: () => void;
  size?: number;
  tone?: 'surface' | 'primary' | 'ghost';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const t = useTheme();
  const press = usePressScale(0.9);
  const bg =
    tone === 'primary' ? t.colors.primary : tone === 'surface' ? t.colors.surfaceRaised : 'transparent';
  const fg = tone === 'primary' ? t.colors.onPrimary : t.colors.text;
  return (
    <Animated.View style={[press.style, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={6}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onPress={() => {
          Haptics.selectionAsync();
          onPress?.();
        }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={Math.round(size * 0.48)} color={fg} />
      </Pressable>
    </Animated.View>
  );
}

/** Section title with an optional trailing text action. */
export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <AppText variant="heading" accessibilityRole="header">
        {title}
      </AppText>
      {action ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onAction}>
          <AppText variant="caption" tone="primary">
            {action}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Friendly empty state with a glowing icon and an optional call to action. */
export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  testID,
}: {
  icon: IoniconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
}) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <View testID={testID} style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={t.colors.primary} />
      </View>
      <AppText variant="heading" align="center">
        {title}
      </AppText>
      {message ? (
        <AppText variant="body" tone="muted" align="center">
          {message}
        </AppText>
      ) : null}
      {actionLabel ? <Button label={actionLabel} size="sm" onPress={onAction} style={styles.emptyAction} /> : null}
    </View>
  );
}

/** Small USD / ZiG coin badge. */
export function CurrencyBadge({ currency }: { currency: 'USD' | 'ZiG' }) {
  const t = useTheme();
  const usd = currency === 'USD';
  return (
    <View
      accessibilityLabel={usd ? 'US dollars' : 'ZiG'}
      style={{
        paddingHorizontal: 8,
        height: 22,
        borderRadius: 11,
        justifyContent: 'center',
        backgroundColor: usd ? t.colors.usdSoft : t.colors.zigSoft,
      }}
    >
      <AppText variant="overline" style={{ color: usd ? t.colors.usd : t.colors.zig, letterSpacing: 0.6 }}>
        {usd ? 'USD' : 'ZiG'}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(t => ({
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: t.spacing.sm,
  },
  empty: { alignItems: 'center', gap: t.spacing.sm, paddingVertical: t.spacing.xxl, paddingHorizontal: t.spacing.lg },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.primarySoft,
    marginBottom: t.spacing.xs,
  },
  emptyAction: { marginTop: t.spacing.sm },
}));
