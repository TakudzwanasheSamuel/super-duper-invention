import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRateStore } from '@/store/useRateStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { AppText, Button, Card, TextField, useToast } from '@/components/ui';
import { makeStyles } from '@/theme';

export function parseRate(input: string): number | null {
  const n = Number(input.replace(/,/g, '').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function ExchangeRateCard() {
  const styles = useStyles();
  const toast = useToast();
  const { lastRate, updateRate, fetchLastRate, rateHistory } = useRateStore();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    fetchLastRate();
  }, [fetchLastRate]);

  const updatedAt = rateHistory.length ? rateHistory[rateHistory.length - 1].timestamp : null;

  const submit = () => {
    const rate = parseRate(input);
    if (!rate) {
      setError('Enter a rate above 0');
      return;
    }
    setError(undefined);
    updateRate(rate);
    // Keep balances in sync with the new rate.
    useTransactionStore.setState({ currentExchangeRate: rate });
    setInput('');
    toast.show({ message: `Rate set to ${rate.toFixed(2)} ZiG per USD` });
  };

  return (
    <Card variant="hero">
      <View style={styles.body}>
        <AppText variant="overline" tone="muted">
          USD → ZiG rate
        </AppText>
        <View style={styles.rateRow}>
          <AppText variant="display" tone="zig" testID="current-rate">
            {lastRate.toFixed(2)}
          </AppText>
          <AppText variant="caption" tone="muted">
            ZiG per $1
          </AppText>
        </View>
        {updatedAt ? (
          <AppText variant="caption" tone="faint">
            Updated {new Date(updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
          </AppText>
        ) : null}
        <View style={styles.inputRow}>
          <View style={styles.flex}>
            <TextField
              placeholder="New rate, e.g. 26.80"
              keyboardType="decimal-pad"
              value={input}
              onChangeText={v => {
                setInput(v);
                setError(undefined);
              }}
              error={error}
              accessibilityLabel="New exchange rate"
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          </View>
          <Button label="Update" size="md" onPress={submit} />
        </View>
      </View>
    </Card>
  );
}

const useStyles = makeStyles(t => ({
  body: { gap: t.spacing.sm },
  rateRow: { flexDirection: 'row', alignItems: 'baseline', gap: t.spacing.sm },
  inputRow: { flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.sm, marginTop: t.spacing.sm },
  flex: { flex: 1 },
}));
