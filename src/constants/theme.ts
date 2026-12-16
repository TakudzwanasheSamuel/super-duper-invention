/**
 * Legacy colour/font constants.
 *
 * New code should use `useTheme()` / `makeStyles()` from `@/theme`. These
 * values are kept so screens that have not been moved to the theme yet still
 * render in the Msasa Dusk palette with the bundled fonts.
 */
import { dusk } from '@/theme/palette';
import { FontFamily } from '@/theme/tokens';

export const Colors = {
  background: dusk.background,
  secondary: dusk.surface,
  accent: {
    gold: dusk.primary,
    blue: dusk.info,
    green: dusk.usd,
    orange: dusk.primaryAlt,
  },
};

export const Fonts = {
  heading: FontFamily.displaySemi,
  body: FontFamily.body,
  number: FontFamily.displayMedium,
};

export const FontSize = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
  '4xl': 36,
  '5xl': 48,
  '6xl': 60,
};
