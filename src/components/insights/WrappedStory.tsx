import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, Share, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { AppText, Button, IconButton } from '@/components/ui';
import { buildWrapped, Wrapped, wrappedShareText } from '@/features/wrapped/wrapped';
import type { MonthKey } from '@/features/insights/compute';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useRateStore } from '@/store/useRateStore';
import { useUserStore } from '@/store/useUserStore';
import { formatCurrency } from '@/utils/finance';
import { MONTHS_SHORT } from '@/utils/dates';

/** Deep story backgrounds: white text stays readable on every one. */
const BACKDROPS: readonly (readonly [string, string])[] = [
  ['#1E1440', '#4B2A7A'],
  ['#4A1A10', '#B2432A'],
  ['#08352A', '#127254'],
  ['#2E2105', '#80580A'],
  ['#0E2546', '#2A5FB0'],
  ['#45122F', '#A3306A'],
];

const WHITE = '#FFFFFF';
const SOFT = 'rgba(255,255,255,0.78)';

type Slide = { key: string; body: React.ReactNode };

/** A tap-through story of one month: tap right for next, left for back. */
export function WrappedStory({ month, onClose }: { month: MonthKey | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const categories = useCategoryStore(s => s.categories);
  const primary = useUserStore(s => s.primaryCurrency);
  const hide = useUserStore(s => s.hideAmounts);
  const rate = useRateStore(s => s.lastRate) || 1;
  const [index, setIndex] = useState(0);

  useEffect(() => setIndex(0), [month]);

  const w = useMemo(
    () => (month ? buildWrapped(month, { names: new Map(categories.map(c => [c.id, c.name])), primary, rate }) : null),
    [month, categories, primary, rate],
  );
  if (!month || !w) return null;

  const money = (c: number) => (hide ? '••••' : formatCurrency(c / 100, primary));
  const slides = buildSlides(w, money);
  const last = index === slides.length - 1;
  const go = (by: number) => {
    const next = index + by;
    if (next < 0) return;
    if (next >= slides.length) return onClose();
    Haptics.selectionAsync();
    setIndex(next);
  };
  const [from, to] = BACKDROPS[index % BACKDROPS.length];

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <LinearGradient colors={[from, to]} style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {slides.map((s, i) => (
            <View key={s.key} style={styles.bar}>
              <View style={[styles.barFill, { width: i <= index ? '100%' : '0%' }]} />
            </View>
          ))}
        </View>
        <View style={styles.top}>
          <AppText variant="overline" style={{ color: SOFT }}>
            {w.label} wrapped · {index + 1}/{slides.length}
          </AppText>
          <IconButton icon="close" label="Close wrapped" size={36} onPress={onClose} />
        </View>

        <View style={styles.stage}>
          <Pressable
            style={styles.half}
            accessibilityRole="button"
            accessibilityLabel="Previous"
            onPress={() => go(-1)}
            testID="wrapped-prev"
          />
          <Pressable
            style={styles.half}
            accessibilityRole="button"
            accessibilityLabel="Next"
            onPress={() => go(1)}
            testID="wrapped-next"
          />
          <Animated.View key={slides[index].key} entering={FadeInDown.duration(380)} style={styles.slide} pointerEvents="none">
            {slides[index].body}
          </Animated.View>
        </View>

        {last ? (
          <Animated.View entering={FadeIn.delay(250)} style={styles.actions}>
            <Button
              label="Share my month"
              icon="share-social-outline"
              size="lg"
              fullWidth
              onPress={() => void Share.share({ message: wrappedShareText(w, primary, hide) }).catch(() => {})}
            />
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.done} hitSlop={8}>
              <AppText variant="bodyStrong" style={{ color: WHITE }}>
                Done
              </AppText>
            </Pressable>
          </Animated.View>
        ) : (
          <AppText variant="caption" align="center" style={{ color: SOFT }}>
            Tap to continue
          </AppText>
        )}
      </LinearGradient>
    </Modal>
  );
}

function Big({ children, testID }: { children: React.ReactNode; testID?: string }) {
  return (
    <AppText variant="hero" style={styles.big} testID={testID} adjustsFontSizeToFit numberOfLines={2}>
      {children}
    </AppText>
  );
}

