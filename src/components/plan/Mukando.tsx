import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
import type { MukandoEntryRow, MukandoFrequency, MukandoGroupRow } from '@/api/db';
import { mukandoStatus, MukandoStatus, roundDate, validateMukando } from '@/api/mukando';
import { useMukandoStore } from '@/store/useMukandoStore';
import { useUserStore } from '@/store/useUserStore';
import { entryToCents } from '@/features/quick-add/amountEntry';
import { shortDate } from '@/utils/dates';
import { formatCurrency } from '@/utils/finance';

const money = (cents: number, c: 'USD' | 'ZiG') => formatCurrency(cents / 100, c);

/** Rotating savings groups: your rounds, and when the pot comes to you. */
export function Mukando() {
  const styles = useStyles();
  const groups = useMukandoStore(s => s.groups);
  const entries = useMukandoStore(s => s.entries);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [paying, setPaying] = useState<{ group: MukandoGroupRow; round: number } | null>(null);
  const [collecting, setCollecting] = useState<MukandoGroupRow | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const active = groups.filter(g => !g.archived);
  const hidden = groups.filter(g => g.archived);
  const now = Date.now();

  const card = (g: MukandoGroupRow) => (
    <GroupCard
      key={g.id}
      group={g}
      status={mukandoStatus(g, entries, now)}
      onOpen={() => setOpenId(g.id)}
      onPay={round => setPaying({ group: g, round })}
      onCollect={() => setCollecting(g)}
    />
  );

  return (
    <View style={styles.wrap}>
      <SectionHeader title="Mukando" action="+ New group" onAction={() => setCreating(true)} />
      {groups.length === 0 ? (
        <Card>
          <EmptyState
            icon="people-circle-outline"
            title="In a mukando?"
            message="Track every round you pay, see the day the pot comes to you, and get a nudge before each contribution."
            actionLabel="Add your group"
            onAction={() => setCreating(true)}
          />
        </Card>
      ) : (
        <>
          {active.map(card)}
          {hidden.length ? (
            <Button
              label={showHidden ? 'Hide finished groups' : `Finished groups (${hidden.length})`}
              variant="ghost"
              size="sm"
              onPress={() => setShowHidden(v => !v)}
            />
          ) : null}
          {showHidden ? hidden.map(card) : null}
        </>
      )}
      <NewGroupSheet visible={creating} onClose={() => setCreating(false)} />
      <PaySheet target={paying} onClose={() => setPaying(null)} />
      <PayoutSheet group={collecting} onClose={() => setCollecting(null)} />
      <GroupDetailSheet
        group={groups.find(g => g.id === openId) ?? null}
        entries={entries}
        onClose={() => setOpenId(null)}
      />
    </View>
  );
}

function statusLine(g: MukandoGroupRow, s: MukandoStatus): { text: string; tone: 'danger' | 'success' | 'muted' } {
  if (s.done) return { text: `All ${g.members} rounds paid · payout received`, tone: 'success' };
  if (s.behind.length) {
    const r = s.behind;
    return { text: r.length === 1 ? `Round ${r[0]} is unpaid` : `${r.length} rounds unpaid`, tone: 'danger' };
  }
  if (s.payoutDue) return { text: `Your turn! ${money(s.pot, g.currency)} pot`, tone: 'success' };
  if (s.nextToPay != null) return { text: `Round ${s.nextToPay} due ${shortDate(s.nextToPayDate!)}`, tone: 'muted' };
  return { text: s.received ? 'Payout received' : `Payout ${shortDate(s.payoutDate)}`, tone: 'muted' };
}

