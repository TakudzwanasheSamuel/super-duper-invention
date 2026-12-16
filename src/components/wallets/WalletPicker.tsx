import React from 'react';
import { ScrollView } from 'react-native';
import { AppText, Chip } from '@/components/ui';
import { makeStyles } from '@/theme';
import { PAYMENT_METHOD_INFO } from '@/constants/paymentMethods';
import { useWalletStore } from '@/store/useWalletStore';

/** Wallets used most, first, in one currency (for picking where money came from or went). */
export function walletsIn(currency: 'USD' | 'ZiG') {
  return useWalletStore.getState().wallets.filter(w => w.currency === currency);
}

/**
 * A row of wallet chips in one currency. With `noneLabel`, offers an extra
 * chip for "no money moved" (value null).
 */
export function WalletPicker({
  label,
  currency,
  value,
  onChange,
  noneLabel,
  testIDPrefix = 'wallet-pick',
}: {
  label: string;
  currency: 'USD' | 'ZiG';
  value: number | null;
  onChange: (id: number | null) => void;
  noneLabel?: string;
  testIDPrefix?: string;
}) {
  const styles = useStyles();
  const wallets = useWalletStore(s => s.wallets).filter(w => w.currency === currency);
  if (!wallets.length && !noneLabel) return null;
  return (
    <>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {wallets.map(w => (
          <Chip
            key={w.id}
            testID={`${testIDPrefix}-${w.id}`}
            label={w.name}
            ionicon={PAYMENT_METHOD_INFO[w.method].icon}
            selected={value === w.id}
            onPress={() => onChange(w.id)}
          />
        ))}
        {noneLabel ? (
          <Chip
            testID={`${testIDPrefix}-none`}
            label={noneLabel}
            ionicon="remove-circle-outline"
            selected={value == null}
            onPress={() => onChange(null)}
          />
        ) : null}
      </ScrollView>
    </>
  );
}

const useStyles = makeStyles(() => ({ chips: { gap: 8 } }));
