import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';

export type FlowMonth = { key: string; label: string; income: number; spend: number };

/**
 * Money in vs out per month: paired thin bars on one axis, 2px apart,
 * income in green and spend in coral. Tap a month to read it.
 */
export function CashFlowChart({
  data,
  selectedKey,
  onSelect,
  format,
  height = 130,
  testID,
}: {
  data: FlowMonth[];
  selectedKey: string;
  onSelect?: (key: string) => void;
  format: (cents: number) => string;
  height?: number;
  testID?: string;
}) {
  const t = useTheme();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(1, ...data.flatMap(d => [d.income, d.spend]));
  const shownKey = active ?? selectedKey;
  const shown = data.find(d => d.key === shownKey);
  const barW = width ? Math.min(14, (width / data.length - 10) / 2) : 0;
  const h = (v: number) => (v > 0 ? Math.max(4, (v / max) * (height - 4)) : 2);
  const kept = shown && shown.income > 0 ? Math.round(((shown.income - shown.spend) / shown.income) * 100) : null;

  return (
    <View testID={testID} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.legend}>
        <View style={[styles.swatch, { backgroundColor: t.colors.success }]} />
        <AppText variant="caption" tone="muted">
          In
        </AppText>
        <View style={[styles.swatch, { backgroundColor: t.colors.primary, marginLeft: 12 }]} />
        <AppText variant="caption" tone="muted">
          Out
        </AppText>
      </View>
      <AppText variant="caption" tone="muted" style={styles.readout} testID={testID ? `${testID}-value` : undefined}>
        {shown
          ? `${shown.label}: in ${format(shown.income)} · out ${format(shown.spend)}${kept != null ? ` · kept ${kept}%` : ''}`
          : ' '}
      </AppText>
      <View style={[styles.plot, { height }]}>
        {data.map(d => {
          const on = d.key === shownKey;
          return (
            <Pressable
              key={d.key}
              testID={testID ? `${testID}-month-${d.key}` : undefined}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${d.label}: in ${format(d.income)}, out ${format(d.spend)}`}
              hitSlop={{ top: height }}
              onPress={() => {
                Haptics.selectionAsync();
                setActive(d.key);
                onSelect?.(d.key);
              }}
              style={styles.col}
            >
              <View style={styles.pair}>
                <View style={[styles.bar, { width: barW, height: h(d.income), backgroundColor: t.colors.success, opacity: on ? 1 : 0.45 }]} />
                <View style={[styles.bar, { width: barW, height: h(d.spend), backgroundColor: t.colors.primary, opacity: on ? 1 : 0.45 }]} />
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.baseline} />
      <View style={styles.labels}>
        {data.map(d => (
          <AppText key={d.key} variant="caption" tone={d.key === shownKey ? 'default' : 'faint'} style={styles.label}>
            {d.label}
          </AppText>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles(t => ({
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  readout: { height: 20, marginTop: 6, marginBottom: 4 },
  plot: { flexDirection: 'row', alignItems: 'flex-end' },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  bar: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  baseline: { height: 1, backgroundColor: t.colors.border },
  labels: { flexDirection: 'row', marginTop: 6 },
  label: { flex: 1, textAlign: 'center', fontSize: 11 },
}));
