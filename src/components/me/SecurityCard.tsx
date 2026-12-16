import React, { useState } from 'react';
import { View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { PIN_KEY } from '@/constants/auth';
import { AppText, Button, Card, TextField, useToast } from '@/components/ui';
import { makeStyles } from '@/theme';

export type PinChangeError = 'length' | 'mismatch' | 'incorrect';

export async function changePin(current: string, next: string, confirm: string): Promise<PinChangeError | null> {
  if ([current, next, confirm].some(p => !/^\d{4}$/.test(p))) return 'length';
  if (next !== confirm) return 'mismatch';
  const stored = await SecureStore.getItemAsync(PIN_KEY);
  if (!stored || stored !== current) return 'incorrect';
  await SecureStore.setItemAsync(PIN_KEY, next);
  return null;
}

const MESSAGES: Record<PinChangeError, string> = {
  length: 'Each PIN must be 4 digits',
  mismatch: "New PINs don't match",
  incorrect: 'Current PIN is incorrect',
};

export function SecurityCard() {
  const styles = useStyles();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<PinChangeError | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const result = await changePin(current, next, confirm);
    setBusy(false);
    setError(result);
    if (!result) {
      setCurrent('');
      setNext('');
      setConfirm('');
      toast.show({ message: 'PIN updated' });
    }
  };

  const pinProps = {
    keyboardType: 'number-pad' as const,
    secureTextEntry: true,
    maxLength: 4,
  };

  return (
    <Card>
      <View style={styles.body}>
        <AppText variant="heading">Change PIN</AppText>
        <TextField label="Current PIN" value={current} onChangeText={setCurrent} {...pinProps} />
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField label="New PIN" value={next} onChangeText={setNext} {...pinProps} />
          </View>
          <View style={styles.flex}>
            <TextField label="Confirm" value={confirm} onChangeText={setConfirm} {...pinProps} />
          </View>
        </View>
        {error ? (
          <AppText variant="caption" tone="danger" accessibilityRole="alert">
            {MESSAGES[error]}
          </AppText>
        ) : null}
        <Button label="Update PIN" size="sm" icon="lock-closed" loading={busy} onPress={submit} style={styles.button} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles(t => ({
  body: { gap: t.spacing.md },
  row: { flexDirection: 'row', gap: t.spacing.md },
  flex: { flex: 1 },
  button: { alignSelf: 'flex-start' },
}));
