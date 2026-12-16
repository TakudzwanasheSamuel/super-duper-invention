import React from 'react';
import { StyleProp, Text, TextStyle } from 'react-native';
import { useTheme } from '@/theme';
import type { TextVariant } from '@/theme/tokens';

type Currency = 'USD' | 'ZiG';

export type AmountTextProps = {
  /** Value in whole units (e.g. 12.5 = $12.50). */
  value: number;
  currency: Currency;
  variant?: Extract<TextVariant, 'hero' | 'display' | 'title' | 'heading' | 'number'>;
  /** 'auto' colours income green and leaves spend neutral. */
  tone?: 'auto' | 'default' | 'muted' | 'currency' | 'danger' | 'success';
  showSign?: boolean;
  /** Hide figures (privacy mode). */
  masked?: boolean;
  style?: StyleProp<TextStyle>;
  testID?: string;
};

const GROUP = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function splitAmount(value: number) {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  const whole = Math.floor(Math.round(abs * 100) / 100);
  const cents = Math.round((abs - whole) * 100);
  return {
    negative: safe < 0,
    positive: safe > 0,
    whole: GROUP.format(whole),
    cents: String(cents).padStart(2, '0'),
  };
}

export const currencySymbol = (c: Currency) => (c === 'USD' ? '$' : 'ZiG ');

/**
 * Money with typographic hierarchy: the whole number is big, the currency
 * symbol and cents are smaller and quieter. Uses tabular figures so values
 * don't jitter as they change.
 */
export function AmountText({
  value,
  currency,
  variant = 'number',
  tone = 'default',
  showSign = false,
  masked = false,
  style,
  testID,
}: AmountTextProps) {
  const { type, colors } = useTheme();
  const base = type[variant];
  const size = base.fontSize ?? 15;
  const minor = Math.max(11, Math.round(size * 0.55));
  const { negative, positive, whole, cents } = splitAmount(value);

  const color = (() => {
    switch (tone) {
      case 'auto':
        return positive && showSign ? colors.success : colors.text;
      case 'muted':
        return colors.textMuted;
      case 'currency':
        return currency === 'USD' ? colors.usd : colors.zig;
      case 'danger':
        return colors.danger;
      case 'success':
        return colors.success;
      default:
        return colors.text;
    }
  })();

  const sign = negative ? '−' : showSign && positive ? '+' : '';
  const label = `${negative ? 'minus ' : ''}${whole}.${cents} ${currency === 'USD' ? 'US dollars' : 'ZiG'}`;

  return (
    <Text
      testID={testID}
      accessibilityLabel={masked ? 'Amount hidden' : label}
      maxFontSizeMultiplier={1.4}
      style={[base, { color, fontVariant: ['tabular-nums'] }, style]}
    >
      {masked ? (
        '••••'
      ) : (
        <>
          <Text style={{ fontSize: minor }}>
            {sign}
            {currencySymbol(currency)}
          </Text>
          {whole}
          <Text style={{ fontSize: minor, color: tone === 'default' ? colors.textMuted : color }}>
            .{cents}
          </Text>
        </>
      )}
    </Text>
  );
}
