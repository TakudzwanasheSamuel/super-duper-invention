import React from 'react';
import { RefreshControlProps, ScrollView, StyleProp, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from './AppText';

export type ScreenProps = {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  /** Element shown at the right of the header (e.g. an IconButton). */
  headerRight?: React.ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  testID?: string;
};

/** Standard screen shell: safe area, themed background, header, scroll. */
export function Screen({
  children,
  title,
  subtitle,
  headerRight,
  scroll = true,
  contentStyle,
  refreshControl,
  testID,
}: ScreenProps) {
  const t = useTheme();
  const styles = useStyles();

  const header =
    title || headerRight ? (
      <View style={styles.header}>
        <View style={styles.headerText}>
          {title ? (
            <AppText variant="display" accessibilityRole="header">
              {title}
            </AppText>
          ) : null}
          {subtitle ? (
            <AppText variant="body" tone="muted">
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {headerRight}
      </View>
    ) : null;

  return (
    <SafeAreaView testID={testID} edges={['top']} style={styles.safe}>
      <StatusBar style={t.isDark ? 'light' : 'dark'} />
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, contentStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
        >
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, contentStyle]}>
          {header}
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles(t => ({
  safe: { flex: 1, backgroundColor: t.colors.background },
  fill: { flex: 1 },
  content: { paddingHorizontal: t.spacing.xl, paddingBottom: 140, gap: t.spacing.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: t.spacing.lg,
    paddingBottom: t.spacing.xs,
  },
  headerText: { flex: 1, gap: 2 },
}));
