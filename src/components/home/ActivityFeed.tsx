import React, { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { makeStyles, useTheme } from '@/theme';
import { AppText, Card, EmptyState, SectionHeader, useToast } from '@/components/ui';
import { TransactionItem } from './TransactionItem';
import { groupByDay } from '@/features/home/activity';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useUserStore } from '@/store/useUserStore';
import type { TransactionRow } from '@/api/db';

const LIMIT = 15;

export function ActivityFeed({ now }: { now?: Date }) {
  const t = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const toast = useToast();
  const transactions = useTransactionStore(s => s.transactions);
  const remove = useTransactionStore(s => s.deleteTransaction);
  const add = useTransactionStore(s => s.addTransaction);
  const categories = useCategoryStore(s => s.categories);
  const hide = useUserStore(s => s.hideAmounts);

  const byId = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);
  const sections = useMemo(() => groupByDay(transactions.slice(0, LIMIT), now), [transactions, now]);

  const del = (tx: TransactionRow) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    remove(tx.id);
    const { id: _id, ...rest } = tx;
    toast.show({
      message: 'Transaction deleted',
      tone: 'info',
      action: { label: 'Undo', onPress: () => add(rest) },
    });
  };

  return (
    <View style={styles.wrap}>
      <SectionHeader
        title="Recent activity"
        action={transactions.length ? 'See all' : undefined}
        onAction={() => router.push('/insights')}
      />
      {sections.length === 0 ? (
        <Card>
          <EmptyState
            icon="receipt-outline"
            title="Nothing logged yet"
            message="Tap the + below to log your first expense. It takes three taps."
            testID="activity-empty"
          />
        </Card>
      ) : (
        sections.map(section => (
          <View key={section.key} style={styles.section}>
            <AppText variant="overline" tone="faint" style={styles.dayTitle}>
              {section.title}
            </AppText>
            <View style={styles.group}>
              {section.items.map((tx, i) => (
                <View key={tx.id} style={i > 0 ? styles.divider : undefined}>
                  <ReanimatedSwipeable
                    friction={2}
                    rightThreshold={60}
                    overshootRight={false}
                    renderRightActions={() => (
                      <Pressable
                        testID={`delete-${tx.id}`}
                        accessibilityRole="button"
                        accessibilityLabel="Delete transaction"
                        onPress={() => del(tx)}
                        style={[styles.delete, { backgroundColor: t.colors.danger }]}
                      >
                        <Ionicons name="trash" size={20} color="#fff" />
                      </Pressable>
                    )}
                  >
                    <TransactionItem
                      tx={tx}
                      category={tx.category_id != null ? byId.get(tx.category_id) : undefined}
                      masked={hide}
                    />
                  </ReanimatedSwipeable>
                </View>
              ))}
            </View>
          </View>
        ))
      )}
      {sections.length > 0 ? (
        <AppText variant="caption" tone="faint" align="center">
          Swipe left on a transaction to delete it
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.md },
  section: { gap: t.spacing.sm },
  dayTitle: { marginLeft: t.spacing.xs },
  group: {
    borderRadius: t.radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.border },
  delete: { width: 80, alignItems: 'center', justifyContent: 'center' },
}));
