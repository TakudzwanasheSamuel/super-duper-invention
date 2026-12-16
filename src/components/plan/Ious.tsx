import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { makeStyles, useTheme, withAlpha } from '@/theme';
import {
  AmountSheet,
  AmountText,
  AppText,
  Button,
  Card,
  Chip,
  EmptyState,
  SectionHeader,
  SegmentedControl,
  Sheet,
  TextField,
  useToast,
} from '@/components/ui';
import { WalletPicker, walletsIn } from '@/components/wallets/WalletPicker';
import { SplitBillSheet } from './SplitBillSheet';
import { dueLabel, Iou, iouTotals, listPayments, recentPeople } from '@/api/ious';
import type { IouDirection } from '@/api/db';
import { useIouStore } from '@/store/useIouStore';
import { useUserStore } from '@/store/useUserStore';
import { entryToCents } from '@/features/quick-add/amountEntry';
import { endOfMonthIn } from '@/features/budget/compute';
import { shortDate } from '@/utils/dates';
import { formatCurrency } from '@/utils/finance';

const money = (cents: number, c: 'USD' | 'ZiG') => formatCurrency(cents / 100, c);

/** Money you lent people and money you borrowed, until it's paid back. */
export function Ious() {
  const styles = useStyles();
  const ious = useIouStore(s => s.ious);
  const [creating, setCreating] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const open = ious.filter(i => i.settled_at == null);
  const settled = ious.filter(i => i.settled_at != null);

  return (
    <View style={styles.wrap}>
      <SectionHeader title="Lent & borrowed" action="+ New IOU" onAction={() => setCreating(true)} />
      <Card>
        {ious.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title="Who owes who?"
            message="Lent a friend $20 or borrowed for transport? Log it and get a nudge on the day it's due."
            actionLabel="Add an IOU"
            onAction={() => setCreating(true)}
          />
        ) : (
          <View style={styles.list}>
            <Totals ious={open} />
            {open.length === 0 ? (
              <AppText variant="body" tone="muted" align="center">
                All square. Nobody owes anybody. 🤝
              </AppText>
            ) : null}
            {open.map(i => (
              <IouRowView key={i.id} iou={i} onPress={() => setOpenId(i.id)} />
            ))}
            {settled.length ? (
              <Button
                label={showSettled ? 'Hide settled' : `Show settled (${settled.length})`}
                variant="ghost"
                size="sm"
                onPress={() => setShowSettled(v => !v)}
              />
            ) : null}
            {showSettled ? settled.map(i => <IouRowView key={i.id} iou={i} onPress={() => setOpenId(i.id)} />) : null}
          </View>
        )}
        <Button
          label="Split a bill"
          icon="people-outline"
          variant="secondary"
          size="sm"
          onPress={() => setSplitting(true)}
          style={styles.split}
        />
      </Card>
      <NewIouSheet visible={creating} onClose={() => setCreating(false)} />
      <SplitBillSheet visible={splitting} onClose={() => setSplitting(false)} />
      <IouDetailSheet iou={ious.find(i => i.id === openId) ?? null} onClose={() => setOpenId(null)} />
    </View>
  );
}

