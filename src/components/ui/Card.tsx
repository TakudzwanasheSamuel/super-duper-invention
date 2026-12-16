import React from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { makeStyles, useTheme } from '@/theme';
import { usePressScale } from './usePressScale';

export type CardVariant = 'surface' | 'raised' | 'hero' | 'outline';

export type CardProps = {
  children: React.ReactNode;
  variant?: CardVariant;
  padding?: number;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
};

export function Card({
  children,
  variant = 'surface',
  padding,
  onPress,
  style,
  testID,
  accessibilityLabel,
}: CardProps) {
  const t = useTheme();
  const styles = useStyles();
  const press = usePressScale(0.98);
  const pad = padding ?? t.spacing.lg;

  const body =
    variant === 'hero' ? (
      <LinearGradient
        colors={t.colors.gradientHero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.base, styles.hero, { padding: pad }]}
      >
        {children}
      </LinearGradient>
    ) : (
      <View
        style={[
          styles.base,
          variant === 'surface' && styles.surface,
          variant === 'raised' && styles.raised,
          variant === 'outline' && styles.outline,
          { padding: pad },
        ]}
      >
        {children}
      </View>
    );

  if (!onPress) {
    return (
      <View testID={testID} style={style} accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }

  return (
    <Animated.View style={[press.style, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
      >
        {body}
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles(t => ({
  base: { borderRadius: t.radius.xl, overflow: 'hidden' },
  surface: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border },
  raised: {
    backgroundColor: t.colors.surfaceRaised,
    shadowColor: t.colors.shadow,
    shadowOpacity: t.isDark ? 0.35 : 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  hero: { borderWidth: 1, borderColor: t.colors.border },
  outline: { borderWidth: 1, borderColor: t.colors.borderStrong, backgroundColor: 'transparent' },
}));
