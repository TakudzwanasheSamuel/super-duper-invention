import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AppText, Button, Chip, EmptyState, SegmentedControl, Sheet, TextField, useToast } from '@/components/ui';
import { useSubscriptionStore } from '@/store/useSubscriptionStore';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useUserStore } from '@/store/useUserStore';
import { useWalletStore } from '@/store/useWalletStore';
import { formatCurrency } from '@/utils/finance';
import { entryToCents } from '@/features/quick-add/amountEntry';
import {
  billingDateThisMonth,
  daysUntilBilling,
  monthKeyOf,
  recurringStatus,
  RecurringStatus,
  statusLabel,
  validateSubscription,
} from '@/features/plan/subscriptions';
import { PAYMENT_METHOD_INFO } from '@/constants/paymentMethods';
import type { SubscriptionRow } from '@/api/db';

type Currency = 'USD' | 'ZiG';

const urgency = (s: RecurringStatus) => (s.kind === 'overdue' ? 0 : s.kind === 'due' ? 1 : s.kind === 'upcoming' ? 2 + s.days : 100);

/** Recurring bills (DStv, rent, data) and income (salary), sorted by what needs attention. */
export default function SubscriptionManager() {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const subscriptions = useSubscriptionStore(s => s.subscriptions);
  const burn = useSubscriptionStore(s => s.getMonthlyDigitalBurn)();
  const incoming = useSubscriptionStore(s => s.getMonthlyIncome)();
  const markPaid = useSubscriptionStore(s => s.markPaid);
  const unmarkPaid = useSubscriptionStore(s => s.unmarkPaid);
  const primary = useUserStore(s => s.primaryCurrency);
  const [adding, setAdding] = useState(false);
  const [viewingId, setViewingId] = useState<number | null>(null);

  const sorted = useMemo(
    () =>
      subscriptions
        .map(s => ({ s, status: recurringStatus(s) }))
        .sort((a, b) => urgency(a.status) - urgency(b.status)),
    [subscriptions],
  );

  const pay = (s: SubscriptionRow) => {
    const prev = s.last_paid_month ?? null;
    const txId = markPaid(s.id);
    const income = s.type === 'income';
    toast.show({
      message: `${income ? 'Received' : 'Paid'} ${s.service_name} · ${formatCurrency(s.amount / 100, s.currency)}`,
      action: { label: 'Undo', onPress: () => unmarkPaid(s.id, txId, prev) },
    });
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <View style={styles.totals}>
          <View>
            <AppText variant="overline" tone="muted">
              Bills / month
            </AppText>
            <AppText variant="title" testID="subs-burn">
              {formatCurrency(burn, primary)}
            </AppText>
          </View>
          {incoming > 0 ? (
            <View>
              <AppText variant="overline" tone="muted">
                Income
              </AppText>
              <AppText variant="title" tone="success" testID="subs-income">
                {formatCurrency(incoming, primary)}
              </AppText>
            </View>
          ) : null}
        </View>
        <Button label="Add" icon="add" size="sm" variant="secondary" onPress={() => setAdding(true)} />
      </View>

      {sorted.length === 0 ? (
        <EmptyState
          icon="repeat-outline"
          title="Nothing recurring yet"
          message="Add rent, DStv, data bundles or your salary. Mark them paid in one tap, or let them log themselves."
        />
      ) : (
        sorted.map(({ s, status }) => {
          const income = s.type === 'income';
          const attention = status.kind === 'overdue' || status.kind === 'due';
          const color = status.kind === 'paid' ? t.colors.success : attention ? t.colors.danger : t.colors.textFaint;
          return (
            <View key={s.id} style={styles.row}>
              <Pressable
                testID={`sub-${s.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${s.service_name}, ${formatCurrency(s.amount / 100, s.currency)}, ${statusLabel(status, income)}`}
                onPress={() => setViewingId(s.id)}
                style={styles.rowMain}
              >
                <View style={[styles.icon, { backgroundColor: income ? t.colors.successSoft : attention ? t.colors.dangerSoft : t.colors.infoSoft }]}>
                  <Ionicons name={income ? 'cash-outline' : 'repeat'} size={18} color={income ? t.colors.success : attention ? t.colors.danger : t.colors.info} />
                </View>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong" numberOfLines={1}>
                    {s.service_name}
                    {s.auto_log ? ' ⚡' : ''}
                  </AppText>
                  <AppText variant="caption" style={{ color }} testID={`sub-status-${s.id}`}>
                    {statusLabel(status, income)} · day {s.billing_day}
                  </AppText>
                </View>
                <AppText variant="number" tone={income ? 'success' : 'default'}>
                  {income ? '+' : ''}
                  {formatCurrency(s.amount / 100, s.currency)}
                </AppText>
              </Pressable>
              {status.kind !== 'paid' && (attention || status.days <= 3) ? (
                <Button
                  testID={`pay-${s.id}`}
                  label={income ? 'Got it' : 'Paid'}
                  size="sm"
                  variant={attention ? 'primary' : 'secondary'}
                  onPress={() => pay(s)}
                />
              ) : null}
            </View>
          );
        })
      )}

      <AddRecurringSheet visible={adding} onClose={() => setAdding(false)} />
      <RecurringDetailSheet id={viewingId} onClose={() => setViewingId(null)} onPay={pay} />
    </View>
  );
}