function GroupCard({
  group: g,
  status: s,
  onOpen,
  onPay,
  onCollect,
}: {
  group: MukandoGroupRow;
  status: MukandoStatus;
  onOpen: () => void;
  onPay: (round: number) => void;
  onCollect: () => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const hide = useUserStore(st => st.hideAmounts);
  const line = statusLine(g, s);
  const paid = new Set(s.paidRounds);
  const lineColor = line.tone === 'danger' ? t.colors.danger : line.tone === 'success' ? t.colors.success : t.colors.textMuted;
  return (
    <Card testID={`mukando-${g.id}`} style={g.archived ? styles.faded : undefined}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${g.name}. ${s.paidRounds.length} of ${g.members} rounds paid. ${line.text}. Open details`}
        onPress={onOpen}
        style={styles.cardBody}
      >
        <View style={styles.head}>
          <View style={styles.flex}>
            <AppText variant="heading" numberOfLines={1}>
              {g.name}
            </AppText>
            <AppText variant="caption" tone="muted">
              {money(g.contribution, g.currency)} {g.frequency} · {g.members} members · your turn: {g.my_turn}
            </AppText>
          </View>
          <View style={styles.pot}>
            <AppText variant="caption" tone="muted">
              Pot
            </AppText>
            <AmountText value={s.pot / 100} currency={g.currency} variant="heading" masked={hide} />
          </View>
        </View>
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length: g.members }, (_, i) => i + 1).map(k => {
            const mine = k === g.my_turn;
            const isPaid = paid.has(k);
            const late = !isPaid && k <= s.current;
            const color = mine ? t.colors.success : t.colors.primary;
            return (
              <View
                key={k}
                testID={`mukando-${g.id}-round-${k}${isPaid ? '-paid' : ''}`}
                style={[
                  styles.dot,
                  { borderColor: late ? t.colors.danger : withAlpha(color, 0.6) },
                  isPaid && { backgroundColor: color, borderColor: color },
                  k === s.current && styles.dotNow,
                ]}
              >
                {mine ? (
                  <Ionicons
                    name={s.received ? 'gift' : 'gift-outline'}
                    size={11}
                    color={isPaid ? t.colors.onPrimary : t.colors.success}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
        <AppText variant="caption" style={{ color: lineColor }} testID={`mukando-${g.id}-status`}>
          {line.text}
        </AppText>
      </Pressable>
      {!g.archived ? (
        <View style={styles.actions}>
          {s.payoutDue ? (
            <Button label="Got my payout" icon="gift-outline" size="sm" onPress={onCollect} />
          ) : null}
          {s.nextToPay != null ? (
            <Button
              label={`Pay round ${s.nextToPay}`}
              icon="arrow-up"
              size="sm"
              variant={s.payoutDue ? 'secondary' : 'primary'}
              onPress={() => onPay(s.nextToPay!)}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

function PaySheet({ target, onClose }: { target: { group: MukandoGroupRow; round: number } | null; onClose: () => void }) {
  const toast = useToast();
  const pay = useMukandoStore(s => s.pay);
  const [walletId, setWalletId] = useState<number | null>(null);
  useEffect(() => {
    if (target) setWalletId(walletsIn(target.group.currency)[0]?.id ?? null);
  }, [target]);
  if (!target) return null;
  const { group: g, round } = target;
  return (
    <Sheet
      visible
      title={`Pay round ${round}`}
      subtitle={`${g.name} · ${shortDate(roundDate(g, round))}`}
      onClose={onClose}
      footer={
        <Button
          label={`Pay ${money(g.contribution, g.currency)}`}
          size="lg"
          fullWidth
          onPress={() => {
            pay(g.id, round, walletId);
            toast.show({ message: `Round ${round} paid · ${g.name}` });
            onClose();
          }}
        />
      }
    >
      <WalletPicker
        label="Paid from"
        currency={g.currency}
        value={walletId}
        onChange={setWalletId}
        noneLabel="Already logged"
        testIDPrefix="mukando-wallet"
      />
    </Sheet>
  );
}

function PayoutSheet({ group, onClose }: { group: MukandoGroupRow | null; onClose: () => void }) {
  const toast = useToast();
  const receive = useMukandoStore(s => s.receive);
  const [walletId, setWalletId] = useState<number | null>(null);
  useEffect(() => {
    if (group) setWalletId(walletsIn(group.currency)[0]?.id ?? null);
  }, [group]);
  if (!group) return null;
  return (
    <AmountSheet
      visible
      title={`Your ${group.name} payout`}
      subtitle="Change the amount if your group took a cut or someone paid short."
      initial={{ cents: group.contribution * group.members, currency: group.currency }}
      defaultCurrency={group.currency}
      lockCurrency
      confirmLabel="Record payout"
      header={
        <WalletPicker
          label="Went into"
          currency={group.currency}
          value={walletId}
          onChange={setWalletId}
          noneLabel="Already logged"
          testIDPrefix="mukando-payout-wallet"
        />
      }
      onSubmit={({ cents }) => {
        receive(group.id, walletId, cents);
        toast.show({ message: `${money(cents, group.currency)} payout from ${group.name} 🎉` });
        onClose();
      }}
      onClose={onClose}
    />
  );
}

function GroupDetailSheet({
  group: g,
  entries,
  onClose,
}: {
  group: MukandoGroupRow | null;
  entries: MukandoEntryRow[];
  onClose: () => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const undo = useMukandoStore(s => s.undo);
  const archive = useMukandoStore(s => s.archive);
  const remove = useMukandoStore(s => s.remove);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => setConfirm(false), [g?.id]);
  if (!g) return null;
  const s = mukandoStatus(g, entries);
  const mine = entries.filter(e => e.group_id === g.id);
  const paidEntry = (k: number) => mine.find(e => e.kind === 'paid' && e.round === k);

  return (
    <Sheet
      visible
      testID="mukando-detail"
      title={g.name}
      subtitle={`You've paid ${money(s.paidTotal, g.currency)} of ${money(g.contribution * g.members, g.currency)}`}
      onClose={onClose}
      footer={
        <>
          <Button
            label={g.archived ? 'Show again' : 'Finish & hide'}
            variant="secondary"
            fullWidth
            onPress={() => {
              archive(g.id, !g.archived);
              onClose();
            }}
          />
          <Button
            label={confirm ? 'Tap again to delete' : 'Delete group'}
            variant="ghost"
            size="sm"
            onPress={() => {
              if (!confirm) return setConfirm(true);
              remove(g.id);
              toast.show({ message: `${g.name} deleted`, tone: 'info' });
              onClose();
            }}
          />
        </>
      }
    >
      {Array.from({ length: g.members }, (_, i) => i + 1).map(k => {
        const e = paidEntry(k);
        const yours = k === g.my_turn;
        return (
          <View key={k} style={styles.roundRow} testID={`mukando-schedule-${k}`}>
            <View
              style={[
                styles.roundBadge,
                { backgroundColor: e ? t.colors.primary : t.colors.surfaceRaised },
                k === s.current && { borderWidth: 2, borderColor: t.colors.primaryAlt },
              ]}
            >
              <AppText variant="caption" style={{ color: e ? t.colors.onPrimary : t.colors.text }}>
                {k}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="body">
                {shortDate(roundDate(g, k))}
                {yours ? ' · your payout' : ''}
              </AppText>
              <AppText variant="caption" tone={e ? 'success' : k <= s.current ? 'danger' : 'muted'}>
                {e ? `Paid ${shortDate(e.timestamp)}` : k <= s.current ? 'Not paid' : 'Upcoming'}
                {yours && s.received ? ` · received ${money(s.received.amount, g.currency)}` : ''}
              </AppText>
            </View>
            {e ? (
              <Button
                label="Undo"
                variant="ghost"
                size="sm"
                onPress={() => {
                  undo(e.id);
                  toast.show({ message: `Round ${k} payment removed`, tone: 'info' });
                }}
              />
            ) : null}
            {yours && s.received ? (
              <Button
                label="Undo payout"
                variant="ghost"
                size="sm"
                onPress={() => {
                  undo(s.received!.id);
                  toast.show({ message: 'Payout removed', tone: 'info' });
                }}
              />
            ) : null}
          </View>
        );
      })}
    </Sheet>
  );
}

const STARTS = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Next week' },
  { key: 'month', label: '1st of next month' },
] as const;
type StartKey = (typeof STARTS)[number]['key'];

