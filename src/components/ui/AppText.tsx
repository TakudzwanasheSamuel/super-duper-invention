import React from 'react';
import { Text, TextProps } from 'react-native';
import { useTheme } from '@/theme';
import type { TextVariant } from '@/theme/tokens';

export type TextTone =
  | 'default'
  | 'muted'
  | 'faint'
  | 'inverse'
  | 'primary'
  | 'success'
  | 'danger'
  | 'zig'
  | 'usd'
  | 'onPrimary';

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  tone?: TextTone;
  align?: 'left' | 'center' | 'right';
};

export function AppText({
  variant = 'body',
  tone = 'default',
  align,
  style,
  ...rest
}: AppTextProps) {
  const { type, colors } = useTheme();
  const color = {
    default: colors.text,
    muted: colors.textMuted,
    faint: colors.textFaint,
    inverse: colors.textInverse,
    primary: colors.primary,
    success: colors.success,
    danger: colors.danger,
    zig: colors.zig,
    usd: colors.usd,
    onPrimary: colors.onPrimary,
  }[tone];

  return (
    <Text
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[type[variant], { color }, align && { textAlign: align }, style]}
    />
  );
}
