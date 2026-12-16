import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleProp, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from './AppText';

export type Segment<T extends string> = { value: T; label: string; accent?: string };

export type SegmentedControlProps<T extends string> = {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  style,
  testID,
}: SegmentedControlProps<T>) {
  const t = useTheme();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, segments.findIndex(s => s.value === value));
  const segWidth = segments.length ? (width - 8) / segments.length : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    x.value = withSpring(index * segWidth, t.motion.spring);
  }, [index, segWidth, x, t.motion.spring]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const accent = segments[index]?.accent ?? t.colors.primary;

  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      style={[styles.track, style]}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Animated.View style={[styles.thumb, { width: segWidth, backgroundColor: accent }, thumb]} />
      ) : null}
      {segments.map(seg => {
        const selected = seg.value === value;
        return (
          <Pressable
            key={seg.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={seg.label}
            style={styles.segment}
            onPress={() => {
              if (selected) return;
              Haptics.selectionAsync();
              onChange(seg.value);
            }}
          >
            <AppText
              variant="caption"
              style={{ color: selected ? t.colors.onPrimary : t.colors.textMuted }}
            >
              {seg.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(t => ({
  track: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.surfaceSunken,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  thumb: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: t.radius.pill,
  },
  segment: { flex: 1, height: 34, alignItems: 'center', justifyContent: 'center' },
}));