function RecurringDetailSheet({
  id,
  onClose,
  onPay,
}: {
  id: number | null;
  onClose: () => void;
  onPay: (s: SubscriptionRow) => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const sub = useSubscriptionStore(s => s.subscriptions.find(x => x.id === id));
  const remove = useSubscriptionStore(s => s.deleteSubscription);
  const update = useSubscriptionStore(s => s.updateSubscription);
  if (!sub) return null;
  const income = sub.type === 'income';
  const status = recurringStatus(sub);

  return (
    <Sheet
      visible
      title={sub.service_name}
      subtitle={`${formatCurrency(sub.amount / 100, sub.currency)} on day ${sub.billing_day} · ${statusLabel(status, income)}`}
      onClose={onClose}
      footer={
        <>
          {status.kind !== 'paid' ? (
            <Button
              label={income ? 'Mark received' : 'Mark paid'}
              icon="checkmark"
              fullWidth
              onPress={() => {
                onPay(sub);
                onClose();
              }}
            />
          ) : null}
          <Button
            label={income ? 'Remove income' : 'Remove bill'}
            variant="danger"
            icon="trash-outline"
            fullWidth
            onPress={() => {
              remove(sub.id);
              toast.show({ message: `${sub.service_name} removed`, tone: 'info' });
              onClose();
            }}
          />
        </>
      }
    >
      <View style={styles.switchRow}>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">Log automatically</AppText>
          <AppText variant="caption" tone="muted">
            On day {sub.billing_day}, log it for you when you open the app.
          </AppText>
        </View>
        <Switch
          testID="auto-log"
          accessibilityLabel="Log automatically"
          value={!!sub.auto_log}
          onValueChange={v => update(sub.id, { auto_log: v ? 1 : 0 })}
          trackColor={{ false: t.colors.borderStrong, true: t.colors.primary }}
          thumbColor="#FFFFFF"
        />
      </View>
      <AppText variant="caption" tone="faint">
        Next reminder in {daysUntilBilling(sub.billing_day)} days at 09:00 (installed app).
      </AppText>
    </Sheet>
  );
}

function AddRecurringSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const add = useSubscriptionStore(s => s.addSubscription);
  const categories = useCategoryStore(s => s.categories);
  const wallets = useWalletStore(s => s.wallets);
  const primary = useUserStore(s => s.primaryCurrency);
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('');
  const [currency, setCurrency] = useState<Currency>(primary);
  const [walletId, setWalletId] = useState<number | null>(null);
  const [auto, setAuto] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inCurrency = wallets.filter(w => w.currency === currency);

  const save = () => {
    const cents = entryToCents(amount.replace(/,/g, '').trim());
    const d = Number(day);
    const err = validateSubscription(name, cents, d);
    if (err) return setError(err);
    const category =
      type === 'income'
        ? categories.find(c => c.type === 'income')
        : categories.find(c => c.name === 'Subscriptions' && c.type === 'expense') ?? categories.find(c => c.type === 'expense');
    add({
      service_name: name.trim(),
      amount: cents,
      currency,
      billing_day: d,
      category_id: category?.id ?? null,
      type,
      wallet_id: walletId != null && inCurrency.some(w => w.id === walletId) ? walletId : null,
      auto_log: auto ? 1 : 0,
      // Added after this month's day has passed: assume it's already been paid,
      // rather than greeting you with "Overdue".
      last_paid_month: billingDateThisMonth(d).getDate() < new Date().getDate() ? monthKeyOf(new Date()) : null,
    });
    toast.show({ message: `${name.trim()} added` });
    setName('');
    setAmount('');
    setDay('');
    setAuto(false);
    setError(null);
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      title={type === 'income' ? 'New regular income' : 'New bill'}
      onClose={onClose}
      footer={<Button label={type === 'income' ? 'Add income' : 'Add bill'} size="lg" fullWidth onPress={save} />}
    >
      <SegmentedControl
        testID="recurring-type"
        segments={[
          { value: 'expense', label: 'Bill' },
          { value: 'income', label: 'Income', accent: t.colors.success },
        ]}
        value={type}
        onChange={setType}
      />
      <TextField
        label={type === 'income' ? 'Name' : 'Service'}
        placeholder={type === 'income' ? 'e.g. Salary' : 'e.g. DStv Compact'}
        value={name}
        onChangeText={setName}
        maxLength={40}
      />
      <SegmentedControl
        segments={[
          { value: 'USD', label: 'USD' },
          { value: 'ZiG', label: 'ZiG' },
        ]}
        value={currency}
        onChange={setCurrency}
      />
      <View style={styles.pair}>
        <View style={styles.flex}>
          <TextField label="Amount" placeholder="0.00" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
        </View>
        <View style={styles.flex}>
          <TextField label="Day of month" placeholder="1–31" keyboardType="number-pad" value={day} onChangeText={setDay} maxLength={2} />
        </View>
      </View>
      {inCurrency.length ? (
        <>
          <AppText variant="caption" tone="muted">
            {type === 'income' ? 'Paid into' : 'Paid from'}
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {inCurrency.map(w => (
              <Chip
                key={w.id}
                testID={`recurring-wallet-${w.id}`}
                label={w.name}
                ionicon={PAYMENT_METHOD_INFO[w.method].icon}
                selected={walletId === w.id}
                onPress={() => setWalletId(walletId === w.id ? null : w.id)}
              />
            ))}
          </ScrollView>
        </>
      ) : null}
      <View style={styles.switchRow}>
        <AppText variant="bodyStrong" style={styles.flex}>
          Log automatically each month
        </AppText>
        <Switch
          testID="new-auto-log"
          accessibilityLabel="Log automatically each month"
          value={auto}
          onValueChange={setAuto}
          trackColor={{ false: t.colors.borderStrong, true: t.colors.primary }}
          thumbColor="#FFFFFF"
        />
      </View>
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totals: { flexDirection: 'row', gap: t.spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, paddingVertical: 4 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: t.spacing.md },
  chips: { gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
}));
