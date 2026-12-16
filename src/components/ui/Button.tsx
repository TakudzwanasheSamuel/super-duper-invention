import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, View, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from './AppText';
import { usePressScale } from './usePressScale';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  haptic?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityHint?: string;
};

const HEIGHT: Record<ButtonSize, number> = { sm: 36, md: 48, lg: 56 };

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  haptic = true,
  style,
  testID,
  accessibilityHint,
}: ButtonProps) {
  const t = useTheme();
  const styles = useStyles();
  const press = usePressScale(0.97);
  const inactive = disabled || loading;

  // A disabled primary button goes flat rather than showing a faded gradient.
  const flatPrimary = variant === 'primary' && disabled && !loading;
  const fg = flatPrimary
    ? t.colors.textFaint
    : variant === 'primary'
      ? t.colors.onPrimary
      : variant === 'danger'
        ? t.colors.danger
        : variant === 'secondary'
          ? t.colors.text
          : t.colors.primary;

  const handlePress = () => {
    if (inactive) return;
    if (haptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress?.();
  };

  const content = (
    <View style={[styles.inner, { height: HEIGHT[size], paddingHorizontal: size === 'sm' ? 14 : 22 }]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={size === 'sm' ? 16 : 20} color={fg} /> : null}
          <AppText
            variant={size === 'sm' ? 'caption' : 'bodyStrong'}
            style={{ color: fg }}
            numberOfLines={1}
          >
            {label}
          </AppText>
        </>
      )}
    </View>
  );

  return (
    <Animated.View style={[press.style, fullWidth && styles.full, inactive && !flatPrimary && styles.disabled, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: inactive, busy: loading }}
        onPress={handlePress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        disabled={inactive}
        style={[
          styles.base,
          variant === 'secondary' && styles.secondary,
          variant === 'danger' && styles.danger,
          flatPrimary && styles.flat,
        ]}
      >
        {variant === 'primary' && !flatPrimary ? (
          <LinearGradient
            colors={t.colors.gradientPrimary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.gradient}
          >
            {content}
          </LinearGradient>
        ) : (
          content
        )}
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles(t => ({
  base: { borderRadius: t.radius.pill, overflow: 'hidden' },
  gradient: { borderRadius: t.radius.pill },
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondary: {
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  danger: { backgroundColor: t.colors.dangerSoft },
  flat: { backgroundColor: t.colors.surfaceRaised },
  full: { alignSelf: 'stretch' },
  disabled: { opacity: 0.45 },
}));
