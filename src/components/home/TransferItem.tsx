import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from '@/components/ui';
import type { TransferRow, WalletRow } from '@/api/db';
import { formatCurrency } from '@/utils/finance';
import { timeOfDay } from '@/utils/dates';

/** A wallet-to-wallet move in the feed: neutral colour, never "spending". */
export function TransferItem({
  transfer,
  from,
  to,
  masked,
}: {
  transfer: TransferRow;
  from?: WalletRow;
  to?: WalletRow;
  masked?: boolean;
}) {
  const t = useTheme();
  const styles = useStyles();
  const fromName = from?.name ?? 'Wallet';
  const toName = to?.name ?? 'Wallet';
  const cross = from && to && from.currency !== to.currency;
  const amount = masked
    ? '••••'
    : cross
      ? `${formatCurrency(transfer.amount_from / 100, from!.currency)} → ${formatCurrency(transfer.amount_to / 100, to!.currency)}`
      : formatCurrency(transfer.amount_from / 100, from?.currency ?? 'USD');

  return (
    <View testID={`transfer-${transfer.id}`} style={styles.row} accessibilityLabel={`Moved ${amount} from ${fromName} to ${toName}`}>
      <View style={[styles.icon, { backgroundColor: t.colors.infoSoft }]}>
        <Ionicons name="swap-horizontal" size={20} color={t.colors.info} />
      </View>
      <View style={styles.text}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {fromName} → {toName}
        </AppText>
        <AppText variant="caption" tone="faint" numberOfLines={1}>
          {transfer.note ? `${transfer.note} · ` : 'Transfer · '}
          {timeOfDay(transfer.timestamp)}
        </AppText>
      </View>
      <AppText variant="number" tone="muted">
        {amount}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles(t => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.spacing.md,
    paddingVertical: t.spacing.md,
    paddingHorizontal: t.spacing.lg,
    backgroundColor: t.colors.surface,
  },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
}));
