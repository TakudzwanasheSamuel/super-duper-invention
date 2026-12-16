import { TextStyle } from 'react-native';

/** Font family names as registered by `useFonts` in the root layout. */
export const FontFamily = {
  displayBold: 'SpaceGrotesk_700Bold',
  displaySemi: 'SpaceGrotesk_600SemiBold',
  displayMedium: 'SpaceGrotesk_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
} as const;

export const Spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  xxl: 28,
  pill: 999,
} as const;

export const Motion = {
  fast: 140,
  base: 220,
  slow: 380,
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
  springSoft: { damping: 22, stiffness: 140, mass: 1 },
} as const;

export type TextVariant =
  | 'hero'
  | 'display'
  | 'title'
  | 'heading'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'overline'
  | 'number';

const tabular: TextStyle['fontVariant'] = ['tabular-nums'];

export const Typography: Record<TextVariant, TextStyle> = {
  hero: { fontFamily: FontFamily.displayBold, fontSize: 44, lineHeight: 50, letterSpacing: -1.2, fontVariant: tabular },
  display: { fontFamily: FontFamily.displayBold, fontSize: 32, lineHeight: 38, letterSpacing: -0.6 },
  title: { fontFamily: FontFamily.displaySemi, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  heading: { fontFamily: FontFamily.displaySemi, fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: FontFamily.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: FontFamily.bodySemi, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: FontFamily.bodyMedium, fontSize: 13, lineHeight: 18 },
  overline: {
    fontFamily: FontFamily.bodySemi,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  number: { fontFamily: FontFamily.displayMedium, fontSize: 15, lineHeight: 20, fontVariant: tabular },
};