export function startFromKey(key: StartKey, now = new Date()): number {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  if (key === 'today') return new Date(y, m, d, 12).getTime();
  if (key === 'week') return new Date(y, m, d + 7, 12).getTime();
  return new Date(y, m + 1, 1, 12).getTime();
}

function NewGroupSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const toast = useToast();
  const add = useMukandoStore(s => s.add);
  const primary = useUserStore(s => s.primaryCurrency);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'ZiG'>(primary);
  const [frequency, setFrequency] = useState<MukandoFrequency>('monthly');
  const [members, setMembers] = useState('');
  const [turn, setTurn] = useState('');
  const [start, setStart] = useState<StartKey>('today');
  const [error, setError] = useState<string>();

  const close = () => {
    setName('');
    setAmount('');
    setMembers('');
    setTurn('');
    setStart('today');
    setError(undefined);
    onClose();
  };

  const contribution = entryToCents(amount.replace(/,/g, '').trim());
  const n = parseInt(members, 10);
  const pot = contribution > 0 && n >= 2 ? contribution * n : 0;

  const save = () => {
    const g = {
      name,
      contribution,
      currency,
      frequency,
      members: n,
      myTurn: parseInt(turn, 10),
      startAt: startFromKey(start),
    };
    const problem = validateMukando(g);
    if (problem) return setError(problem);
    add(g);
    toast.show({ message: `${name.trim()} added · pot ${money(pot, currency)}` });
    close();
  };

  return (
    <Sheet
      visible={visible}
      title="New mukando group"
      onClose={close}
      footer={<Button label="Save group" size="lg" fullWidth onPress={save} />}
    >
      <TextField label="Group name" placeholder="e.g. Family mukando" value={name} onChangeText={setName} maxLength={40} />
      <SegmentedControl
        segments={[
          { value: 'USD', label: 'USD' },
          { value: 'ZiG', label: 'ZiG' },
        ]}
        value={currency}
        onChange={setCurrency}
      />
      <TextField label="Each member pays" placeholder="0.00" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <SegmentedControl
        testID="mukando-frequency"
        segments={[
          { value: 'weekly', label: 'Every week' },
          { value: 'monthly', label: 'Every month' },
        ]}
        value={frequency}
        onChange={setFrequency}
      />
      <View style={styles.pair}>
        <View style={styles.flex}>
          <TextField label="Members" placeholder="e.g. 6" keyboardType="number-pad" value={members} onChangeText={setMembers} maxLength={2} />
        </View>
        <View style={styles.flex}>
          <TextField label="Your turn" placeholder="e.g. 3" keyboardType="number-pad" value={turn} onChangeText={setTurn} maxLength={2} />
        </View>
      </View>
      <AppText variant="caption" tone="muted">
        First round
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {STARTS.map(s => (
          <Chip key={s.key} testID={`mukando-start-${s.key}`} label={s.label} selected={start === s.key} onPress={() => setStart(s.key)} />
        ))}
      </ScrollView>
      {pot > 0 ? (
        <AppText variant="body" tone="muted" testID="mukando-pot-preview">
          Pot each round: {money(pot, currency)}
        </AppText>
      ) : null}
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.lg },
  faded: { opacity: 0.6 },
  cardBody: { gap: t.spacing.md },
  head: { flexDirection: 'row', gap: t.spacing.md, alignItems: 'flex-start' },
  flex: { flex: 1 },
  pot: { alignItems: 'flex-end' },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotNow: { transform: [{ scale: 1.2 }] },
  actions: { flexDirection: 'row', gap: t.spacing.sm, marginTop: t.spacing.md, flexWrap: 'wrap' },
  roundRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  roundBadge: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pair: { flexDirection: 'row', gap: t.spacing.md },
  chips: { gap: 8 },
}));
