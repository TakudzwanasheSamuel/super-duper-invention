/**
 * "Msasa Dusk" palette.
 *
 * Named after the msasa trees that flush red-amber across Zimbabwe every
 * spring: a deep ink-violet night sky with a warm coral → amber accent.
 *
 * Currency colours carry meaning: ZiG is gold-backed, so it is gold; USD is
 * the familiar greenback mint. Use them for currency badges and per-currency
 * figures, never for "good"/"bad" — that is what success/danger are for.
 */
export type Palette = {
  background: string;
  surface: string;
  surfaceRaised: string;
  surfaceSunken: string;
  border: string;
  borderStrong: string;

  text: string;
  textMuted: string;
  textFaint: string;
  textInverse: string;

  primary: string;
  primaryAlt: string;
  onPrimary: string;
  primarySoft: string;

  zig: string;
  zigSoft: string;
  usd: string;
  usdSoft: string;

  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  info: string;
  infoSoft: string;

  overlay: string;
  shadow: string;

  gradientPrimary: readonly [string, string, ...string[]];
  gradientHero: readonly [string, string, ...string[]];
  chart: readonly string[];
};

/**
 * Categorical chart hues in fixed order (never cycled past 6 — the tail folds
 * into a neutral "Other"). Order and lightness were validated for colour-blind
 * separation, normal-vision distance and ≥3:1 contrast on each surface.
 */
const CHART = ['#F96645', '#A185F3', '#D58D01', '#1CB77D', '#599DF2', '#E867AB'] as const;

export const dusk: Palette = {
  background: '#0F0D1A',
  surface: '#1A1729',
  surfaceRaised: '#242036',
  surfaceSunken: '#0A0912',
  border: '#2E2944',
  borderStrong: '#3D3758',

  text: '#F5F2FF',
  textMuted: '#A9A3C2',
  textFaint: '#6F6990',
  textInverse: '#140F1F',

  primary: '#FF6B4A',
  primaryAlt: '#FFB547',
  onPrimary: '#1A0E08',
  primarySoft: 'rgba(255,107,74,0.14)',

  zig: '#F5C451',
  zigSoft: 'rgba(245,196,81,0.14)',
  usd: '#5BE3A6',
  usdSoft: 'rgba(91,227,166,0.14)',

  success: '#4ADE80',
  successSoft: 'rgba(74,222,128,0.14)',
  danger: '#FF5C7A',
  dangerSoft: 'rgba(255,92,122,0.14)',
  warning: '#FFB547',
  info: '#A78BFA',
  infoSoft: 'rgba(167,139,250,0.16)',

  overlay: 'rgba(8,6,16,0.64)',
  shadow: '#000000',

  gradientPrimary: ['#FF6B4A', '#FF8F45', '#FFB547'],
  gradientHero: ['#33204F', '#1F1A33', '#1A1729'],
  chart: CHART,
};

export const daylight: Palette = {
  background: '#FBF7F2',
  surface: '#FFFFFF',
  surfaceRaised: '#F4EEE7',
  surfaceSunken: '#EFE8DF',
  border: '#E9E1D7',
  borderStrong: '#D9CFC3',

  text: '#1B1630',
  textMuted: '#625C78',
  textFaint: '#9A94AC',
  textInverse: '#FFFFFF',

  primary: '#EE5533',
  primaryAlt: '#F09A1A',
  onPrimary: '#1A0E08',
  primarySoft: 'rgba(238,85,51,0.10)',

  zig: '#B7860F',
  zigSoft: 'rgba(183,134,15,0.12)',
  usd: '#12A06A',
  usdSoft: 'rgba(18,160,106,0.10)',

  success: '#16A34A',
  successSoft: 'rgba(22,163,74,0.10)',
  danger: '#E23B5B',
  dangerSoft: 'rgba(226,59,91,0.10)',
  warning: '#D98A00',
  info: '#7C5CE0',
  infoSoft: 'rgba(124,92,224,0.10)',

  overlay: 'rgba(27,22,48,0.40)',
  shadow: '#3A2A1A',

  gradientPrimary: ['#FF6B4A', '#FF8F45', '#FFB547'],
  gradientHero: ['#FFE3D3', '#FFF1E2', '#FFFFFF'],
  chart: ['#E34A28', '#7C5CE0', '#BA7404', '#0E9F69', '#3A81F5', '#DB2777'],
};

/** `#RRGGBB` + alpha (0–1) → `rgba(...)`. Use for tints so content on top stays opaque. */
export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
