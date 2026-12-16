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
import type { TransactionRow, TransferRow } from '@/api/db';
import { useWalletStore } from '@/store/useWalletStore';
import { transferFee } from '@/api/wallets';
import { TransferItem } from './TransferItem';

type FeedItem =
  | { kind: 'tx'; key: string; timestamp: number; tx: TransactionRow }
  | { kind: 'transfer'; key: string; timestamp: number; transfer: TransferRow };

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
  const transfers = useWalletStore(s => s.transfers);
  const allWallets = useWalletStore(s => s.wallets);
  const archived = useWalletStore(s => s.archived);
  const removeTransfer = useWalletStore(s => s.removeTransfer);
  const transferMoney = useWalletStore(s => s.transfer);
  const walletById = useMemo(() => new Map([...allWallets, ...archived].map(w => [w.id, w])), [allWallets, archived]);

  // Transactions and transfers on one timeline, newest first.
  const sections = useMemo(() => {
    const items: FeedItem[] = [
      ...transactions.map(tx => ({ kind: 'tx' as const, key: `t${tx.id}`, timestamp: tx.timestamp, tx })),
      ...transfers.map(tr => ({ kind: 'transfer' as const, key: `x${tr.id}`, timestamp: tr.timestamp, transfer: tr })),
    ]
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, LIMIT);
    return groupByDay(items, now);
  }, [transactions, transfers, now]);

  const delTransfer = (tr: TransferRow) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    const feeCents = transferFee(tr);
    removeTransfer(tr.id);
    toast.show({
      message: 'Transfer deleted',
      tone: 'info',
      action: {
        label: 'Undo',
        onPress: () =>
          transferMoney({
            from: tr.from_wallet,
            to: tr.to_wallet,
            amountFrom: tr.amount_from,
            amountTo: tr.amount_to,
            feeCents,
            note: tr.note,
            timestamp: tr.timestamp,
          }),
      },
    });
  };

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
        action={transactions.length || transfers.length ? 'See all' : undefined}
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
              {section.items.map((item, i) => (
                <View key={item.key} style={i > 0 ? styles.divider : undefined}>
                  <ReanimatedSwipeable
                    friction={2}
                    rightThreshold={60}
                    overshootRight={false}
                    renderRightActions={() => (
                      <Pressable
                        testID={item.kind === 'tx' ? `delete-${item.tx.id}` : `delete-transfer-${item.transfer.id}`}
                        accessibilityRole="button"
                        accessibilityLabel={item.kind === 'tx' ? 'Delete transaction' : 'Delete transfer'}
                        onPress={() => (item.kind === 'tx' ? del(item.tx) : delTransfer(item.transfer))}
                        style={[styles.delete, { backgroundColor: t.colors.danger }]}
                      >
                        <Ionicons name="trash" size={20} color="#fff" />
                      </Pressable>
                    )}
                  >
                    {item.kind === 'tx' ? (
                      <TransactionItem
                        tx={item.tx}
                        category={item.tx.category_id != null ? byId.get(item.tx.category_id) : undefined}
                        masked={hide}
                      />
                    ) : (
                      <TransferItem
                        transfer={item.transfer}
                        from={walletById.get(item.transfer.from_wallet)}
                        to={walletById.get(item.transfer.to_wallet)}
                        masked={hide}
                      />
                    )}
                  </ReanimatedSwipeable>
                </View>
              ))}
            </View>
          </View>
        ))
      )}
      {sections.length > 0 ? (
        <AppText variant="caption" tone="faint" align="center">
          Swipe left on an item to delete it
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
