import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { makeStyles } from '@/theme';
import { AppText, Button, Chip, Sheet, TextField, useToast } from '@/components/ui';
import { useWalletStore } from '@/store/useWalletStore';
import { useRateStore } from '@/store/useRateStore';
import { convertForTransfer, imtt } from '@/api/wallets';
import { PAYMENT_METHOD_INFO } from '@/constants/paymentMethods';
import { entryToCents } from '@/features/quick-add/amountEntry';
import { formatCurrency } from '@/utils/finance';

const cents = (v: string) => entryToCents(v.replace(/,/g, '').trim());
const toEntry = (c: number) => (c > 0 ? (c / 100).toFixed(2) : '');

/**
 * Move money between wallets: cash-outs, deposits, buying ZiG with USD.
 * Not counted as spending; an optional fee is.
 */
export function TransferSheet({
  visible,
  onClose,
  fromId,
}: {
  visible: boolean;
  onClose: () => void;
  fromId?: number | null;
}) {
  const styles = useStyles();
  const toast = useToast();
  const wallets = useWalletStore(s => s.wallets);
  const transfer = useWalletStore(s => s.transfer);
  const removeTransfer = useWalletStore(s => s.removeTransfer);
  const storedRate = useRateStore(s => s.lastRate) || 1;

  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [received, setReceived] = useState('');
  const [rate, setRate] = useState('');
  const [fee, setFee] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setFrom(fromId ?? wallets[0]?.id ?? null);
    setTo(null);
    setAmount('');
    setReceived('');
    setRate(String(storedRate));
    setFee('');
    setNote('');
    setError(null);
  }, [visible, fromId, wallets, storedRate]);

  const src = wallets.find(w => w.id === from);
  const dst = wallets.find(w => w.id === to);
  const cross = !!src && !!dst && src.currency !== dst.currency;
  const r = Number(rate) > 0 ? Number(rate) : storedRate;

  // Keep "they receive" in step with the amount unless the user edits it.
  const [receivedTouched, setReceivedTouched] = useState(false);
  useEffect(() => {
    if (!src || !dst || receivedTouched) return;
    setReceived(toEntry(convertForTransfer(cents(amount), src.currency, dst.currency, r)));
  }, [amount, src, dst, r, receivedTouched]);

  const electronic = !!src && src.method !== 'cash';
  const feeCents = cents(fee);
  const after = src ? src.balance - cents(amount) - feeCents : 0;
  const destOptions = useMemo(() => wallets.filter(w => w.id !== from), [wallets, from]);

  const save = () => {
    if (!src || !dst) return setError('Choose where the money goes');
    const amountFrom = cents(amount);
    if (amountFrom <= 0) return setError('Enter an amount above 0');
    const amountTo = cross ? cents(received) : amountFrom;
    if (amountTo <= 0) return setError('Enter what arrives in the other wallet');
    const id = transfer({ from: src.id, to: dst.id, amountFrom, amountTo, feeCents, note });
    toast.show({
      message: `Moved ${formatCurrency(amountFrom / 100, src.currency)} to ${dst.name}`,
      action: {
        label: 'Undo',
        onPress: () => removeTransfer(id),
      },
    });
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      title="Move money"
      subtitle="Between your wallets. Doesn't count as spending."
      onClose={onClose}
      footer={
        <Button
          testID="save-transfer"
          label={src && cents(amount) > 0 ? `Move ${formatCurrency(cents(amount) / 100, src.currency)}` : 'Move money'}
          size="lg"
          fullWidth
          onPress={save}
        />
      }
    >
      <AppText variant="caption" tone="muted">
        From
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {wallets.map(w => (
          <Chip
            key={w.id}
            testID={`from-${w.id}`}
            label={w.name}
            ionicon={PAYMENT_METHOD_INFO[w.method].icon}
            selected={from === w.id}
            onPress={() => {
              setFrom(w.id);
              if (to === w.id) setTo(null);
              setReceivedTouched(false);
            }}
          />
        ))}
      </ScrollView>
      <AppText variant="caption" tone="muted">
        To
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {destOptions.map(w => (
          <Chip
            key={w.id}
            testID={`to-${w.id}`}
            label={w.name}
            ionicon={PAYMENT_METHOD_INFO[w.method].icon}
            selected={to === w.id}
            onPress={() => {
              setTo(w.id);
              setReceivedTouched(false);
            }}
          />
        ))}
      </ScrollView>

      <TextField
        testID="transfer-amount"
        label={`Amount${src ? ` (${src.currency})` : ''}`}
        placeholder="0.00"
        keyboardType="decimal-pad"
        value={amount}
        onChangeText={v => (setAmount(v), setError(null))}
        hint={src ? `${src.name} will have ${formatCurrency(after / 100, src.currency)}` : undefined}
      />

      {cross && src && dst ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField
              testID="transfer-rate"
              label="Rate (ZiG per $1)"
              keyboardType="decimal-pad"
              value={rate}
              onChangeText={v => (setRate(v), setReceivedTouched(false))}
            />
          </View>
          <View style={styles.flex}>
            <TextField
              testID="transfer-received"
              label={`Arrives (${dst.currency})`}
              keyboardType="decimal-pad"
              value={received}
              onChangeText={v => (setReceived(v), setReceivedTouched(true))}
            />
          </View>
        </View>
      ) : null}

      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField
            testID="transfer-fee"
            label="Fee (optional)"
            placeholder="0.00"
            keyboardType="decimal-pad"
            value={fee}
            onChangeText={setFee}
            hint="Cash-out charges, bank fees. Counted as spending."
          />
        </View>
        {electronic && cents(amount) > 0 ? (
          <Chip
            testID="imtt"
            label={`IMTT 2% · ${formatCurrency(imtt(cents(amount)) / 100, src!.currency)}`}
            onPress={() => setFee(toEntry(imtt(cents(amount))))}
            style={styles.imtt}
          />
        ) : null}
      </View>

      <TextField label="Note (optional)" placeholder="e.g. Cash out at Spar" value={note} onChangeText={setNote} maxLength={60} />
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles(t => ({
  chips: { gap: 8 },
  row: { flexDirection: 'row', gap: t.spacing.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  imtt: { marginTop: 22 },
}));
