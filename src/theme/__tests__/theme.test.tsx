import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { buildTheme, daylight, dusk, ThemeProvider, useTheme, withAlpha } from '@/theme';
import { parseThemeMode, useUserStore } from '@/store/useUserStore';
import { getPref } from '@/api/prefs';
import { initDB } from '@/api/db';

/** WCAG relative-luminance contrast ratio for #RRGGBB colours. */
function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map(i => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

describe('buildTheme', () => {
  it('resolves explicit modes', () => {
    expect(buildTheme('dark', 'light').colors).toBe(dusk);
    expect(buildTheme('light', 'dark').colors).toBe(daylight);
  });

  it('follows the OS in system mode and defaults to dark', () => {
    expect(buildTheme('system', 'light').scheme).toBe('light');
    expect(buildTheme('system', 'dark').scheme).toBe('dark');
    expect(buildTheme('system', null).scheme).toBe('dark');
  });
});

describe.each([
  ['dusk', dusk],
  ['daylight', daylight],
])('%s palette accessibility', (_name, p) => {
  it('body text meets WCAG AA (4.5:1) on background and surfaces', () => {
    for (const bg of [p.background, p.surface, p.surfaceRaised]) {
      expect(contrast(p.text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.textMuted, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('text on the primary gradient meets AA', () => {
    for (const stop of p.gradientPrimary) {
      expect(contrast(p.onPrimary, stop)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('chart hues are distinct, six in fixed order, and ≥3:1 on the surface', () => {
    expect(p.chart).toHaveLength(6);
    expect(new Set(p.chart).size).toBe(6);
    for (const c of p.chart) expect(contrast(c, p.surface)).toBeGreaterThanOrEqual(3);
  });

  it('currency and status colours are legible as large text (3:1)', () => {
    for (const c of [p.zig, p.usd, p.success, p.danger, p.primary]) {
      expect(contrast(c, p.surface)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('ThemeProvider', () => {
  function Probe() {
    const t = useTheme();
    return <Text>{t.scheme}</Text>;
  }

  it('reflects the user store theme mode', () => {
    useUserStore.setState({ themeMode: 'light' });
    const { rerender } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText('light')).toBeTruthy();
    act(() => useUserStore.setState({ themeMode: 'dark' }));
    rerender(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText('dark')).toBeTruthy();
  });

  it('persists the chosen mode', () => {
    initDB();
    useUserStore.getState().setThemeMode('system');
    expect(getPref('themeMode')).toBe('system');
  });

  it('parses unknown stored values as dark', () => {
    expect(parseThemeMode('Hachi')).toBe('dark');
    expect(parseThemeMode(null)).toBe('dark');
    expect(parseThemeMode('light')).toBe('light');
  });
});

describe('withAlpha', () => {
  it('converts hex to rgba and clamps alpha', () => {
    expect(withAlpha('#FF6B4A', 0.5)).toBe('rgba(255,107,74,0.5)');
    expect(withAlpha('#000000', 2)).toBe('rgba(0,0,0,1)');
  });
});
