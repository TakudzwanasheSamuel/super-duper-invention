import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { makeStyles } from '@/theme';
import { AppText, Button, Chip, EmptyState, SectionHeader, TextField } from '@/components/ui';
import { TransactionItem } from '@/components/home/TransactionItem';
import { TransactionEditSheet } from './TransactionEditSheet';
import { searchTransactions } from '@/api/queries';
import type { TransactionRow } from '@/api/db';
import { groupByDay } from '@/features/home/activity';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { PAYMENT_METHOD_INFO, PAYMENT_METHODS, PaymentMethod } from '@/constants/paymentMethods';

const PAGE = 30;
type TypeFilter = 'all' | 'expense' | 'income';

export function TransactionsBrowser({
  range,
  categoryFilter,
  onClearCategory,
}: {
  range: { start: number; end: number };
  categoryFilter: { id: number | null; name: string } | null;
  onClearCategory: () => void;
}) {
  const styles = useStyles();
  const signal = useTransactionStore(s => s.transactions);
  const categories = useCategoryStore(s => s.categories);
  const hide = useUserStore(s => s.hideAmounts);
  const [search, setSearch] = useState('');
  const [type, setType] = useState<TypeFilter>('all');
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<TransactionRow | null>(null);

  useEffect(() => setLimit(PAGE), [search, type, method, categoryFilter, range.start]);

  const rows = useMemo(
    () =>
      searchTransactions({
        search,
        type: type === 'all' ? undefined : type,
        method: method ?? undefined,
        categoryId: categoryFilter ? categoryFilter.id : undefined,
        from: range.start,
        to: range.end,
        limit: limit + 1,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search, type, method, categoryFilter, range.start, range.end, limit, signal],
  );
  const hasMore = rows.length > limit;
  const sections = groupByDay(rows.slice(0, limit));
  const byId = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);

  return (
    <View style={styles.wrap}>
      <SectionHeader title="Transactions" />
      <TextField
        testID="tx-search"
        placeholder="Search notes or categories"
        value={search}
        onChangeText={setSearch}
        accessibilityLabel="Search transactions"
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {categoryFilter ? (
          <Chip testID="category-filter" label={`${categoryFilter.name} ✕`} selected onPress={onClearCategory} />
        ) : null}
        {(['all', 'expense', 'income'] as const).map(v => (
          <Chip
            key={v}
            testID={`type-${v}`}
            label={v === 'all' ? 'All' : v === 'expense' ? 'Spent' : 'Received'}
            selected={type === v}
            onPress={() => setType(v)}
          />
        ))}
        {PAYMENT_METHODS.map(m => (
          <Chip
            key={m}
            testID={`filter-${m}`}
            label={PAYMENT_METHOD_INFO[m].label}
            ionicon={PAYMENT_METHOD_INFO[m].icon}
            selected={method === m}
            onPress={() => setMethod(method === m ? null : m)}
          />
        ))}
      </ScrollView>

      {sections.length === 0 ? (
        <EmptyState icon="search-outline" title="No matches" message="Try another search or clear a filter." testID="tx-empty" />
      ) : (
        sections.map(s => (
          <View key={s.key} style={styles.section}>
            <AppText variant="overline" tone="faint" style={styles.day}>
              {s.title}
            </AppText>
            <View style={styles.group}>
              {s.items.map((tx, i) => (
                <View key={tx.id} style={i ? styles.divider : undefined}>
                  <TransactionItem
                    tx={tx}
                    category={tx.category_id != null ? byId.get(tx.category_id) : undefined}
                    masked={hide}
                    onPress={() => setEditing(tx)}
                  />
                </View>
              ))}
            </View>
          </View>
        ))
      )}
      {hasMore ? <Button label="Load more" variant="secondary" size="sm" onPress={() => setLimit(l => l + PAGE)} /> : null}
      <TransactionEditSheet tx={editing} onClose={() => setEditing(null)} />
    </View>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.md },
  chips: { gap: 8 },
  section: { gap: t.spacing.sm },
  day: { marginLeft: t.spacing.xs },
  group: {
    borderRadius: t.radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.border },
}));
