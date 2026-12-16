import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AmountText, AppText, Button, Card, SectionHeader, TextField, useToast } from '@/components/ui';
import { useWalletStore } from '@/store/useWalletStore';
import { useUserStore } from '@/store/useUserStore';
import type { WalletWithBalance } from '@/api/wallets';
import { WalletIcon } from './WalletIcon';
import { AddWalletSheet, parseBalance, WalletSheet } from './WalletSheets';
import { TransferSheet } from './TransferSheet';

/** Home section: one card per wallet, plus add and move-money actions. */
export function WalletsStrip() {
  const styles = useStyles();
  const wallets = useWalletStore(s => s.wallets);
  const setupDone = useWalletStore(s => s.setupDone);
  const hide = useUserStore(s => s.hideAmounts);
  const [open, setOpen] = useState<WalletWithBalance | null>(null);
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<{ from: number | null } | null>(null);

  return (
    <View style={styles.wrap}>
      <SectionHeader title="Wallets" action={wallets.length > 1 ? 'Move money' : undefined} onAction={() => setMoving({ from: null })} />
      {!setupDone ? <StartingBalances onAddWallet={() => setAdding(true)} /> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {wallets.map(w => (
          <Card
            key={w.id}
            testID={`wallet-card-${w.id}`}
            onPress={() => setOpen(w)}
            padding={14}
            style={styles.card}
            accessibilityLabel={`${w.name}, ${hide ? 'amount hidden' : `${(w.balance / 100).toFixed(2)} ${w.currency}`}`}
          >
            <View style={styles.cardBody}>
              <WalletIcon method={w.method} size={32} />
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {w.name}
              </AppText>
              <AmountText value={w.balance / 100} currency={w.currency} variant="heading" tone={w.balance < 0 ? 'danger' : 'default'} masked={hide} />
            </View>
          </Card>
        ))}
        <AddCard onPress={() => setAdding(true)} />
      </ScrollView>

      <WalletSheet
        wallet={open ? wallets.find(w => w.id === open.id) ?? null : null}
        onClose={() => setOpen(null)}
        onMoveMoney={from => {
          setOpen(null);
          setMoving({ from });
        }}
      />
      <AddWalletSheet visible={adding} onClose={() => setAdding(false)} />
      <TransferSheet visible={moving != null} fromId={moving?.from} onClose={() => setMoving(null)} />
    </View>
  );
}

function AddCard({ onPress }: { onPress: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <Pressable testID="add-wallet" accessibilityRole="button" accessibilityLabel="Add wallet" onPress={onPress} style={styles.add}>
      <Ionicons name="add" size={22} color={t.colors.primary} />
      <AppText variant="caption" tone="primary">
        Add wallet
      </AppText>
    </Pressable>
  );
}

/**
 * First-run card: enter what's actually in each wallet so the balance starts
 * from reality instead of $0.
 */
export function StartingBalances({ onAddWallet }: { onAddWallet: () => void }) {
  const styles = useStyles();
  const toast = useToast();
  const wallets = useWalletStore(s => s.wallets);
  const reconcile = useWalletStore(s => s.reconcile);
  const markSetupDone = useWalletStore(s => s.markSetupDone);
  const [values, setValues] = useState<Record<number, string>>({});
  const [error, setError] = useState<string>();

  const save = () => {
    const parsed: [number, number][] = [];
    for (const w of wallets) {
      const v = values[w.id];
      if (!v?.trim()) continue;
      const c = parseBalance(v);
      if (c == null) return setError(`Check the amount for ${w.name}`);
      parsed.push([w.id, c]);
    }
    parsed.forEach(([id, c]) => reconcile(id, c));
    markSetupDone();
    toast.show({ message: 'Balances set. Your total is now real.' });
  };

  return (
    <Card variant="hero" testID="starting-balances">
      <View style={styles.setup}>
        <AppText variant="heading">What&apos;s in your wallets right now?</AppText>
        <AppText variant="caption" tone="muted">
          Enter today&apos;s balances so your total matches reality. Add EcoCash, bank or InnBucks wallets too.
        </AppText>
        {wallets.map(w => (
          <View key={w.id} style={styles.setupRow}>
            <WalletIcon method={w.method} size={30} />
            <AppText variant="body" style={styles.flex} numberOfLines={1}>
              {w.name}
            </AppText>
            <TextField
              testID={`start-${w.id}`}
              accessibilityLabel={`${w.name} balance`}
              placeholder="0.00"
              keyboardType="numbers-and-punctuation"
              value={values[w.id] ?? ''}
              onChangeText={v => (setValues(s => ({ ...s, [w.id]: v })), setError(undefined))}
              style={styles.setupInput}
            />
          </View>
        ))}
        {error ? (
          <AppText variant="caption" tone="danger" accessibilityRole="alert">
            {error}
          </AppText>
        ) : null}
        <View style={styles.setupActions}>
          <Button label="Save balances" size="sm" onPress={save} />
          <Button label="Add wallet" size="sm" variant="secondary" icon="add" onPress={onAddWallet} />
          <Button label="Later" size="sm" variant="ghost" onPress={markSetupDone} />
        </View>
      </View>
    </Card>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.md },
  scroll: { gap: t.spacing.md, paddingRight: t.spacing.xl },
  card: { width: 148 },
  cardBody: { gap: 6 },
  add: {
    width: 110,
    borderRadius: t.radius.xl,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: t.colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  setup: { gap: t.spacing.md },
  setupRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  setupInput: { width: 110, textAlign: 'right' },
  setupActions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm },
  flex: { flex: 1 },
}));
