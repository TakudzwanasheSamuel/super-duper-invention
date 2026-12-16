import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme, withAlpha } from '@/theme';
import { AppText } from '@/components/ui/AppText';

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
export const HEAT_STEPS = [0.22, 0.4, 0.6, 0.8, 1] as const;

/** Bucket a day's value into one of 5 steps (0 = no spend). Quantile-free: relative to the month max. */
export function heatStep(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(HEAT_STEPS.length, Math.ceil((value / max) * HEAT_STEPS.length));
}

/**
 * Month calendar, Monday first. One hue, lighter → stronger with spend
 * (sequential). Tap a day to read its total.
 */
export function CalendarHeatmap({
  values,
  firstWeekday,
  today,
  formatValue,
  monthLabel,
  testID,
}: {
  /** Index 0 = 1st of month. */
  values: number[];
  /** 0 = Sunday. */
  firstWeekday: number;
  /** 1-based day of month to outline, if in this month. */
  today?: number;
  formatValue: (v: number) => string;
  monthLabel: string;
  testID?: string;
}) {
  const t = useTheme();
  const styles = useStyles();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...values);
  const lead = (firstWeekday + 6) % 7;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...values.map((_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  return (
    <View testID={testID} style={styles.wrap}>
      <View style={styles.row}>
        {WEEK.map((d, i) => (
          <AppText key={i} variant="caption" tone="faint" style={styles.head}>
            {d}
          </AppText>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <View key={w} style={styles.row}>
          {cells.slice(w * 7, w * 7 + 7).map((day, i) => {
            if (day == null) return <View key={i} style={styles.cell} />;
            const v = values[day - 1];
            const step = heatStep(v, max);
            return (
              <Pressable
                key={i}
                testID={testID ? `${testID}-day-${day}` : undefined}
                accessibilityRole="button"
                accessibilityLabel={`${day} ${monthLabel}: ${v > 0 ? formatValue(v) : 'no spending'}`}
                onPress={() => {
                  Haptics.selectionAsync();
                  setActive(day);
                }}
                style={[
                  styles.cell,
                  styles.day,
                  // Tint the background only, so the day number stays fully legible.
                  { backgroundColor: step ? withAlpha(t.colors.primary, HEAT_STEPS[step - 1]) : t.colors.surfaceSunken },
                  day === today && styles.today,
                  day === active && { borderColor: t.colors.text, borderWidth: 2 },
                ]}
              >
                <AppText variant="caption" style={[styles.num, { color: step >= 4 ? t.colors.onPrimary : t.colors.text }]}>
                  {day}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.footer}>
        <AppText variant="caption" tone="muted" testID={testID ? `${testID}-value` : undefined}>
          {active
            ? `${active} ${monthLabel}: ${values[active - 1] > 0 ? formatValue(values[active - 1]) : 'no spending'}`
            : 'Tap a day to see what you spent'}
        </AppText>
        <View style={styles.legend} accessibilityLabel="Less to more spending">
          <AppText variant="caption" tone="faint">
            Less
          </AppText>
          {HEAT_STEPS.map(o => (
            <View key={o} style={[styles.swatch, { backgroundColor: withAlpha(t.colors.primary, o) }]} />
          ))}
          <AppText variant="caption" tone="faint">
            More
          </AppText>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: 4 },
  row: { flexDirection: 'row', gap: 4 },
  head: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, aspectRatio: 1 },
  day: { borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1.5, borderColor: t.colors.primary },
  num: { fontSize: 11 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, gap: 8 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
}));