function Line({ children, strong, testID }: { children: React.ReactNode; strong?: boolean; testID?: string }) {
  return (
    <AppText variant={strong ? 'title' : 'body'} style={{ color: strong ? WHITE : SOFT }} testID={testID}>
      {children}
    </AppText>
  );
}

function buildSlides(w: Wrapped, money: (c: number) => string): Slide[] {
  const month = w.label.split(' ')[0];
  const slides: Slide[] = [
    {
      key: 'intro',
      body: (
        <>
          <AppText style={styles.emoji}>{w.persona.emoji}</AppText>
          <Big>{month},{'\n'}wrapped.</Big>
          <Line>Here’s how your money moved this month.</Line>
        </>
      ),
    },
    {
      key: 'spent',
      body: (
        <>
          <Line>You spent</Line>
          <Big testID="wrapped-spent">{money(w.spent)}</Big>
          {w.change.pct != null ? (
            <Line strong>
              {w.change.direction === 'flat'
                ? 'Same as last month.'
                : `${Math.abs(w.change.pct)}% ${w.change.direction === 'down' ? 'less' : 'more'} than last month ${
                    w.change.direction === 'down' ? '👏' : ''
                  }`}
            </Line>
          ) : null}
          {w.kept != null ? (
            <Line>
              {money(w.income)} came in.{' '}
              {w.kept >= 0 ? `You kept ${Math.round(w.kept * 100)}% of it.` : `You spent ${money(w.spent - w.income)} more than that.`}
            </Line>
          ) : null}
          {w.saved > 0 ? <Line>And you put {money(w.saved)} towards your goals. 🎯</Line> : null}
        </>
      ),
    },
  ];
  if (w.top) {
    slides.push({
      key: 'top',
      body: (
        <>
          <Line>Your number one</Line>
          <Big testID="wrapped-top">{w.top.name}</Big>
          <Line strong>
            {Math.round(w.top.share * 100)}% of your spending · {money(w.top.cents)}
          </Line>
        </>
      ),
    });
  }
  if (w.biggest) {
    const mi = Number(w.month.slice(5)) - 1;
    slides.push({
      key: 'biggest',
      body: (
        <>
          <Line>Biggest single spend</Line>
          <Big testID="wrapped-biggest">{money(w.biggest.cents)}</Big>
          <Line strong>
            {w.biggest.label} · {w.biggest.day} {MONTHS_SHORT[mi]}
          </Line>
          {w.bigDay && w.bigDay.day !== w.biggest.day ? (
            <Line>
              Your heaviest day was the {ordinal(w.bigDay.day)}: {money(w.bigDay.cents)} in one day.
            </Line>
          ) : null}
        </>
      ),
    });
  }
  slides.push(
    {
      key: 'habits',
      body: (
        <>
          <Line>You showed up</Line>
          <Big testID="wrapped-days">
            {w.daysLogged} of {w.daysInMonth} days
          </Big>
          <Line strong>
            {w.logs} {w.logs === 1 ? 'entry' : 'entries'} logged · {w.noSpendDays} no-spend {w.noSpendDays === 1 ? 'day' : 'days'}
          </Line>
          {w.wallet ? <Line>Go-to wallet: {w.wallet.name}.</Line> : null}
        </>
      ),
    },
    {
      key: 'persona',
      body: (
        <>
          <AppText style={styles.emoji}>{w.persona.emoji}</AppText>
          <Line>This month you were</Line>
          <Big testID="wrapped-persona">{w.persona.title}</Big>
          <Line strong>{w.persona.line}</Line>
        </>
      ),
    },
  );
  return slides;
}

export function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24, gap: 16 },
  bars: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  barFill: { height: 3, backgroundColor: WHITE },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stage: { flex: 1, flexDirection: 'row' },
  half: { flex: 1 },
  slide: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', gap: 14 },
  big: { color: WHITE, fontSize: 52, lineHeight: 58 },
  emoji: { fontSize: 64, lineHeight: 76 },
  actions: { gap: 8 },
  done: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 20 },
});
