import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, withAlpha } from '@/theme';
import { PAYMENT_METHOD_INFO, PAYMENT_METHODS, PaymentMethod } from '@/constants/paymentMethods';

/** Stable colour per payment method, from the validated chart palette. */
export function methodColor(method: PaymentMethod, chart: readonly string[]) {
  return chart[PAYMENT_METHODS.indexOf(method) % chart.length];
}

export function WalletIcon({ method, size = 36 }: { method: PaymentMethod; size?: number }) {
  const t = useTheme();
  const color = methodColor(method, t.colors.chart);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 3,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: withAlpha(color, 0.16),
      }}
    >
      <Ionicons name={PAYMENT_METHOD_INFO[method].icon} size={size * 0.5} color={color} />
    </View>
  );
}