function Totals({ ious }: { ious: Iou[] }) {
  const styles = useStyles();
  const hide = useUserStore(s => s.hideAmounts);
  const primary = useUserStore(s => s.primaryCurrency);
  const t = iouTotals(ious);
  const lines = (v: { USD: number; ZiG: number }) => {
    const cs = (['USD', 'ZiG'] as const).filter(c => v[c] > 0);
    return cs.length ? cs : [primary];
  };
  return (
    <View style={styles.totals}>
      {(
        [
          ['Owed to you', t.owedToYou, 'success', 'iou-owed-to-you'],
          ['You owe', t.youOwe, 'danger', 'iou-you-owe'],
        ] as const
      ).map(([label, v, tone, id]) => (
        <View key={label} style={styles.total} testID={id}>
          <AppText variant="caption" tone="muted">
            {label}
          </AppText>
          {lines(v).map(c => (
            <AmountText
              key={c}
              value={v[c] / 100}
              currency={c}
              variant="title"
              tone={v[c] > 0 ? tone : 'muted'}
              masked={hide}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function IouRowView({ iou, onPress }: { iou: Iou; onPress: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const hide = useUserStore(s => s.hideAmounts);
  const lent = iou.direction === 'lent';
  const accent = lent ? t.colors.success : t.colors.danger;
  const due = iou.settled_at == null ? dueLabel(iou.due_at) : null;
  const status = iou.settled_at != null ? 'Settled' : lent ? 'Owes you' : 'You owe';
  return (
    <Pressable
      testID={`iou-${iou.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${iou.person}. ${status} ${hide ? '' : money(iou.remaining, iou.currency)}${due ? `. ${due.text}` : ''}. Open`}
      onPress={onPress}
      style={[styles.row, iou.settled_at != null && styles.settled]}
    >
      <View style={[styles.avatar, { backgroundColor: withAlpha(accent, 0.16) }]}>
        <AppText variant="heading" style={{ color: accent }}>
          {iou.person.trim().charAt(0).toUpperCase()}
        </AppText>
      </View>
      <View style={styles.flex}>
        <AppText variant="heading" numberOfLines={1}>
          {iou.person}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {status}
          {due ? (
            <AppText variant="caption" style={{ color: due.late ? t.colors.danger : t.colors.textMuted }}>
              {` · ${due.text}`}
            </AppText>
          ) : null}
        </AppText>
      </View>
      <AmountText
        value={(iou.settled_at != null ? iou.amount : iou.remaining) / 100}
        currency={iou.currency}
        variant="number"
        tone={iou.settled_at != null ? 'muted' : lent ? 'success' : 'danger'}
        masked={hide}
      />
    </Pressable>
  );
}

const DUE = [
  { key: 'none', label: 'No date' },
  { key: 'week', label: 'In a week' },
  { key: 'two', label: 'In 2 weeks' },
  { key: 'month', label: 'Month end' },
] as const;
type DueKey = (typeof DUE)[number]['key'];

export function dueFromKey(key: DueKey, now = new Date()): number | null {
  const inDays = (d: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 12).getTime();
  switch (key) {
    case 'none':
      return null;
    case 'week':
      return inDays(7);
    case 'two':
      return inDays(14);
    case 'month':
      return endOfMonthIn(0, now);
  }
}

function NewIouSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const toast = useToast();
  const add = useIouStore(s => s.add);
  const primary = useUserStore(s => s.primaryCurrency);
  const [direction, setDirection] = useState<IouDirection>('lent');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'ZiG'>(primary);
  const [walletId, setWalletId] = useState<number | null>(null);
  const [due, setDue] = useState<DueKey>('none');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const people = useMemo(() => (visible ? recentPeople() : []), [visible]);

  // Default to the most-used wallet in the chosen currency.
  useEffect(() => {
    if (visible) setWalletId(walletsIn(currency)[0]?.id ?? null);
  }, [visible, currency]);

  const reset = () => {
    setDirection('lent');
    setPerson('');
    setAmount('');
    setCurrency(primary);
    setDue('none');
    setNote('');
    setError(undefined);
  };
  const close = () => (reset(), onClose());

  const save = () => {
    const cents = entryToCents(amount.replace(/,/g, '').trim());
    if (!person.trim()) return setError('Who is it with?');
    if (cents <= 0) return setError('Enter an amount');
    add({ person, direction, amount: cents, currency, walletId, dueAt: dueFromKey(due), note });
    toast.show({
      message:
        direction === 'lent'
          ? `${person.trim()} owes you ${money(cents, currency)}`
          : `You owe ${person.trim()} ${money(cents, currency)}`,
    });
    close();
  };

  return (
    <Sheet
      visible={visible}
      title="New IOU"
      onClose={close}
      footer={<Button label="Save IOU" size="lg" fullWidth onPress={save} />}
    >
      <SegmentedControl
        testID="iou-direction"
        segments={[
          { value: 'lent', label: 'I lent' },
          { value: 'borrowed', label: 'I borrowed' },
        ]}
        value={direction}
        onChange={setDirection}
      />
      <TextField
        label={direction === 'lent' ? 'Who has it?' : 'Who from?'}
        placeholder="Name"
        value={person}
        onChangeText={setPerson}
        maxLength={40}
      />
      {people.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {people.map(p => (
            <Chip key={p} testID={`iou-person-${p}`} label={p} selected={person === p} onPress={() => setPerson(p)} />
          ))}
        </ScrollView>
      ) : null}
      <SegmentedControl
        segments={[
          { value: 'USD', label: 'USD' },
          { value: 'ZiG', label: 'ZiG' },
        ]}
        value={currency}
        onChange={setCurrency}
      />
      <TextField label="Amount" placeholder="0.00" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <WalletPicker
        label={direction === 'lent' ? 'Paid out of' : 'Went into'}
        currency={currency}
        value={walletId}
        onChange={setWalletId}
        noneLabel="No cash moved"
        testIDPrefix="iou-wallet"
      />
      <AppText variant="caption" tone="muted">
        Due back
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {DUE.map(d => (
          <Chip key={d.key} testID={`iou-due-${d.key}`} label={d.label} selected={due === d.key} onPress={() => setDue(d.key)} />
        ))}
      </ScrollView>
      <TextField label="Note (optional)" placeholder="e.g. Kombi fare" value={note} onChangeText={setNote} maxLength={80} />
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </Sheet>
  );
}

function IouDetailSheet({ iou, onClose }: { iou: Iou | null; onClose: () => void }) {
  const styles = useStyles();
  const toast = useToast();
  const pay = useIouStore(s => s.pay);
  const settle = useIouStore(s => s.settle);
  const reopen = useIouStore(s => s.reopen);
  const remove = useIouStore(s => s.remove);
  const [paying, setPaying] = useState(false);
  const [walletId, setWalletId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (iou) setWalletId(walletsIn(iou.currency)[0]?.id ?? null);
    setConfirm(false);
  }, [iou?.id, iou?.currency]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!iou) return null;
  const lent = iou.direction === 'lent';
  const isOpen = iou.settled_at == null;
  const payments = listPayments(iou.id);
  const due = isOpen ? dueLabel(iou.due_at) : null;

  if (paying) {
    return (
      <AmountSheet
        visible
        title={lent ? `${iou.person} paid you back` : `Pay back ${iou.person}`}
        subtitle={`${money(iou.remaining, iou.currency)} left`}
        initial={{ cents: iou.remaining, currency: iou.currency }}
        defaultCurrency={iou.currency}
        lockCurrency
        confirmLabel="Record payment"
        header={
          <WalletPicker
            label={lent ? 'Went into' : 'Paid out of'}
            currency={iou.currency}
            value={walletId}
            onChange={setWalletId}
            noneLabel="No cash moved"
            testIDPrefix="iou-pay-wallet"
          />
        }
        onSubmit={({ cents }) => {
          const paid = pay(iou.id, cents, walletId);
          setPaying(false);
          const done = paid >= iou.remaining;
          toast.show({
            message: done
              ? `All square with ${iou.person} 🤝`
              : `${money(paid, iou.currency)} recorded · ${money(iou.remaining - paid, iou.currency)} left`,
          });
          if (done) onClose();
        }}
        onClose={() => setPaying(false)}
      />
    );
  }

  return (
    <Sheet
      visible
      testID="iou-detail"
      title={iou.person}
      subtitle={
        isOpen
          ? `${lent ? 'Owes you' : 'You owe'} ${money(iou.remaining, iou.currency)} of ${money(iou.amount, iou.currency)}`
          : `Settled ${shortDate(iou.settled_at!)}`
      }
      onClose={onClose}
      footer={
        <>
          {isOpen ? (
            <>
              <Button
                label={lent ? 'They paid me back' : 'I paid them back'}
                icon="cash-outline"
                fullWidth
                onPress={() => setPaying(true)}
              />
              <Button
                label={lent ? 'Let it go (forgive)' : 'Mark settled'}
                variant="secondary"
                fullWidth
                onPress={() => {
                  settle(iou.id);
                  toast.show({ message: `Settled with ${iou.person}`, tone: 'info' });
                  onClose();
                }}
              />
            </>
          ) : iou.remaining > 0 ? (
            <Button label="Reopen" variant="secondary" fullWidth onPress={() => reopen(iou.id)} />
          ) : null}
          <Button
            label={confirm ? 'Tap again to delete' : 'Delete IOU'}
            variant="ghost"
            size="sm"
            onPress={() => {
              if (!confirm) return setConfirm(true);
              remove(iou.id);
              toast.show({ message: 'IOU deleted', tone: 'info' });
              onClose();
            }}
          />
        </>
      }
    >
      <View style={styles.detail}>
        <AmountText
          value={(isOpen ? iou.remaining : iou.amount) / 100}
          currency={iou.currency}
          variant="display"
          tone={isOpen ? (lent ? 'success' : 'danger') : 'muted'}
          testID="iou-remaining"
        />
        {due ? (
          <AppText variant="caption" tone={due.late ? 'danger' : 'muted'}>
            {due.text}
          </AppText>
        ) : null}
        {iou.note ? (
          <AppText variant="body" tone="muted" align="center">
            {iou.note}
          </AppText>
        ) : null}
      </View>
      <View style={styles.history}>
        <HistoryLine
          label={`${lent ? 'Lent' : 'Borrowed'} · ${shortDate(iou.created_at)}`}
          value={money(iou.amount, iou.currency)}
        />
        {payments.map(p => (
          <HistoryLine key={p.id} label={`Paid back · ${shortDate(p.timestamp)}`} value={`−${money(p.amount, iou.currency)}`} />
        ))}
      </View>
    </Sheet>
  );
}

function HistoryLine({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.historyLine}>
      <AppText variant="body" tone="muted">
        {label}
      </AppText>
      <AppText variant="number">{value}</AppText>
    </View>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.lg },
  list: { gap: t.spacing.md },
  split: { marginTop: t.spacing.md, alignSelf: 'center' },
  totals: { flexDirection: 'row', gap: t.spacing.md },
  total: {
    flex: 1,
    gap: 2,
    padding: t.spacing.md,
    borderRadius: t.radius.lg,
    backgroundColor: t.colors.surfaceRaised,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, paddingVertical: 4 },
  settled: { opacity: 0.6 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  chips: { gap: 8 },
  detail: { alignItems: 'center', gap: t.spacing.sm, paddingVertical: t.spacing.md },
  history: { gap: t.spacing.sm },
  historyLine: { flexDirection: 'row', justifyContent: 'space-between' },
}));
