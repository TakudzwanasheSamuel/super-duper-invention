import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme';

export type DonutSlice = { key: string; value: number; color: string; label: string };

/**
 * Donut with a 2px surface gap between segments. Tap a segment to select it;
 * the selected one thickens and the rest dim.
 */
export function DonutChart({
  slices,
  size = 200,
  thickness = 20,
  selected,
  onSelect,
  children,
  testID,
}: {
  slices: DonutSlice[];
  size?: number;
  thickness?: number;
  selected?: string | null;
  onSelect?: (key: string | null) => void;
  children?: React.ReactNode;
  testID?: string;
}) {
  const t = useTheme();
  const r = (size - thickness - 6) / 2;
  const c = 2 * Math.PI * r;
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const gap = slices.length > 1 ? 2 + thickness * 0.1 : 0;
  let offset = 0;

  return (
    <View testID={testID} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={t.colors.surfaceSunken} strokeWidth={thickness} fill="none" />
          {slices.map(s => {
            const len = (s.value / total) * c;
            const dash = Math.max(0.5, len - gap);
            const el = (
              <Circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={s.color}
                strokeWidth={selected === s.key ? thickness + 6 : thickness}
                strokeOpacity={selected && selected !== s.key ? 0.35 : 1}
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-offset}
                fill="none"
                onPress={() => {
                  Haptics.selectionAsync();
                  onSelect?.(selected === s.key ? null : s.key);
                }}
              />
            );
            offset += len;
            return el;
          })}
        </G>
      </Svg>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Clear selection"
        disabled={!selected}
        onPress={() => onSelect?.(null)}
        style={{ width: size - thickness * 2 - 24, height: size - thickness * 2 - 24, borderRadius: size, alignItems: 'center', justifyContent: 'center' }}
      >
        {children}
      </Pressable>
    </View>
  );
}
