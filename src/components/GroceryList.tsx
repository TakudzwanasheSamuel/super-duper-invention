import React, { useState } from 'react';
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
import { PAYMENT_METHOD_INFO, PAYMENT_METHODS, PaymentMethod } from '@/constants/paymentMethods';
import type { GroceryItemRow } from '@/api/db';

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
  const [editing, setEditing] = useState<GroceryItemRow | 'new' | null>(null);
  const [method, setMethod] = useState<PaymentMethod>('cash');

  const checked = items.filter(i => i.is_checked);
  const basket = checked.reduce((a, i) => a + convertAmountCents(i.default_price, i.currency, primary, rate), 0);

  const toggle = (i: GroceryItemRow) => {
    Haptics.selectionAsync();
    update({ ...i, is_checked: !i.is_checked });
  };

  const logBasket = () => {
    const id = finalize({ method });
    if (id == null) return;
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
            <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${i.name}`} onPress={() => setEditing(i)} hitSlop={6}>
              <AppText variant="number" tone="muted">
                {formatCurrency(i.default_price / 100, i.currency)}
              </AppText>
            </Pressable>
          </View>
        ))
      )}

      {checked.length > 0 ? (
        <View style={styles.footer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {PAYMENT_METHODS.map(m => (
              <Chip
                key={m}
                label={PAYMENT_METHOD_INFO[m].label}
                ionicon={PAYMENT_METHOD_INFO[m].icon}
                selected={method === m}
                onPress={() => setMethod(m)}
              />
            ))}
          </ScrollView>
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
    </Sheet>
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
  chips: { gap: 8 },
}));
