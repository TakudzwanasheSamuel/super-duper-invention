import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { makeStyles } from '@/theme';
import { AppText, Button, Chip, IconButton, SegmentedControl, Sheet, TextField, useToast } from '@/components/ui';
import { WalletPicker, walletsIn } from '@/components/wallets/WalletPicker';
import { recentPeople } from '@/api/ious';
import { planSplit, SplitMode } from '@/features/split/split';
import { entryToCents } from '@/features/quick-add/amountEntry';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useIouStore } from '@/store/useIouStore';
import { useUserStore } from '@/store/useUserStore';
import { formatCurrency, isManagedCategoryName, isNonSpendCategoryName } from '@/utils/finance';

type Person = { person: string; entry: string };
const toCents = (v: string) => entryToCents(v.replace(/,/g, '').trim());

/** Split a bill you paid between you and other people. */
export function SplitBillSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const toast = useToast();
  const split = useIouStore(s => s.split);
  const primary = useUserStore(s => s.primaryCurrency);
  const categories = useCategoryStore(s => s.categories);
  const spendCats = useMemo(
    () => categories.filter(c => c.type === 'expense' && !isManagedCategoryName(c.name) && !isNonSpendCategoryName(c.name)),
    [categories],
  );
  const [what, setWhat] = useState('');
  const [total, setTotal] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'ZiG'>(primary);
  const [walletId, setWalletId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [mode, setMode] = useState<SplitMode>('even');
  const [people, setPeople] = useState<Person[]>([]);
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const recent = useMemo(() => (visible ? recentPeople(8) : []), [visible]);

  useEffect(() => {
    if (visible) setWalletId(walletsIn(currency)[0]?.id ?? null);
  }, [visible, currency]);

  const reset = () => {
    setWhat('');
    setTotal('');
    setCategoryId(null);
    setMode('even');
    setPeople([]);
    setName('');
    setError(undefined);
  };
  const close = () => (reset(), onClose());

  const addPerson = (p: string) => {
    const n = p.trim();
    if (!n || people.some(x => x.person.toLowerCase() === n.toLowerCase())) return;
    setPeople(ps => [...ps, { person: n, entry: '' }]);
    setName('');
  };

  const totalCents = toCents(total);
  const plan = planSplit(
    totalCents,
    people.map(p => ({ person: p.person, cents: toCents(p.entry) })),
    mode,
  );
  const money = (c: number) => formatCurrency(c / 100, currency);
  const evenShare = (i: number) => ('error' in plan ? 0 : plan.shares[i]?.cents ?? 0);

  const save = () => {
    if ('error' in plan) return setError(plan.error);
    if (walletId == null) return setError('Pick the wallet you paid with');
    split({
      total: totalCents,
      walletId,
      categoryId,
      note: what,
      people: people.map(p => ({ person: p.person, cents: toCents(p.entry) })),
      mode,
    });
    toast.show({
      message:
        plan.shares.length === 1
          ? `${plan.shares[0].person} owes you ${money(plan.shares[0].cents)}`
          : `${plan.shares.length} people owe you ${money(plan.owedToYou)}`,
    });
    close();
  };

  return (
    <Sheet
      visible={visible}
      title="Split a bill"
      subtitle="You paid. Your share counts as spending, the rest is owed to you."
      onClose={close}
      footer={
        <Button
          label={totalCents > 0 ? `Split ${money(totalCents)}` : 'Split bill'}
          size="lg"
          fullWidth
          onPress={save}
        />
      }
    >
      <TextField label="What for?" placeholder="e.g. Dinner at Chicken Inn" value={what} onChangeText={setWhat} maxLength={60} />
      <SegmentedControl
        segments={[
          { value: 'USD', label: 'USD' },
          { value: 'ZiG', label: 'ZiG' },
        ]}
        value={currency}
        onChange={setCurrency}
      />
      <TextField label="Total paid" placeholder="0.00" keyboardType="decimal-pad" value={total} onChangeText={setTotal} />
      <WalletPicker label="Paid from" currency={currency} value={walletId} onChange={setWalletId} testIDPrefix="split-wallet" />
      {spendCats.length ? (
        <>
          <AppText variant="caption" tone="muted">
            Category for your share
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {spendCats.map(c => (
              <Chip
                key={c.id}
                testID={`split-cat-${c.id}`}
                label={c.name}
                icon={c.icon_name ?? undefined}
                selected={categoryId === c.id}
                onPress={() => setCategoryId(categoryId === c.id ? null : c.id)}
              />
            ))}
          </ScrollView>
        </>
      ) : null}

      <AppText variant="heading">With</AppText>
      <View style={styles.addRow}>
        <View style={styles.flex}>
          <TextField
            label="Name"
            placeholder="Add a person"
            value={name}
            onChangeText={setName}
            onSubmitEditing={() => addPerson(name)}
            returnKeyType="done"
            maxLength={40}
          />
        </View>
        <Button label="Add person" icon="person-add" size="sm" variant="secondary" onPress={() => addPerson(name)} />
      </View>
      {recent.filter(r => !people.some(p => p.person.toLowerCase() === r.toLowerCase())).length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {recent
            .filter(r => !people.some(p => p.person.toLowerCase() === r.toLowerCase()))
            .map(r => (
              <Chip key={r} testID={`split-recent-${r}`} label={`+ ${r}`} onPress={() => addPerson(r)} />
            ))}
        </ScrollView>
      ) : null}

      {people.length ? (
        <>
          <SegmentedControl
            testID="split-mode"
            segments={[
              { value: 'even', label: 'Split evenly' },
              { value: 'custom', label: 'Custom amounts' },
            ]}
            value={mode}
            onChange={setMode}
          />
          {people.map((p, i) => (
            <View key={p.person} style={styles.personRow} testID={`split-person-${p.person}`}>
              <AppText variant="body" style={styles.flex} numberOfLines={1}>
                {p.person}
              </AppText>
              {mode === 'even' ? (
                <AppText variant="number">{money(evenShare(i))}</AppText>
              ) : (
                <View style={styles.amount}>
                  <TextField
                    label={`${p.person}'s share`}
                    placeholder="0.00"
                    keyboardType="decimal-pad"
                    value={p.entry}
                    onChangeText={v => setPeople(ps => ps.map(x => (x.person === p.person ? { ...x, entry: v } : x)))}
                  />
                </View>
              )}
              <IconButton
                icon="close"
                label={`Remove ${p.person}`}
                size={32}
                onPress={() => setPeople(ps => ps.filter(x => x.person !== p.person))}
              />
            </View>
          ))}
          <View style={styles.summary} testID="split-summary">
            <AppText variant="body" tone="muted">
              {'error' in plan ? plan.error : `Your share ${money(plan.mine)} · owed to you ${money(plan.owedToYou)}`}
            </AppText>
          </View>
        </>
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
  chips: { gap: 8 },
  flex: { flex: 1 },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: t.spacing.sm },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  amount: { width: 130 },
  summary: { paddingVertical: t.spacing.sm },
}));
