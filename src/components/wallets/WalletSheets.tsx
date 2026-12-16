import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { makeStyles } from '@/theme';
import { AmountText, AppText, Button, Chip, SegmentedControl, Sheet, TextField, useToast } from '@/components/ui';
import { useWalletStore } from '@/store/useWalletStore';
import { useUserStore } from '@/store/useUserStore';
import { PAYMENT_METHOD_INFO, PAYMENT_METHODS, PaymentMethod } from '@/constants/paymentMethods';
import { defaultWalletName, WalletWithBalance } from '@/api/wallets';
import { entryToCents } from '@/features/quick-add/amountEntry';
import { formatCurrency } from '@/utils/finance';
import { WalletIcon } from './WalletIcon';

/** Accepts "-12.50" too: wallets can be overdrawn (e.g. a bank overdraft). */
export function parseBalance(v: string): number | null {
  const s = v.replace(/,/g, '').trim();
  if (!/^-?\d*\.?\d*$/.test(s) || s === '' || s === '-' || s === '.') return null;
  const neg = s.startsWith('-');
  const c = entryToCents(neg ? s.slice(1) : s);
  return neg ? -c : c;
}

export function WalletSheet({
  wallet,
  onClose,
  onMoveMoney,
}: {
  wallet: WalletWithBalance | null;
  onClose: () => void;
  onMoveMoney: (fromId: number) => void;
}) {
  const styles = useStyles();
  const toast = useToast();
  const { reconcile, renameWallet, setArchived } = useWalletStore();
  const hide = useUserStore(s => s.hideAmounts);
  const [actual, setActual] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const [confirmArchive, setConfirmArchive] = useState(false);

  useEffect(() => {
    setActual('');
    setName(wallet?.name ?? '');
    setError(undefined);
    setConfirmArchive(false);
  }, [wallet?.id, wallet?.name]);

  if (!wallet) return null;

  const fix = () => {
    const c = parseBalance(actual);
    if (c == null) return setError('Enter the amount that is really there');
    reconcile(wallet.id, c);
    toast.show({ message: `${wallet.name} set to ${formatCurrency(c / 100, wallet.currency)}` });
    onClose();
  };

  return (
    <Sheet
      visible
      title={wallet.name}
      subtitle={`${PAYMENT_METHOD_INFO[wallet.method].label} · ${wallet.currency}`}
      onClose={onClose}
      footer={
        <>
          <Button label="Move money" icon="swap-horizontal" fullWidth onPress={() => onMoveMoney(wallet.id)} />
          <Button
            label={confirmArchive ? 'Tap again to hide wallet' : 'Hide wallet'}
            variant="ghost"
            size="sm"
            onPress={() => {
              if (!confirmArchive) return setConfirmArchive(true);
              setArchived(wallet.id, true);
              toast.show({ message: `${wallet.name} hidden. Its money still counts.`, tone: 'info' });
              onClose();
            }}
          />
        </>
      }
    >
      <View style={styles.balance}>
        <WalletIcon method={wallet.method} size={44} />
        <View>
          <AppText variant="caption" tone="muted">
            Balance
          </AppText>
          <AmountText value={wallet.balance / 100} currency={wallet.currency} variant="display" masked={hide} testID="wallet-balance" />
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField
            testID="wallet-actual"
            label="What's really in it?"
            hint="We'll correct the balance. Your history stays as is."
            placeholder={(wallet.balance / 100).toFixed(2)}
            keyboardType="numbers-and-punctuation"
            value={actual}
            onChangeText={v => (setActual(v), setError(undefined))}
            error={error}
          />
        </View>
        <Button label="Fix" size="md" onPress={fix} style={styles.fix} />
      </View>

      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        onEndEditing={() => name.trim() && name.trim() !== wallet.name && renameWallet(wallet.id, name)}
        maxLength={30}
      />
    </Sheet>
  );
}

export function AddWalletSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const toast = useToast();
  const addWallet = useWalletStore(s => s.addWallet);
  const primary = useUserStore(s => s.primaryCurrency);
  const [method, setMethod] = useState<PaymentMethod>('ecocash');
  const [currency, setCurrency] = useState<'USD' | 'ZiG'>(primary);
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (visible) {
      setName('');
      setBalance('');
      setError(undefined);
    }
  }, [visible]);

  const save = () => {
    const c = balance.trim() ? parseBalance(balance) : 0;
    if (c == null) return setError('Enter a valid amount');
    const finalName = name.trim() || defaultWalletName(method, currency);
    addWallet({ name: finalName, method, currency, balanceCents: c });
    toast.show({ message: `${finalName} added` });
    onClose();
  };

  return (
    <Sheet visible={visible} title="New wallet" subtitle="Somewhere your money sits" onClose={onClose} footer={<Button label="Save wallet" size="lg" fullWidth onPress={save} />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {PAYMENT_METHODS.map(m => (
          <Chip
            key={m}
            testID={`new-wallet-${m}`}
            label={PAYMENT_METHOD_INFO[m].label}
            ionicon={PAYMENT_METHOD_INFO[m].icon}
            selected={method === m}
            onPress={() => setMethod(m)}
          />
        ))}
      </ScrollView>
      <SegmentedControl
        segments={[
          { value: 'USD', label: 'USD' },
          { value: 'ZiG', label: 'ZiG' },
        ]}
        value={currency}
        onChange={setCurrency}
      />
      <TextField label="Name" placeholder={defaultWalletName(method, currency)} value={name} onChangeText={setName} maxLength={30} />
      <TextField
        testID="new-wallet-balance"
        label="Current balance"
        placeholder="0.00"
        keyboardType="numbers-and-punctuation"
        value={balance}
        onChangeText={v => (setBalance(v), setError(undefined))}
        error={error}
      />
    </Sheet>
  );
}

const useStyles = makeStyles(t => ({
  balance: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  row: { flexDirection: 'row', gap: t.spacing.sm, alignItems: 'flex-start' },
  flex: { flex: 1 },
  fix: { marginTop: 22 },
  chips: { gap: 8 },
}));
