import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AmountText, AppText, Card, EmptyState, IconButton, Screen, SectionHeader } from '@/components/ui';
import { DonutChart } from '@/components/charts/DonutChart';
import { BarChart } from '@/components/charts/BarChart';
import { CalendarHeatmap } from '@/components/charts/CalendarHeatmap';
import { TransactionsBrowser } from '@/components/insights/TransactionsBrowser';
import { useInsights } from '@/features/insights/useInsights';
import { monthKey, monthLabel, shiftMonth, WEEKDAY_LONG } from '@/features/insights/compute';
import { useUserStore } from '@/store/useUserStore';
import { formatCompactNumber, formatCurrency } from '@/utils/finance';

export default function InsightsScreen({ now = new Date() }: { now?: Date }) {
  const t = useTheme();
  const styles = useStyles();
  const thisMonth = monthKey(now);
  const [month, setMonth] = useState(thisMonth);
  const [selected, setSelected] = useState<string | null>(null);
  const primary = useUserStore(s => s.primaryCurrency);
  const hide = useUserStore(s => s.hideAmounts);
  const ins = useInsights(month);

  const money = (cents: number) => (hide ? '••••' : formatCurrency(cents / 100, primary));
  const compact = (cents: number) =>
    hide ? '••' : `${primary === 'USD' ? '$' : 'ZiG '}${formatCompactNumber(cents / 100)}`;
  const colorFor = (i: number, id: number | null) => (id === -1 ? t.colors.textFaint : t.colors.chart[i % t.colors.chart.length]);
  const sel = ins.breakdown.find(s => String(s.categoryId) === selected);
  const top = ins.breakdown[0];
  const peak = [...ins.rhythm].sort((a, b) => b.cents - a.cents)[0];
  const prevLabel = monthLabel(shiftMonth(month, -1)).split(' ')[0];
  const isCurrent = month === thisMonth;

  const go = (by: number) => {
    setMonth(m => shiftMonth(m, by));
    setSelected(null);
  };

  return (
    <Screen title="Insights">
      {/* Month navigator */}
      <View style={styles.nav}>
        <IconButton icon="chevron-back" label="Previous month" size={40} onPress={() => go(-1)} />
        <AppText variant="heading" testID="insights-month" accessibilityLiveRegion="polite">
          {monthLabel(month)}
        </AppText>
        <IconButton
          icon="chevron-forward"
          label="Next month"
          size={40}
          onPress={() => !isCurrent && go(1)}
          style={isCurrent ? styles.dim : undefined}
        />
      </View>

      {/* Headline */}
      <Card variant="hero" testID="insights-headline">
        <AppText variant="overline" tone="muted">
          Spent in {monthLabel(month).split(' ')[0]}
        </AppText>
        <AmountText value={ins.current / 100} currency={primary} variant="hero" masked={hide} />
        {ins.change.pct != null ? (
          <View style={styles.deltaRow}>
            <Ionicons
              name={ins.change.direction === 'down' ? 'trending-down' : ins.change.direction === 'up' ? 'trending-up' : 'remove'}
              size={16}
              color={ins.change.direction === 'down' ? t.colors.success : ins.change.direction === 'up' ? t.colors.danger : t.colors.textMuted}
            />
            <AppText variant="caption" tone="muted" testID="insights-delta">
              {ins.change.direction === 'flat'
                ? `Same as ${prevLabel}`
                : `${Math.abs(ins.change.pct)}% ${ins.change.direction === 'down' ? 'less' : 'more'} than ${prevLabel}`}
            </AppText>
          </View>
        ) : null}
        {ins.current > 0 ? (
          <AppText variant="caption" tone="faint">
            {top ? `Biggest: ${top.name} (${Math.round(top.share * 100)}%) · ` : ''}~{money(ins.dailyAverage)} on days you spend
          </AppText>
        ) : null}
      </Card>

      {/* Category donut + legend table */}
      <SectionHeader title="Where it went" />
      <Card>
        {ins.breakdown.length === 0 ? (
          <EmptyState icon="pie-chart-outline" title="No spending this month" message="Your category mix will appear here." />
        ) : (
          <View style={styles.donutWrap}>
            <DonutChart
              testID="category-donut"
              slices={ins.breakdown.map((s, i) => ({
                key: String(s.categoryId),
                value: s.cents,
                color: colorFor(i, s.categoryId),
                label: s.name,
              }))}
              selected={selected}
              onSelect={setSelected}
            >
              <AppText variant="caption" tone="muted" align="center" numberOfLines={1}>
                {sel ? sel.name : 'Total'}
              </AppText>
              <AppText variant="title" align="center">
                {compact(sel ? sel.cents : ins.current)}
              </AppText>
              {sel ? (
                <AppText variant="caption" tone="faint">
                  {Math.round(sel.share * 100)}%
                </AppText>
              ) : null}
            </DonutChart>
            <View style={styles.legend}>
              {ins.breakdown.map((s, i) => {
                const key = String(s.categoryId);
                const on = selected === key;
                return (
                  <Pressable
                    key={key}
                    testID={`legend-${key}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${s.name} ${money(s.cents)}, ${Math.round(s.share * 100)} percent`}
                    onPress={() => setSelected(on ? null : key)}
                    style={[styles.legendRow, on && { backgroundColor: t.colors.surfaceRaised }]}
                  >
                    <View style={[styles.swatch, { backgroundColor: colorFor(i, s.categoryId) }]} />
                    <AppText variant="body" style={styles.flex} numberOfLines={1}>
                      {s.name}
                    </AppText>
                    <AppText variant="caption" tone="muted" style={styles.pct}>
                      {Math.round(s.share * 100)}%
                    </AppText>
                    <AppText variant="number" style={styles.amt}>
                      {money(s.cents)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </Card>

      {/* Trend */}
      <SectionHeader title="Last 6 months" />
      <Card>
        <BarChart
          testID="trend"
          data={ins.trend.map(m => ({ key: m.month, label: m.label, value: m.cents }))}
          highlightKey={month}
          formatValue={money}
          onSelect={k => k !== month && (setMonth(k), setSelected(null))}
        />
      </Card>

      {/* Rhythm */}
      <SectionHeader title="Your weekly rhythm" />
      <Card>
        {peak && peak.cents > 0 ? (
          <AppText variant="body" tone="muted" style={styles.rhythmLine}>
            <AppText variant="bodyStrong">{WEEKDAY_LONG[peak.weekday]}</AppText> are your big days. About{' '}
            {money(peak.cents)} on average.
          </AppText>
        ) : null}
        <BarChart
          testID="rhythm"
          height={100}
          data={ins.rhythm.map(r => ({ key: r.label, label: r.label.slice(0, 2), value: r.cents }))}
          highlightKey={peak && peak.cents > 0 ? peak.label : undefined}
          color={t.colors.info}
          formatValue={money}
        />
      </Card>

      {/* Calendar */}
      <SectionHeader title="Spending calendar" />
      <Card>
        <CalendarHeatmap
          testID="calendar"
          values={ins.daily}
          firstWeekday={ins.bounds.firstWeekday}
          today={isCurrent ? now.getDate() : undefined}
          formatValue={money}
          monthLabel={monthLabel(month, true)}
        />
      </Card>

      <TransactionsBrowser
        range={{ start: ins.bounds.start, end: ins.bounds.end }}
        categoryFilter={
          sel && sel.categoryId !== -1 ? { id: sel.categoryId, name: sel.name } : null
        }
        onClearCategory={() => setSelected(null)}
      />
    </Screen>
  );
}

const useStyles = makeStyles(t => ({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dim: { opacity: 0.3 },
  deltaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  donutWrap: { alignItems: 'center', gap: t.spacing.lg },
  legend: { alignSelf: 'stretch', gap: 2 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, paddingVertical: 8, paddingHorizontal: 8, borderRadius: t.radius.md },
  swatch: { width: 12, height: 12, borderRadius: 4 },
  flex: { flex: 1 },
  pct: { width: 40, textAlign: 'right' },
  amt: { minWidth: 92, textAlign: 'right' },
  rhythmLine: { marginBottom: t.spacing.sm },
}));
