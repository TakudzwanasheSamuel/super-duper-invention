import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { makeStyles, useTheme } from '@/theme';
import { AppText, EmptyState } from '@/components/ui';
import { useRateStore } from '@/store/useRateStore';
import { shortDate } from '@/utils/dates';

const H = 120;

/** Build an SVG path for points scaled into a width × height box. */
export function linePath(values: number[], width: number, height: number, pad = 6) {
  if (values.length === 0) return { d: '', points: [] as { x: number; y: number }[] };
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const points = values.map((v, i) => ({
    x: pad + i * step,
    y: pad + (1 - (v - min) / span) * (height - pad * 2),
  }));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  return { d, points };
}

/** ZiG/USD rate over time: 2px line, tap anywhere to scrub. */
export default function RateHistoryChart() {
  const t = useTheme();
  const styles = useStyles();
  const history = useRateStore(s => s.rateHistory).slice(-30);
  const [width, setWidth] = useState(0);
  const [idx, setIdx] = useState<number | null>(null);

  if (history.length < 2) {
    return (
      <EmptyState
        icon="trending-up-outline"
        title="Rate history"
        message="Update the rate a couple of times to see how it moves."
      />
    );
  }

  const { d, points } = linePath(history.map(h => h.rate), width, H);
  const sel = idx ?? history.length - 1;
  const first = history[0].rate;
  const last = history[history.length - 1].rate;
  const change = ((last - first) / first) * 100;

  return (
    <View style={styles.wrap} testID="rate-chart">
      <View style={styles.head}>
        <AppText variant="heading">Rate history</AppText>
        {Math.abs(change) < 0.05 ? (
          <AppText variant="caption" tone="muted">
            No change since {shortDate(history[0].timestamp)}
          </AppText>
        ) : (
          <AppText variant="caption" style={{ color: change > 0 ? t.colors.danger : t.colors.success }}>
            {change > 0 ? '▲' : '▼'} {Math.abs(change).toFixed(1)}% since {shortDate(history[0].timestamp)}
          </AppText>
        )}
      </View>
      <AppText variant="caption" tone="muted" testID="rate-chart-value">
        {shortDate(history[sel].timestamp)}: {history[sel].rate.toFixed(2)} ZiG
      </AppText>
      <Pressable
        accessibilityLabel={`Rate history from ${first.toFixed(2)} to ${last.toFixed(2)} ZiG per dollar`}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        onPress={e => {
          if (!points.length) return;
          const x = e.nativeEvent.locationX;
          let best = 0;
          points.forEach((p, i) => {
            if (Math.abs(p.x - x) < Math.abs(points[best].x - x)) best = i;
          });
          setIdx(best);
        }}
        style={{ height: H }}
      >
        {width > 0 ? (
          <Svg width={width} height={H}>
            <Line x1={0} x2={width} y1={H - 1} y2={H - 1} stroke={t.colors.border} strokeWidth={1} />
            <Path d={d} stroke={t.colors.zig} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {points[sel] ? (
              <>
                <Line x1={points[sel].x} x2={points[sel].x} y1={0} y2={H} stroke={t.colors.borderStrong} strokeWidth={1} />
                <Circle cx={points[sel].x} cy={points[sel].y} r={5} fill={t.colors.zig} stroke={t.colors.surface} strokeWidth={2} />
              </>
            ) : null}
          </Svg>
        ) : null}
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.xs },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
}));
