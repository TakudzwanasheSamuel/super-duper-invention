import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { SegmentedControl } from './SegmentedControl';
import { TextField } from './TextField';
import { entryToCents } from '@/features/quick-add/amountEntry';

type Currency = 'USD' | 'ZiG';

export type AmountSheetProps = {
  visible: boolean;
  title: string;
  subtitle?: string;
  initial?: { cents: number; currency: Currency } | null;
  defaultCurrency: Currency;
  /** Hide the currency switch (e.g. when adding to a goal with a fixed currency). */
  lockCurrency?: boolean;
  confirmLabel?: string;
  /** When set, shows a destructive button (e.g. "Remove budget"). */
  removeLabel?: string;
  onRemove?: () => void;
  onSubmit: (value: { cents: number; currency: Currency }) => void;
  onClose: () => void;
  /** Extra content above the amount field (e.g. a category picker). */
  header?: React.ReactNode;
  /** Disable confirm until the parent is ready (e.g. no category picked). */
  confirmDisabled?: boolean;
};

const toEntry = (cents?: number) => (cents ? String(cents / 100) : '');

/** Bottom sheet for entering one money amount. Used for budgets and goals. */
export function AmountSheet({
  visible,
  title,
  subtitle,
  initial,
  defaultCurrency,
  lockCurrency,
  confirmLabel = 'Save',
  removeLabel,
  onRemove,
  onSubmit,
  onClose,
  header,
  confirmDisabled,
}: AmountSheetProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [entry, setEntry] = useState(toEntry(initial?.cents));
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? defaultCurrency);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (visible) {
      setEntry(toEntry(initial?.cents));
      setCurrency(initial?.currency ?? defaultCurrency);
      setError(undefined);
    }
  }, [visible, initial?.cents, initial?.currency, defaultCurrency]);

  const submit = () => {
    const clean = entry.replace(/,/g, '').trim();
    const cents = entryToCents(clean);
    if (cents <= 0) {
      setError('Enter an amount above 0');
      return;
    }
    onSubmit({ cents, currency });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Dismiss" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]} accessibilityViewIsModal>
          <View style={styles.handle} />
          <AppText variant="title">{title}</AppText>
          {subtitle ? (
            <AppText variant="body" tone="muted">
              {subtitle}
            </AppText>
          ) : null}
          {header}
          {!lockCurrency ? (
            <SegmentedControl
              segments={[
                { value: 'USD', label: 'USD' },
                { value: 'ZiG', label: 'ZiG' },
              ]}
              value={currency}
              onChange={setCurrency}
            />
          ) : null}
          <TextField
            testID="amount-sheet-input"
            label={`Amount (${currency})`}
            value={entry}
            onChangeText={v => {
              setEntry(v);
              setError(undefined);
            }}
            keyboardType="decimal-pad"
            placeholder="0.00"
            error={error}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={submit}
            style={styles.input}
          />
          <Button label={confirmLabel} size="lg" fullWidth onPress={submit} disabled={confirmDisabled} />
          {removeLabel && onRemove ? (
            <Button label={removeLabel} variant="ghost" size="md" fullWidth onPress={onRemove} />
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles(t => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...({ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } as const), backgroundColor: t.colors.overlay },
  sheet: {
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: t.radius.xxl,
    borderTopRightRadius: t.radius.xxl,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: t.spacing.xl,
    gap: t.spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: t.colors.borderStrong,
    marginBottom: t.spacing.xs,
  },
  input: { ...t.type.title, color: t.colors.text },
}));
