import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';

export type Bar = { key: string; label: string; value: number };

/**
 * Vertical bars: thin, rounded only at the data end, anchored to a recessive
 * baseline, 2px gaps. Tap a bar to see its value; the highlighted bar (e.g.
 * the current month) uses the accent and the rest stay quiet.
 */
export function BarChart({
  data,
  height = 140,
  highlightKey,
  color,
  mutedColor,
  formatValue,
  onSelect,
  testID,
}: {
  data: Bar[];
  height?: number;
  highlightKey?: string;
  color?: string;
  mutedColor?: string;
  formatValue: (v: number) => string;
  onSelect?: (key: string) => void;
  testID?: string;
}) {
  const t = useTheme();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(1, ...data.map(d => d.value));
  const accent = color ?? t.colors.primary;
  const muted = mutedColor ?? t.colors.borderStrong;
  const shown = active ?? highlightKey ?? null;
  const shownBar = data.find(d => d.key === shown);
  const barW = width ? Math.min(28, (width - (data.length - 1) * 8) / data.length) : 0;

  return (
    <View testID={testID} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.tooltipRow}>
        {shownBar ? (
          <AppText variant="caption" tone="muted" testID={testID ? `${testID}-value` : undefined}>
            {shownBar.label}: <AppText variant="caption">{formatValue(shownBar.value)}</AppText>
          </AppText>
        ) : null}
      </View>
      <View style={[styles.plot, { height }]}>
        {data.map(d => {
          const h = d.value > 0 ? Math.max(4, (d.value / max) * (height - 4)) : 2;
          const on = d.key === shown;
          return (
            <Pressable
              key={d.key}
              testID={testID ? `${testID}-bar-${d.key}` : undefined}
              accessibilityRole="button"
              accessibilityLabel={`${d.label} ${formatValue(d.value)}`}
              accessibilityState={{ selected: on }}
              hitSlop={{ top: height, left: 4, right: 4 }}
              onPress={() => {
                Haptics.selectionAsync();
                setActive(d.key);
                onSelect?.(d.key);
              }}
              style={styles.col}
            >
              <View
                style={{
                  width: barW,
                  height: h,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                  backgroundColor: on || d.key === highlightKey ? accent : muted,
                  opacity: d.value > 0 ? 1 : 0.5,
                }}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.baseline} />
      <View style={styles.labels}>
        {data.map(d => (
          <AppText key={d.key} variant="caption" tone={d.key === shown ? 'default' : 'faint'} style={styles.label}>
            {d.label}
          </AppText>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles(t => ({
  tooltipRow: { height: 20, marginBottom: 4 },
  plot: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  baseline: { height: 1, backgroundColor: t.colors.border },
  labels: { flexDirection: 'row', gap: 8, marginTop: 6 },
  label: { flex: 1, textAlign: 'center', fontSize: 11 },
}));
