import React, { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText, usePressScale } from '@/components/ui';

export const PIN_LENGTH = 4;

/**
 * PIN dots + keypad. Calls `onComplete` once `PIN_LENGTH` digits are in.
 * Bump `errorKey` to shake the dots and show `error`.
 */
export function PinPad({
  value,
  onChange,
  onComplete,
  error,
  errorKey = 0,
  biometric,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete: (v: string) => void;
  error?: string | null;
  errorKey?: number;
  biometric?: { label: string; onPress: () => void } | null;
}) {
  const t = useTheme();
  const styles = useStyles();
  const shake = useSharedValue(0);

  useEffect(() => {
    if (!errorKey) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    shake.value = withSequence(
      withTiming(-12, { duration: 50 }),
      withTiming(12, { duration: 50 }),
      withTiming(-8, { duration: 50 }),
      withTiming(0, { duration: 50 }),
    );
  }, [errorKey, shake]);

  const dotsStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const press = (d: string) => {
    if (value.length >= PIN_LENGTH) return;
    Haptics.selectionAsync();
    const next = value + d;
    onChange(next);
    if (next.length === PIN_LENGTH) onComplete(next);
  };

  const rows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
  ];

  return (
    <View style={styles.wrap}>
      <Animated.View
        style={[styles.dots, dotsStyle]}
        accessibilityLabel={`${value.length} of ${PIN_LENGTH} digits entered`}
        accessibilityLiveRegion="polite"
      >
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <Dot key={i} filled={i < value.length} error={!!error} />
        ))}
      </Animated.View>
      <AppText variant="caption" tone="danger" style={styles.error} accessibilityRole="alert" testID="pin-error">
        {error ?? ' '}
      </AppText>
      {rows.map((r, i) => (
        <View key={i} style={styles.row}>
          {r.map(d => (
            <Key key={d} label={d} onPress={() => press(d)} />
          ))}
        </View>
      ))}
      <View style={styles.row}>
        {biometric ? (
          <Key label={biometric.label} icon="finger-print" onPress={biometric.onPress} />
        ) : (
          <View style={styles.key} />
        )}
        <Key label="0" onPress={() => press('0')} />
        <Key label="Delete" icon="backspace-outline" onPress={() => onChange(value.slice(0, -1))} color={t.colors.textMuted} />
      </View>
    </View>
  );
}

function Dot({ filled, error }: { filled: boolean; error: boolean }) {
  const t = useTheme();
  const scale = useSharedValue(1);
  useEffect(() => {
    scale.value = filled ? withSequence(withTiming(1.3, { duration: 80 }), withSpring(1, t.motion.spring)) : 1;
  }, [filled, scale, t.motion.spring]);
  const s = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const color = error ? t.colors.danger : t.colors.primary;
  return (
    <Animated.View
      style={[
        { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: filled ? color : t.colors.borderStrong },
        filled && { backgroundColor: color },
        s,
      ]}
    />
  );
}

function Key({
  label,
  icon,
  onPress,
  color,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  color?: string;
}) {
  const t = useTheme();
  const styles = useStyles();
  const p = usePressScale(0.9);
  return (
    <Animated.View style={p.style}>
      <Pressable
        testID={`pin-${label}`}
        accessibilityRole="keyboardkey"
        accessibilityLabel={label}
        onPress={onPress}
        onPressIn={p.onPressIn}
        onPressOut={p.onPressOut}
        style={({ pressed }) => [styles.key, styles.keyBg, pressed && { backgroundColor: t.colors.surfaceRaised }]}
      >
        {icon ? <Ionicons name={icon} size={26} color={color ?? t.colors.text} /> : <AppText variant="display">{label}</AppText>}
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { alignItems: 'center', gap: t.spacing.md },
  dots: { flexDirection: 'row', gap: 18, height: 24, alignItems: 'center' },
  error: { minHeight: 18 },
  row: { flexDirection: 'row', gap: 22 },
  key: { width: 74, height: 74, borderRadius: 37, alignItems: 'center', justifyContent: 'center' },
  keyBg: { backgroundColor: t.colors.surface },
}));
