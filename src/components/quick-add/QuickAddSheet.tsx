import React, { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, {
  FadeIn,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { runOnJS } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import {
  AppText,
  Button,
  Chip,
  IconButton,
  SegmentedControl,
  TextField,
  useToast,
} from '@/components/ui';
import { Numpad } from './Numpad';
import { applyKey, entryToCents, formatEntry, NumpadKey } from '@/features/quick-add/amountEntry';
import { guessCategory } from '@/features/quick-add/autoCategory';
import {
  applySuggestion,
  buildTransaction,
  dateFor,
  Currency,
  loadMemory,
  QuickAddDraft,
  rememberDraft,
  TxType,
  validateDraft,
} from '@/features/quick-add/draft';
import { PAYMENT_METHOD_INFO, PAYMENT_METHODS } from '@/constants/paymentMethods';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useRateStore } from '@/store/useRateStore';
import { useUserStore } from '@/store/useUserStore';
import { useWalletStore } from '@/store/useWalletStore';
import { convertAmountCents, formatCurrency, isManagedCategoryName, isNonSpendCategoryName } from '@/utils/finance';
import { frequentTransactions, Suggestion } from '@/api/queries';
import { useBudgetStore } from '@/store/useBudgetStore';
import { budgetAlert, BudgetAlert, monthInfo, toPrimaryCents } from '@/features/budget/compute';
import { MONTHS_SHORT, WEEKDAYS_SHORT } from '@/utils/dates';

const TYPE_SEGMENTS = [
  { value: 'expense' as const, label: 'Expense' },
  { value: 'income' as const, label: 'Income' },
];

export function QuickAddSheet({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const categories = useCategoryStore(s => s.categories);
  const addTransaction = useTransactionStore(s => s.addTransaction);
  const deleteTransaction = useTransactionStore(s => s.deleteTransaction);
  const storedRate = useRateStore(s => s.lastRate);
  const primary = useUserStore(s => s.primaryCurrency);
  const wallets = useWalletStore(s => s.wallets);

  const memory = useRef(loadMemory(primary));
  const [draft, setDraft] = useState<QuickAddDraft>(() => ({
    entry: '',
    type: 'expense',
    currency: memory.current.currency,
    method: memory.current.method,
    // undefined = pick automatically; null = user chose a method with no wallet yet.
    walletId: memory.current.wallets[memory.current.currency] ?? undefined,
    categoryId: memory.current.expenseCategoryId,
    note: '',
    rate: null,
  }));
  const [showNote, setShowNote] = useState(false);
  // Once you pick a category yourself, the note stops changing it.
  const handPicked = useRef(false);
  const [autoPicked, setAutoPicked] = useState<{ name: string; word: string } | null>(null);
  // Repeated spends from the last 60 days, for one-tap "same again".
  const [suggestions] = useState<Suggestion[]>(() => frequentTransactions(Date.now() - 60 * 864e5));

  // IOUs and mukando are logged from their own cards in Plan, so they stay out of the picker.
  const ofType = useMemo(
    () => categories.filter(c => c.type === draft.type && !isManagedCategoryName(c.name)),
    [categories, draft.type],
  );
  const cents = entryToCents(draft.entry);
  const accent = draft.type === 'income' ? t.colors.success : t.colors.primary;
  const currencyColor = draft.currency === 'USD' ? t.colors.usd : t.colors.zig;
  const rate = storedRate > 0 ? storedRate : 1;
  const other: Currency = draft.currency === 'USD' ? 'ZiG' : 'USD';
  const converted = convertAmountCents(cents, draft.currency, other, rate) / 100;

  // --- motion -----------------------------------------------------------
  const bump = useSharedValue(1);
  const shake = useSharedValue(0);
  const drag = useSharedValue(0);
  const amountStyle = useAnimatedStyle(() => ({
    transform: [{ scale: bump.value }, { translateX: shake.value }],
  }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: drag.value }] }));

  const pan = Gesture.Pan()
    .onChange(e => {
      'worklet';
      drag.value = Math.max(0, drag.value + e.changeY);
    })
    .onEnd(e => {
      'worklet';
      if (drag.value > 140 || e.velocityY > 900) {
        runOnJS(onClose)();
      } else {
        drag.value = withSpring(0, t.motion.spring);
      }
    });

  // --- handlers ---------------------------------------------------------
  const onKey = (key: NumpadKey) => {
    setDraft(d => ({ ...d, entry: applyKey(d.entry, key) }));
    bump.value = withSequence(withTiming(1.04, { duration: 60 }), withSpring(1, t.motion.spring));
  };

  const setType = (type: TxType) => {
    handPicked.current = false;
    setAutoPicked(null);
    setDraft(d => ({
      ...d,
      type,
      categoryId:
        type === 'expense' ? memory.current.expenseCategoryId : memory.current.incomeCategoryId,
    }));
  };

  const onNote = (note: string) => {
    if (handPicked.current) return setDraft(d => ({ ...d, note }));
    const guess = guessCategory(note, draft.type, categories);
    const cat = guess ? ofType.find(c => c.id === guess.categoryId) : undefined;
    setAutoPicked(cat && guess ? { name: cat.name, word: guess.word } : null);
    setDraft(d => ({ ...d, note, ...(cat ? { categoryId: cat.id } : null) }));
  };

  const toggleCurrency = () => {
    Haptics.selectionAsync();
    setDraft(d => {
      const currency: Currency = d.currency === 'USD' ? 'ZiG' : 'USD';
      const remembered = wallets.find(w => w.id === memory.current.wallets[currency]);
      return remembered
        ? { ...d, currency, walletId: remembered.id, method: remembered.method }
        : { ...d, currency, walletId: undefined };
    });
  };

  const save = () => {
    if (!validateDraft(draft).ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      shake.value = withSequence(
        withTiming(-10, { duration: 50 }),
        withTiming(10, { duration: 50 }),
        withTiming(-6, { duration: 50 }),
        withTiming(0, { duration: 50 }),
      );
      return;
    }
    const chosen = wallets.find(w => w.id === selectedWalletId);
    const row = buildTransaction(
      { ...draft, walletId: chosen?.id ?? null, method: chosen?.method ?? draft.method },
      { categories, storedRate: rate },
    );
    // Check budgets *before* saving, so we know which threshold this entry crosses.
    const alert = (() => {
      const m = monthInfo();
      if (row.type !== 'expense' || row.timestamp < m.start || row.timestamp >= m.end) return null;
      const cat = categories.find(c => c.id === row.category_id);
      if (isNonSpendCategoryName(cat?.name)) return null;
      const b = useBudgetStore.getState();
      const added = convertAmountCents(row.amount, row.currency, primary, rate);
      const catLimit = row.category_id != null ? b.categoryBudgets[row.category_id] : undefined;
      const found: { name: string; a: BudgetAlert }[] = [];
      if (catLimit && cat) {
        const a = budgetAlert(b.spentByCategory[String(cat.id)] ?? 0, added, toPrimaryCents(catLimit, primary, rate));
        if (a) found.push({ name: cat.name, a });
      }
      if (b.monthly) {
        const a = budgetAlert(b.monthSpent, added, toPrimaryCents(b.monthly, primary, rate));
        if (a) found.push({ name: 'Monthly budget', a });
      }
      return found.sort((x, y) => (x.a.level === y.a.level ? 0 : x.a.level === 'over' ? -1 : 1))[0] ?? null;
    })();

    const id = addTransaction(row);
    const savedWallet = id != null ? useTransactionStore.getState().transactions.find(t => t.id === id)?.wallet_id : null;
    memory.current = rememberDraft(draft, row.category_id, memory.current, savedWallet ?? null);

    const catName = categories.find(c => c.id === row.category_id)?.name;
    const amountLabel = formatCurrency(row.amount / 100, row.currency);
    const base = `${draft.type === 'income' ? 'Added' : 'Logged'} ${amountLabel}${catName ? ` · ${catName}` : ''}${
      days === 1 ? ' · yesterday' : days > 1 ? ` · ${dayLabel}` : ''
    }`;
    toast.show({
      message: alert
        ? alert.a.level === 'over'
          ? `${base}. ${alert.name} is over by ${formatCurrency(-alert.a.remaining / 100, primary)}`
          : `${base}. ${alert.name} at ${Math.round(alert.a.ratio * 100)}%, ${formatCurrency(alert.a.remaining / 100, primary)} left`
        : base,
      tone: alert?.a.level === 'over' ? 'danger' : alert ? 'info' : 'success',
      action: id != null ? { label: 'Undo', onPress: () => deleteTransaction(id) } : undefined,
    });
    onClose();
  };

  const days = draft.daysAgo ?? 0;
  const setDays = (n: number) => setDraft(d => ({ ...d, daysAgo: Math.max(0, Math.min(365, n)) }));
  const picked = new Date(dateFor(days));
  const dayLabel = `${WEEKDAYS_SHORT[picked.getDay()]} ${picked.getDate()} ${MONTHS_SHORT[picked.getMonth()]}`;

  const walletsInCurrency = wallets.filter(w => w.currency === draft.currency);
  // A remembered wallet only counts if it is still active and in this currency.
  const selectedWalletId =
    draft.walletId === null
      ? null
      : walletsInCurrency.some(w => w.id === draft.walletId)
        ? (draft.walletId as number)
        : walletsInCurrency.find(w => w.method === draft.method)?.id ?? walletsInCurrency[0]?.id ?? null;

  const selectedCategoryId =
    draft.categoryId != null && ofType.some(c => c.id === draft.categoryId)
      ? draft.categoryId
      : ofType[0]?.id ?? null;

  return (
    <View style={styles.root} testID="quick-add">
      <Animated.View entering={FadeIn.duration(180)} style={styles.backdrop}>
        <Pressable
          style={styles.fill}
          accessibilityRole="button"
          accessibilityLabel="Close quick add"
          onPress={onClose}
        />
      </Animated.View>

      <Animated.View
        entering={SlideInDown.springify().damping(20).stiffness(180)}
        style={[styles.sheet, { paddingBottom: insets.bottom + 12 }, sheetStyle]}
      >
        <GestureDetector gesture={pan}>
          <View style={styles.grabArea}>
            <View style={styles.handle} />
            <View style={styles.topRow}>
              <SegmentedControl
                segments={[
                  { ...TYPE_SEGMENTS[0], accent: t.colors.primary },
                  { ...TYPE_SEGMENTS[1], accent: t.colors.success },
                ]}
                value={draft.type}
                onChange={setType}
                style={styles.segment}
              />
              <IconButton icon="close" label="Close" size={38} onPress={onClose} />
            </View>
          </View>
        </GestureDetector>

        {!draft.entry && suggestions.some(sg => sg.type === draft.type) ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            keyboardShouldPersistTaps="handled"
            accessibilityLabel="Repeat a recent spend"
          >
            {suggestions
              .filter(sg => sg.type === draft.type)
              .map((sg, i) => {
                const label = sg.note || categories.find(c => c.id === sg.category_id)?.name || 'Repeat';
                return (
                  <Chip
                    key={i}
                    testID={`repeat-${i}`}
                    label={`↺ ${label} · ${formatCurrency(sg.amount / 100, sg.currency)}`}
                    onPress={() => {
                      handPicked.current = true;
                      setAutoPicked(null);
                      setDraft(d => applySuggestion(d, sg));
                      if (sg.note) setShowNote(true);
                    }}
                  />
                );
              })}
          </ScrollView>
        ) : null}

        {/* Amount */}
        <View style={styles.amountBlock}>
          <Pressable
            testID="currency-toggle"
            accessibilityRole="button"
            accessibilityLabel={`Currency ${draft.currency}. Tap to switch to ${other}`}
            onPress={toggleCurrency}
            style={[styles.currencyPill, { borderColor: currencyColor }]}
          >
            <AppText variant="overline" style={{ color: currencyColor }}>
              {draft.currency}
            </AppText>
            <AppText variant="caption" tone="faint">
              ⇄
            </AppText>
          </Pressable>

          <Animated.View style={amountStyle}>
            <AppText
              testID="amount-display"
              variant="hero"
              align="center"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ color: draft.entry ? t.colors.text : t.colors.textFaint, fontSize: 52, lineHeight: 60 }}
              accessibilityLiveRegion="polite"
            >
              <AppText variant="title" style={{ color: currencyColor }}>
                {draft.currency === 'USD' ? '$' : 'ZiG '}
              </AppText>
              {formatEntry(draft.entry)}
            </AppText>
          </Animated.View>

          <AppText variant="caption" tone="faint" testID="conversion">
            {cents > 0 ? `≈ ${formatCurrency(converted, other)} · ` : ''}1 USD = {rate.toFixed(2)} ZiG
          </AppText>
        </View>

        {/* Category */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
        >
          {ofType.map(c => (
            <Chip
              key={c.id}
              testID={`category-${c.id}`}
              label={c.name}
              icon={c.icon_name}
              accent={accent}
              selected={c.id === selectedCategoryId}
              onPress={() => {
                handPicked.current = true;
                setAutoPicked(null);
                setDraft(d => ({ ...d, categoryId: c.id }));
              }}
            />
          ))}
          {ofType.length === 0 ? (
            <AppText variant="caption" tone="faint">
              No {draft.type} categories yet. Add some under Me → Categories.
            </AppText>
          ) : null}
        </ScrollView>

        {/* Method */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
        >
          {walletsInCurrency.map(w => (
            <Chip
              key={`w${w.id}`}
              testID={`wallet-${w.id}`}
              label={`${w.name} · ${formatCurrency(w.balance / 100, w.currency)}`}
              ionicon={PAYMENT_METHOD_INFO[w.method].icon}
              accent={t.colors.info}
              selected={selectedWalletId === w.id}
              onPress={() => setDraft(d => ({ ...d, walletId: w.id, method: w.method }))}
            />
          ))}
          {PAYMENT_METHODS.filter(m => !walletsInCurrency.some(w => w.method === m)).map(m => (
            <Chip
              key={m}
              testID={`method-${m}`}
              label={`＋ ${PAYMENT_METHOD_INFO[m].label}`}
              ionicon={PAYMENT_METHOD_INFO[m].icon}
              accent={t.colors.info}
              selected={selectedWalletId == null && draft.method === m}
              onPress={() => setDraft(d => ({ ...d, method: m, walletId: null }))}
            />
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
        >
          <Chip testID="date-today" label="Today" selected={days === 0} onPress={() => setDays(0)} />
          <Chip testID="date-yesterday" label="Yesterday" selected={days === 1} onPress={() => setDays(1)} />
          {days >= 2 ? (
            <View style={styles.stepper}>
              <IconButton icon="chevron-back" label="Earlier day" size={32} onPress={() => setDays(days + 1)} />
              <AppText variant="caption" testID="date-label">
                {dayLabel}
              </AppText>
              <IconButton icon="chevron-forward" label="Later day" size={32} onPress={() => setDays(days - 1)} />
            </View>
          ) : (
            <Chip testID="date-earlier" label="Earlier…" onPress={() => setDays(2)} />
          )}
          {!showNote ? <Chip testID="add-note" label="+ Note" onPress={() => setShowNote(true)} /> : null}
        </ScrollView>

        {showNote ? (
          <View style={styles.pad}>
            <TextField
              testID="note-input"
              placeholder="What was it for?"
              value={draft.note}
              onChangeText={onNote}
              autoFocus={!draft.note}
              returnKeyType="done"
              maxLength={80}
            />
            {autoPicked ? (
              <AppText variant="caption" tone="faint" testID="auto-category">
                Filed under {autoPicked.name} because of “{autoPicked.word}”. Tap a category to change it.
              </AppText>
            ) : null}
          </View>
        ) : null}

        <View style={styles.pad}>
          <Numpad onKey={onKey} />
          <Button
            testID="save-transaction"
            label={
              cents > 0
                ? `${draft.type === 'income' ? 'Add income' : 'Log expense'} · ${formatCurrency(cents / 100, draft.currency)}`
                : draft.type === 'income'
                  ? 'Add income'
                  : 'Log expense'
            }
            size="lg"
            fullWidth
            haptic={false}
            onPress={save}
            style={styles.save}
          />
        </View>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles(t => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  fill: { flex: 1 },
  backdrop: { ...({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const), backgroundColor: t.colors.overlay },
  sheet: {
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: t.radius.xxl,
    borderTopRightRadius: t.radius.xxl,
    borderWidth: 1,
    borderColor: t.colors.border,
    gap: t.spacing.md,
  },
  grabArea: { paddingHorizontal: t.spacing.xl, paddingTop: t.spacing.sm, gap: t.spacing.md },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: t.colors.borderStrong,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  segment: { flex: 1 },
  amountBlock: { alignItems: 'center', gap: 6, paddingHorizontal: t.spacing.xl },
  currencyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 28,
    borderRadius: t.radius.pill,
    borderWidth: 1,
  },
  chips: { gap: 8, paddingHorizontal: t.spacing.xl },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: t.radius.pill,
    backgroundColor: t.colors.primarySoft,
    paddingHorizontal: 2,
  },
  pad: { paddingHorizontal: t.spacing.xl },
  save: { marginTop: t.spacing.md },
}));
