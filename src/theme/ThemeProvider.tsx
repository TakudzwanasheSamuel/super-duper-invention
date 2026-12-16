import React, { createContext, useContext, useMemo } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { daylight, dusk, Palette } from './palette';
import { FontFamily, Motion, Radius, Spacing, Typography } from './tokens';
import { useUserStore } from '@/store/useUserStore';

export type ThemeMode = 'dark' | 'light' | 'system';

export type Theme = {
  mode: ThemeMode;
  scheme: 'dark' | 'light';
  isDark: boolean;
  colors: Palette;
  spacing: typeof Spacing;
  radius: typeof Radius;
  type: typeof Typography;
  font: typeof FontFamily;
  motion: typeof Motion;
};

export function buildTheme(mode: ThemeMode, system: 'dark' | 'light' | null | undefined): Theme {
  const scheme = mode === 'system' ? (system === 'light' ? 'light' : 'dark') : mode;
  return {
    mode,
    scheme,
    isDark: scheme === 'dark',
    colors: scheme === 'dark' ? dusk : daylight,
    spacing: Spacing,
    radius: Radius,
    type: Typography,
    font: FontFamily,
    motion: Motion,
  };
}

const ThemeContext = createContext<Theme>(buildTheme('dark', 'dark'));

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const mode = useUserStore(s => s.themeMode);
  const system = useColorScheme();
  const theme = useMemo(() => buildTheme(mode, system), [mode, system]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Theme-aware StyleSheet factory.
 *
 *   const useStyles = makeStyles(t => ({ card: { backgroundColor: t.colors.surface } }));
 *   const styles = useStyles();
 */
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(factory: (t: Theme) => T) {
  return function useStyles(): T {
    const theme = useTheme();
    return useMemo(() => StyleSheet.create(factory(theme)), [theme]);
  };
}
