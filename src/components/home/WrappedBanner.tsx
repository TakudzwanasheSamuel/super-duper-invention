import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { getPref, setPref } from '@/api/prefs';
import { first } from '@/api/sql';
import { AppText, IconButton } from '@/components/ui';
import { WrappedStory } from '@/components/insights/WrappedStory';
import { monthBounds, monthLabel } from '@/features/insights/compute';
import { wrappedToOffer } from '@/features/wrapped/wrapped';
import { makeStyles } from '@/theme';

export const WRAPPED_SEEN_PREF = 'wrapped.seen';

/** In the first week of a month, invites you to last month's Wrapped (until opened or dismissed). */
export function WrappedBanner({ now = new Date() }: { now?: Date }) {
  const styles = useStyles();
  const month = wrappedToOffer(now);
  const [seen, setSeen] = useState(() => getPref(WRAPPED_SEEN_PREF));
  const [open, setOpen] = useState(false);
  const hasData = useMemo(() => {
    if (!month) return false;
    const b = monthBounds(month);
    return !!first('SELECT 1 AS x FROM transactions WHERE timestamp >= ? AND timestamp < ? LIMIT 1', [b.start, b.end]);
  }, [month]);

  if (!month || (!hasData && !open) || (seen === month && !open)) return null;
  const markSeen = () => {
    setPref(WRAPPED_SEEN_PREF, month);
    setSeen(month);
  };
  const name = monthLabel(month).split(' ')[0];

  return (
    <>
      {seen !== month ? (
        <LinearGradient colors={['#4B2A7A', '#B2432A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
          <Pressable
            testID="wrapped-banner"
            accessibilityRole="button"
            accessibilityLabel={`Your ${name} wrapped is ready. Open`}
            onPress={() => {
              markSeen();
              setOpen(true);
            }}
            style={styles.open}
          >
            <AppText style={styles.emoji}>✨</AppText>
            <View style={styles.flex}>
              <AppText variant="heading" style={styles.white}>
                Your {name} wrapped is ready
              </AppText>
              <AppText variant="caption" style={styles.soft}>
                Your month in money, in 30 seconds.
              </AppText>
            </View>
          </Pressable>
          <IconButton icon="close" label="Dismiss wrapped" size={32} onPress={markSeen} />
        </LinearGradient>
      ) : null}
      <WrappedStory month={open ? month : null} onClose={() => setOpen(false)} />
    </>
  );
}

const useStyles = makeStyles(t => ({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    padding: t.spacing.lg,
    borderRadius: t.radius.xl,
  },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  emoji: { fontSize: 28, lineHeight: 34 },
  flex: { flex: 1 },
  white: { color: '#FFFFFF' },
  soft: { color: 'rgba(255,255,255,0.8)' },
}));
