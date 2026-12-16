import React from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { makeStyles, useTheme } from '@/theme';
import { AppText, usePressScale } from '@/components/ui';

type IoniconName = keyof typeof Ionicons.glyphMap;

export const TAB_META: Record<string, { label: string; icon: IoniconName; iconActive: IoniconName }> = {
  index: { label: 'Home', icon: 'home-outline', iconActive: 'home' },
  plan: { label: 'Plan', icon: 'pie-chart-outline', iconActive: 'pie-chart' },
  insights: { label: 'Insights', icon: 'stats-chart-outline', iconActive: 'stats-chart' },
  me: { label: 'Me', icon: 'person-circle-outline', iconActive: 'person-circle' },
};

/**
 * Floating tab bar with a raised gradient "+" in the middle that opens
 * Quick Add from anywhere.
 */
export function TabBar({ state, navigation, onAdd }: BottomTabBarProps & { onAdd: () => void }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const routes = state.routes.filter(r => TAB_META[r.name]);
  const mid = Math.ceil(routes.length / 2);

  const renderTab = (route: (typeof routes)[number]) => {
    const index = state.routes.findIndex(r => r.key === route.key);
    const focused = state.index === index;
    return (
      <TabItem
        key={route.key}
        name={route.name}
        focused={focused}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            Haptics.selectionAsync();
            navigation.navigate(route.name, route.params);
          }
        }}
        onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
      />
    );
  };

  return (
    <View style={[styles.host, { paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {routes.slice(0, mid).map(renderTab)}
        <AddButton onPress={onAdd} />
        {routes.slice(mid).map(renderTab)}
      </View>
    </View>
  );
}

function TabItem({
  name,
  focused,
  onPress,
  onLongPress,
}: {
  name: string;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const meta = TAB_META[name];
  const dot = useAnimatedStyle(() => ({
    opacity: withSpring(focused ? 1 : 0),
    transform: [{ scale: withSpring(focused ? 1 : 0.2, t.motion.spring) }],
  }));
  const color = focused ? t.colors.primary : t.colors.textFaint;

  return (
    <Pressable
      testID={`tab-${name}`}
      accessibilityRole="tab"
      accessibilityLabel={meta.label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.tab}
    >
      <Ionicons name={focused ? meta.iconActive : meta.icon} size={22} color={color} />
      <AppText variant="caption" style={[styles.tabLabel, { color }]}>
        {meta.label}
      </AppText>
      <Animated.View style={[styles.dot, dot]} />
    </Pressable>
  );
}

function AddButton({ onPress }: { onPress: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const press = usePressScale(0.9);
  return (
    <Animated.View style={[styles.addWrap, press.style]}>
      <Pressable
        testID="tab-add"
        accessibilityRole="button"
        accessibilityLabel="Add transaction"
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onPress();
        }}
      >
        <LinearGradient
          colors={t.colors.gradientPrimary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.add}
        >
          <Ionicons name="add" size={30} color={t.colors.onPrimary} />
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles(t => ({
  host: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 68,
    borderRadius: t.radius.xxl,
    backgroundColor: t.isDark ? 'rgba(26,23,41,0.96)' : 'rgba(255,255,255,0.97)',
    borderWidth: 1,
    borderColor: t.colors.border,
    paddingHorizontal: 6,
    shadowColor: t.colors.shadow,
    shadowOpacity: t.isDark ? 0.5 : 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, height: '100%' },
  tabLabel: { fontSize: 11, lineHeight: 14 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: t.colors.primary, marginTop: 1 },
  addWrap: { marginHorizontal: 6, marginTop: -26 },
  add: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: t.colors.background,
    shadowColor: t.colors.primary,
    shadowOpacity: 0.55,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
}));
