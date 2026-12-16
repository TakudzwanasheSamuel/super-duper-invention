import React from 'react';
import { Pressable, StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from './AppText';
import { usePressScale } from './usePressScale';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** MaterialIcons glyph name (category icons are stored this way). */
  icon?: string;
  /** Ionicons glyph name, used instead of `icon` when set. */
  ionicon?: keyof typeof Ionicons.glyphMap;
  accent?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Chip({ label, selected = false, onPress, icon, ionicon, accent, style, testID }: ChipProps) {
  const t = useTheme();
  const styles = useStyles();
  const press = usePressScale(0.94);
  const tint = accent ?? t.colors.primary;

  return (
    <Animated.View style={[press.style, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={label}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onPress={() => {
          Haptics.selectionAsync();
          onPress?.();
        }}
        style={[
          styles.chip,
          selected && { backgroundColor: tint, borderColor: tint },
        ]}
      >
        {ionicon ? (
          <Ionicons name={ionicon} size={16} color={selected ? t.colors.onPrimary : tint} />
        ) : icon ? (
          <MaterialIcons
            name={icon as keyof typeof MaterialIcons.glyphMap}
            size={16}
            color={selected ? t.colors.onPrimary : tint}
          />
        ) : null}
        <AppText variant="caption" style={{ color: selected ? t.colors.onPrimary : t.colors.text }}>
          {label}
        </AppText>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles(t => ({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
}));
