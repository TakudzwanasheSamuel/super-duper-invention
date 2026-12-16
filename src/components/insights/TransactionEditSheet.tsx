import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles } from '@/theme';
import {
  AppText,
  Button,
  Chip,
  IconButton,
  SegmentedControl,
  TextField,
  useToast,
} from '@/components/ui';
import type { TransactionRow } from '@/api/db';
import { PAYMENT_METHOD_INFO, PAYMENT_METHODS } from '@/constants/paymentMethods';
import { entryToCents } from '@/features/quick-add/amountEntry';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useWalletStore } from '@/store/useWalletStore';
import { MONTHS_SHORT, timeOfDay, WEEKDAYS_SHORT } from '@/utils/dates';

/** Move a timestamp by whole days, keeping the time of day. */
export function shiftDays(ts: number, days: number) {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function TransactionEditSheet({ tx, onClose }: { tx: TransactionRow | null; onClose: () => void }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const categories = useCategoryStore(s => s.categories);
  const update = useTransactionStore(s => s.updateTransaction);
  const remove = useTransactionStore(s => s.deleteTransaction);
  const add = useTransactionStore(s => s.addTransaction);
  const wallets = useWalletStore(s => s.wallets);
  const [draft, setDraft] = useState<TransactionRow | null>(tx);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    setDraft(tx);
    setAmount(tx ? (tx.amount / 100).toFixed(2) : '');
    setError(undefined);
  }, [tx]);

  if (!draft) return null;
  const d = new Date(draft.timestamp);
  const isFuture = shiftDays(draft.timestamp, 1) > Date.now() + 864e5;

  const save = () => {
    const cents = entryToCents(amount.replace(/,/g, '').trim());
    if (cents <= 0) return setError('Enter an amount above 0');
    update({ ...draft, amount: cents, note: draft.note.trim() });
    toast.show({ message: 'Transaction updated' });
    onClose();
  };

  const del = () => {
    remove(draft.id);
    const { id: _id, ...rest } = tx!;
    toast.show({ message: 'Transaction deleted', tone: 'info', action: { label: 'Undo', onPress: () => add(rest) } });
    onClose();
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Dismiss" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.titleRow}>
            <AppText variant="title" style={styles.flex}>
              Edit transaction
            </AppText>
            <IconButton icon="close" label="Close" size={36} onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <SegmentedControl
              segments={[
                { value: 'expense', label: 'Expense' },
                { value: 'income', label: 'Income' },
              ]}
              value={draft.type}
              onChange={type =>
                setDraft({ ...draft, type, category_id: categories.find(c => c.type === type)?.id ?? null })
              }
            />
            <View style={styles.row}>
              <View style={styles.flex}>
                <TextField
                  label="Amount"
                  testID="edit-amount"
                  value={amount}
                  onChangeText={v => {
                    setAmount(v);
                    setError(undefined);
                  }}
                  keyboardType="decimal-pad"
                  error={error}
                />
              </View>
              <SegmentedControl
                segments={[
                  { value: 'USD', label: 'USD' },
                  { value: 'ZiG', label: 'ZiG' },
                ]}
                value={draft.currency}
                onChange={currency => setDraft({ ...draft, currency, wallet_id: null })}
                style={styles.currency}
              />
            </View>

            <AppText variant="caption" tone="muted">
              Category
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {categories
                .filter(c => c.type === draft.type)
                .map(c => (
                  <Chip
                    key={c.id}
                    label={c.name}
                    icon={c.icon_name}
                    selected={draft.category_id === c.id}
                    onPress={() => setDraft({ ...draft, category_id: c.id })}
                  />
                ))}
            </ScrollView>

            <AppText variant="caption" tone="muted">
              Wallet
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {wallets
                .filter(w => w.currency === draft.currency)
                .map(w => (
                  <Chip
                    key={`w${w.id}`}
                    testID={`edit-wallet-${w.id}`}
                    label={w.name}
                    ionicon={PAYMENT_METHOD_INFO[w.method].icon}
                    selected={draft.wallet_id === w.id}
                    onPress={() => setDraft({ ...draft, wallet_id: w.id, payment_method: w.method })}
                  />
                ))}
              {PAYMENT_METHODS.filter(m => !wallets.some(w => w.currency === draft.currency && w.method === m)).map(m => (
                <Chip
                  key={m}
                  testID={`edit-method-${m}`}
                  label={`＋ ${PAYMENT_METHOD_INFO[m].label}`}
                  ionicon={PAYMENT_METHOD_INFO[m].icon}
                  selected={draft.wallet_id == null && draft.payment_method === m}
                  onPress={() => setDraft({ ...draft, payment_method: m, wallet_id: null })}
                />
              ))}
            </ScrollView>

            <TextField
              label="Note"
              value={draft.note}
              onChangeText={note => setDraft({ ...draft, note })}
              placeholder="What was it for?"
              maxLength={80}
            />

            <AppText variant="caption" tone="muted">
              Date
            </AppText>
            <View style={styles.dateRow}>
              <IconButton
                icon="chevron-back"
                label="Previous day"
                size={40}
                onPress={() => setDraft({ ...draft, timestamp: shiftDays(draft.timestamp, -1) })}
              />
              <AppText variant="bodyStrong" style={styles.date} testID="edit-date">
                {WEEKDAYS_SHORT[d.getDay()]} {d.getDate()} {MONTHS_SHORT[d.getMonth()]} {d.getFullYear()} · {timeOfDay(d)}
              </AppText>
              <IconButton
                icon="chevron-forward"
                label="Next day"
                size={40}
                onPress={() => !isFuture && setDraft({ ...draft, timestamp: shiftDays(draft.timestamp, 1) })}
                style={isFuture ? styles.disabled : undefined}
              />
            </View>
          </ScrollView>
          <Button label="Save changes" size="lg" fullWidth onPress={save} />
          <Button label="Delete transaction" variant="danger" size="md" fullWidth icon="trash-outline" onPress={del} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles(t => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...({ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } as const), backgroundColor: t.colors.overlay },
  sheet: {
    maxHeight: '92%',
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: t.radius.xxl,
    borderTopRightRadius: t.radius.xxl,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: t.spacing.xl,
    gap: t.spacing.md,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  body: { gap: t.spacing.md, paddingBottom: t.spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: t.spacing.md },
  currency: { width: 130, marginBottom: 6 },
  flex: { flex: 1 },
  chips: { gap: 8 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  date: { flex: 1, textAlign: 'center' },
  disabled: { opacity: 0.35 },
}));
