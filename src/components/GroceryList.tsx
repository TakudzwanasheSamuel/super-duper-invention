import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText, Button, Chip, EmptyState, Sheet, TextField, useToast } from '@/components/ui';
import { useGroceryStore } from '@/store/useGroceryStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { useRateStore } from '@/store/useRateStore';
import { convertAmountCents, formatCurrency } from '@/utils/finance';
import { entryToCents } from '@/features/quick-add/amountEntry';
import type { GroceryItemRow } from '@/api/db';
import { basketTrend, changesByItem, cheapestStore, PriceChange, priceHistory, recentStores } from '@/api/prices';
import { WalletPicker, walletsIn } from '@/components/wallets/WalletPicker';
import { shortDate } from '@/utils/dates';

/**
 * Your usual monthly shop. Tick items into the basket, then log the basket
 * as one Groceries expense.
 */
export default function GroceryList() {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const items = useGroceryStore(s => s.groceryItems);
  const update = useGroceryStore(s => s.updateGroceryItem);
  const addItem = useGroceryStore(s => s.addGroceryItem);
  const reset = useGroceryStore(s => s.resetList);
  const finalize = useGroceryStore(s => s.finalizeShopping);
  const removeTx = useTransactionStore(s => s.deleteTransaction);
  const primary = useUserStore(s => s.primaryCurrency);
  const rate = useRateStore(s => s.lastRate) || 1;
  const pricesVersion = useGroceryStore(s => s.pricesVersion);
  const [editing, setEditing] = useState<GroceryItemRow | 'new' | null>(null);
  const [walletId, setWalletId] = useState<number | null>(null);
  const [store, setStore] = useState('');

  const checked = items.filter(i => i.is_checked);
  const basket = checked.reduce((a, i) => a + convertAmountCents(i.default_price, i.currency, primary, rate), 0);
  const changes = useMemo(() => changesByItem(), [pricesVersion, items]); // eslint-disable-line react-hooks/exhaustive-deps
  const trend = useMemo(
    () => basketTrend(items, (c, cur) => convertAmountCents(c, cur, primary, rate)),
    [items, pricesVersion, primary, rate], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const stores = useMemo(() => recentStores(), [pricesVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const shopping = checked.length > 0;

  useEffect(() => {
    if (shopping && walletId == null) setWalletId(walletsIn(primary)[0]?.id ?? null);
  }, [shopping, walletId, primary]);

  const toggle = (i: GroceryItemRow) => {
    Haptics.selectionAsync();
    update({ ...i, is_checked: !i.is_checked });
  };

  const logBasket = () => {
    const id = finalize({ walletId, store });
    if (id == null) return;
    setStore('');
    toast.show({
      message: `Logged ${formatCurrency(basket / 100, primary)} of groceries`,
      action: { label: 'Undo', onPress: () => removeTx(id) },
    });
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <AppText variant="caption" tone="muted">
          {checked.length}/{items.length} in basket
        </AppText>
        <Button label="Add item" icon="add" size="sm" variant="secondary" onPress={() => setEditing('new')} />
      </View>
      {trend && Math.abs(trend.pct) >= 0.005 ? (
        <AppText
          variant="caption"
          testID="basket-trend"
          style={{ color: trend.pct > 0 ? t.colors.danger : t.colors.success }}
        >
          {trend.pct > 0 ? '▲' : '▼'} Your list costs {Math.round(Math.abs(trend.pct) * 100)}% {trend.pct > 0 ? 'more' : 'less'} than on{' '}
          {shortDate(trend.since)}
        </AppText>
      ) : null}

      {items.length === 0 ? (
        <EmptyState icon="basket-outline" title="Build your usual shop" message="Mealie-meal, cooking oil, bread... add them once and tick them off each month." />
      ) : (
        items.map(i => (
          <View key={i.id} style={styles.row}>
            <Pressable
              testID={`grocery-${i.id}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: i.is_checked }}
              accessibilityLabel={i.name}
              onPress={() => toggle(i)}
              style={styles.check}
              hitSlop={8}
            >
              <View style={[styles.box, i.is_checked && { backgroundColor: t.colors.success, borderColor: t.colors.success }]}>
                {i.is_checked ? <Ionicons name="checkmark" size={16} color={t.colors.textInverse} /> : null}
              </View>
              <AppText
                variant="body"
                numberOfLines={1}
                style={[styles.flex, i.is_checked && { color: t.colors.textFaint, textDecorationLine: 'line-through' }]}
              >
                {i.name}
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${i.name}`}
              onPress={() => setEditing(i)}
              hitSlop={6}
              style={styles.price}
            >
              <AppText variant="number" tone="muted">
                {formatCurrency(i.default_price / 100, i.currency)}
              </AppText>
              <ChangeBadge change={changes.get(i.id)} testID={`price-change-${i.id}`} />
            </Pressable>
          </View>
        ))
      )}

      {checked.length > 0 ? (
        <View style={styles.footer}>
          <WalletPicker label="Paid from" currency={primary} value={walletId} onChange={setWalletId} testIDPrefix="basket-wallet" />
          <TextField label="Shop (optional)" placeholder="e.g. OK Mart" value={store} onChangeText={setStore} maxLength={30} />
          {stores.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {stores.map(st => (
                <Chip key={st} testID={`shop-${st}`} label={st} selected={store === st} onPress={() => setStore(store === st ? '' : st)} />
              ))}
            </ScrollView>
          ) : null}
          <Button
            testID="log-basket"
            label={`Log basket · ${formatCurrency(basket / 100, primary)}`}
            icon="cart"
            fullWidth
            onPress={logBasket}
          />
          <Button label="Untick all" variant="ghost" size="sm" onPress={reset} />
        </View>
      ) : null}

      <GroceryItemSheet item={editing} onClose={() => setEditing(null)} onCreate={addItem} />
    </View>
  );
}

function GroceryItemSheet({
  item,
  onClose,
  onCreate,
}: {
  item: GroceryItemRow | 'new' | null;
  onClose: () => void;
  onCreate: (i: Omit<GroceryItemRow, 'id' | 'is_checked'>) => void;
}) {
  const update = useGroceryStore(s => s.updateGroceryItem);
  const remove = useGroceryStore(s => s.deleteGroceryItem);
  const primary = useUserStore(s => s.primaryCurrency);
  const existing = item && item !== 'new' ? item : null;
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState<string>();
  const [lastKey, setLastKey] = useState<string | null>(null);

  // Reset the form whenever a different item is opened.
  const key = item === 'new' ? 'new' : existing ? String(existing.id) : null;
  if (key !== lastKey) {
    setLastKey(key);
    setName(existing?.name ?? '');
    setPrice(existing ? (existing.default_price / 100).toFixed(2) : '');
    setError(undefined);
  }

  const save = () => {
    if (!name.trim()) return setError('Enter an item name');
    const cents = entryToCents(price.replace(/,/g, '').trim());
    if (existing) update({ ...existing, name: name.trim(), default_price: cents });
    else onCreate({ name: name.trim(), default_price: cents, currency: primary });
    onClose();
  };

  return (
    <Sheet
      visible={item != null}
      title={existing ? 'Edit item' : 'New item'}
      onClose={onClose}
      footer={
        <>
          <Button label={existing ? 'Save' : 'Add to list'} size="lg" fullWidth onPress={save} />
          {existing ? (
            <Button
              label="Remove item"
              variant="danger"
              icon="trash-outline"
              fullWidth
              onPress={() => {
                remove(existing.id);
                onClose();
              }}
            />
          ) : null}
        </>
      }
    >
      <TextField label="Item" placeholder="e.g. Mealie-meal 10kg" value={name} onChangeText={setName} error={error} maxLength={40} />
      <TextField label={`Usual price (${existing?.currency ?? primary})`} placeholder="0.00" keyboardType="decimal-pad" value={price} onChangeText={setPrice} />
      {existing ? <PriceHistory item={existing} /> : null}
    </Sheet>
  );
}

function ChangeBadge({ change, testID }: { change?: PriceChange; testID?: string }) {
  const t = useTheme();
  if (!change || Math.abs(change.pct) < 0.005) return null;
  const up = change.pct > 0;
  return (
    <AppText
      variant="caption"
      testID={testID}
      accessibilityLabel={`${up ? 'Up' : 'Down'} ${Math.round(Math.abs(change.pct) * 100)} percent`}
      style={{ color: up ? t.colors.danger : t.colors.success }}
    >
      {up ? '▲' : '▼'} {Math.round(Math.abs(change.pct) * 100)}%
    </AppText>
  );
}

function PriceHistory({ item }: { item: GroceryItemRow }) {
  const styles = useStyles();
  const version = useGroceryStore(s => s.pricesVersion);
  const history = useMemo(() => priceHistory(item.id), [item.id, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const cheapest = cheapestStore(history, item.currency);
  if (history.length < 2 && !cheapest) return null;
  return (
    <View style={styles.history} testID="price-history">
      <AppText variant="heading">Price history</AppText>
      {cheapest ? (
        <AppText variant="body" tone="success" testID="cheapest-shop">
          Cheapest at {cheapest.store}: {formatCurrency(cheapest.price / 100, item.currency)} (vs{' '}
          {formatCurrency(cheapest.dearest.price / 100, item.currency)} at {cheapest.dearest.store})
        </AppText>
      ) : null}
      {history.map(p => (
        <View key={p.id} style={styles.historyRow}>
          <AppText variant="body" tone="muted">
            {shortDate(p.recorded_at)} {new Date(p.recorded_at).getFullYear()}
            {p.store ? ` · ${p.store}` : ''}
          </AppText>
          <AppText variant="number">{formatCurrency(p.price / 100, p.currency)}</AppText>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: t.spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, paddingVertical: 6 },
  check: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  box: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: t.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  footer: { gap: t.spacing.sm, marginTop: t.spacing.sm },
  price: { alignItems: 'flex-end' },
  history: { gap: t.spacing.sm, marginTop: t.spacing.md },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between' },
  chips: { gap: 8 },
}));
