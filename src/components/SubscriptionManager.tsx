import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AppText, Button, EmptyState, SegmentedControl, Sheet, TextField, useToast } from '@/components/ui';
import { useSubscriptionStore } from '@/store/useSubscriptionStore';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useUserStore } from '@/store/useUserStore';
import { formatCurrency } from '@/utils/finance';
import { entryToCents } from '@/features/quick-add/amountEntry';
import { daysUntilBilling, dueLabel, validateSubscription } from '@/features/plan/subscriptions';
import type { SubscriptionRow } from '@/api/db';

type Currency = 'USD' | 'ZiG';

/** Recurring bills (DStv, Netflix, data bundles, gym) sorted by what's due next. */
export default function SubscriptionManager() {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const subscriptions = useSubscriptionStore(s => s.subscriptions);
  const burn = useSubscriptionStore(s => s.getMonthlyDigitalBurn)();
  const remove = useSubscriptionStore(s => s.deleteSubscription);
  const primary = useUserStore(s => s.primaryCurrency);
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<SubscriptionRow | null>(null);

  const sorted = useMemo(
    () =>
      subscriptions
        .map(s => ({ s, days: daysUntilBilling(s.billing_day) }))
        .sort((a, b) => a.days - b.days),
    [subscriptions],
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <View>
          <AppText variant="overline" tone="muted">
            Monthly total
          </AppText>
          <AppText variant="title" testID="subs-burn">
            {formatCurrency(burn, primary)}
          </AppText>
        </View>
        <Button label="Add" icon="add" size="sm" variant="secondary" onPress={() => setAdding(true)} />
      </View>

      {sorted.length === 0 ? (
        <EmptyState icon="repeat-outline" title="No subscriptions" message="Add DStv, Netflix, data bundles or the gym, and get a reminder on billing day." />
      ) : (
        sorted.map(({ s, days }) => (
          <Pressable
            key={s.id}
            testID={`sub-${s.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${s.service_name}, ${formatCurrency(s.amount / 100, s.currency)}, ${dueLabel(days)}`}
            onPress={() => setViewing(s)}
            style={styles.row}
          >
            <View style={[styles.icon, { backgroundColor: days <= 3 ? t.colors.dangerSoft : t.colors.infoSoft }]}>
              <Ionicons name="repeat" size={18} color={days <= 3 ? t.colors.danger : t.colors.info} />
            </View>
            <View style={styles.flex}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {s.service_name}
              </AppText>
              <AppText variant="caption" style={{ color: days <= 3 ? t.colors.danger : t.colors.textFaint }}>
                {dueLabel(days)} · day {s.billing_day}
              </AppText>
            </View>
            <AppText variant="number">{formatCurrency(s.amount / 100, s.currency)}</AppText>
          </Pressable>
        ))
      )}

      <AddSubscriptionSheet visible={adding} onClose={() => setAdding(false)} />
      <Sheet
        visible={viewing != null}
        title={viewing?.service_name ?? ''}
        subtitle={viewing ? `${formatCurrency(viewing.amount / 100, viewing.currency)} on day ${viewing.billing_day} of each month` : ''}
        onClose={() => setViewing(null)}
        footer={
          <Button
            label="Remove subscription"
            variant="danger"
            icon="trash-outline"
            fullWidth
            onPress={() => {
              if (!viewing) return;
              remove(viewing.id);
              toast.show({ message: `${viewing.service_name} removed`, tone: 'info' });
              setViewing(null);
            }}
          />
        }
      >
        <AppText variant="body" tone="muted">
          You&apos;ll get a reminder at 9:00 on billing day (in the installed app).
        </AppText>
      </Sheet>
    </View>
  );
}

function AddSubscriptionSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const add = useSubscriptionStore(s => s.addSubscription);
  const categories = useCategoryStore(s => s.categories);
  const primary = useUserStore(s => s.primaryCurrency);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState('');
  const [currency, setCurrency] = useState<Currency>(primary);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const cents = entryToCents(amount.replace(/,/g, '').trim());
    const d = Number(day);
    const err = validateSubscription(name, cents, d);
    if (err) return setError(err);
    const category =
      categories.find(c => c.name === 'Subscriptions' && c.type === 'expense') ??
      categories.find(c => c.type === 'expense');
    add({ service_name: name.trim(), amount: cents, currency, billing_day: d, category_id: category?.id ?? null });
    toast.show({ message: `${name.trim()} added` });
    setName('');
    setAmount('');
    setDay('');
    setError(null);
    onClose();
  };

  return (
    <Sheet visible={visible} title="New subscription" onClose={onClose} footer={<Button label="Add subscription" size="lg" fullWidth onPress={save} />}>
      <TextField label="Service" placeholder="e.g. DStv Compact" value={name} onChangeText={setName} maxLength={40} />
      <SegmentedControl
        segments={[
          { value: 'USD', label: 'USD' },
          { value: 'ZiG', label: 'ZiG' },
        ]}
        value={currency}
        onChange={setCurrency}
      />
      <TextField label="Amount" placeholder="0.00" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
      <TextField label="Billing day" placeholder="1–31" keyboardType="number-pad" value={day} onChangeText={setDay} maxLength={2} />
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
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, paddingVertical: 4 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
}));
