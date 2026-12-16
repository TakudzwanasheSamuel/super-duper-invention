import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ConfettiCannon from 'react-native-confetti-cannon';
import { makeStyles, useTheme } from '@/theme';
import {
  AmountSheet,
  AmountText,
  AppText,
  Button,
  Card,
  EmptyState,
  ProgressRing,
  SectionHeader,
  SegmentedControl,
  TextField,
  useToast,
} from '@/components/ui';
import { useGoalStore } from '@/store/useGoalStore';
import { useUserStore } from '@/store/useUserStore';
import { goalProgress } from '@/features/budget/compute';
import { entryToCents } from '@/features/quick-add/amountEntry';
import { formatCurrency } from '@/utils/finance';
import type { GoalRow } from '@/api/db';

export const GOAL_ICONS = [
  'flag',
  'home',
  'car-sport',
  'school',
  'airplane',
  'phone-portrait',
  'laptop',
  'medkit',
  'gift',
  'umbrella',
] as const;

export function Goals() {
  const styles = useStyles();
  const toast = useToast();
  const goals = useGoalStore(s => s.goals);
  const contribute = useGoalStore(s => s.contribute);
  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState<GoalRow | null>(null);
  const [celebrate, setCelebrate] = useState(false);

  return (
    <View style={styles.wrap}>
      <SectionHeader title="Savings goals" action="+ New goal" onAction={() => setCreating(true)} />
      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon="trophy-outline"
            title="Save for something"
            message="Rent deposit, a phone, school fees... give it a name and watch it fill up."
            actionLabel="Create a goal"
            onAction={() => setCreating(true)}
          />
        </Card>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          {goals.map(g => (
            <GoalCard key={g.id} goal={g} onAdd={() => setAdding(g)} />
          ))}
        </ScrollView>
      )}

      <AmountSheet
        visible={adding != null}
        title={adding ? `Add to ${adding.name}` : ''}
        subtitle="Logged as savings, so it won't count as spending."
        defaultCurrency={adding?.currency ?? 'USD'}
        lockCurrency
        confirmLabel="Add money"
        onSubmit={({ cents }) => {
          if (!adding) return;
          const before = goalProgress(adding.saved_cents, adding.target_cents).done;
          contribute(adding.id, cents, { logTransaction: true });
          const after = goalProgress(adding.saved_cents + cents, adding.target_cents).done;
          setAdding(null);
          if (!before && after) {
            setCelebrate(true);
            toast.show({ message: `Goal reached: ${adding.name} 🎉` });
          } else {
            toast.show({ message: `+${formatCurrency(cents / 100, adding.currency)} to ${adding.name}` });
          }
        }}
        onClose={() => setAdding(null)}
      />
      <NewGoalSheet visible={creating} onClose={() => setCreating(false)} />
      {celebrate ? (
        <ConfettiCannon count={160} origin={{ x: -10, y: 0 }} fadeOut autoStart onAnimationEnd={() => setCelebrate(false)} />
      ) : null}
    </View>
  );
}

function GoalCard({ goal, onAdd }: { goal: GoalRow; onAdd: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const p = goalProgress(goal.saved_cents, goal.target_cents);
  const color = p.done ? t.colors.success : t.colors.primaryAlt;
  return (
    <Card style={styles.goal} testID={`goal-${goal.id}`}>
      <View style={styles.goalBody}>
        <ProgressRing
          progress={p.ratio}
          size={72}
          stroke={8}
          color={color}
          accessibilityLabel={`${goal.name} ${Math.round(p.ratio * 100)} percent saved`}
        >
          <Ionicons name={(p.done ? 'checkmark' : goal.icon) as any} size={24} color={color} />
        </ProgressRing>
        <AppText variant="heading" numberOfLines={1}>
          {goal.name}
        </AppText>
        <AmountText value={goal.saved_cents / 100} currency={goal.currency} variant="title" />
        <AppText variant="caption" tone="muted">
          {p.done ? 'Done! 🎉' : `of ${formatCurrency(goal.target_cents / 100, goal.currency)}`}
        </AppText>
        {!p.done ? <Button label="Add money" size="sm" variant="secondary" icon="add" onPress={onAdd} /> : null}
      </View>
    </Card>
  );
}

function NewGoalSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const addGoal = useGoalStore(s => s.addGoal);
  const primary = useUserStore(s => s.primaryCurrency);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'ZiG'>(primary);
  const [icon, setIcon] = useState<(typeof GOAL_ICONS)[number]>('flag');
  const [error, setError] = useState<string>();

  const reset = () => {
    setName('');
    setTarget('');
    setIcon('flag');
    setError(undefined);
  };

  const save = () => {
    const cents = entryToCents(target.replace(/,/g, '').trim());
    if (!name.trim()) return setError('Give your goal a name');
    if (cents <= 0) return setError('Set a target above 0');
    addGoal({ name, icon, target_cents: cents, currency });
    toast.show({ message: `Goal created: ${name.trim()}` });
    reset();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Dismiss" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <AppText variant="title">New goal</AppText>
          <TextField label="Name" placeholder="e.g. Rent deposit" value={name} onChangeText={setName} maxLength={40} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.icons}>
            {GOAL_ICONS.map(i => (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`Icon ${i}`}
                accessibilityState={{ selected: icon === i }}
                onPress={() => setIcon(i)}
                style={[styles.iconPick, icon === i && { backgroundColor: t.colors.primary }]}
              >
                <Ionicons name={i as any} size={20} color={icon === i ? t.colors.onPrimary : t.colors.text} />
              </Pressable>
            ))}
          </ScrollView>
          <SegmentedControl
            segments={[
              { value: 'USD', label: 'USD' },
              { value: 'ZiG', label: 'ZiG' },
            ]}
            value={currency}
            onChange={setCurrency}
          />
          <TextField label="Target" placeholder="0.00" keyboardType="decimal-pad" value={target} onChangeText={setTarget} />
          {error ? (
            <AppText variant="caption" tone="danger" accessibilityRole="alert">
              {error}
            </AppText>
          ) : null}
          <Button label="Create goal" size="lg" fullWidth onPress={save} />
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(t => ({
  wrap: { gap: t.spacing.lg },
  scroll: { gap: t.spacing.md, paddingRight: t.spacing.xl },
  goal: { width: 176 },
  goalBody: { alignItems: 'center', gap: 4 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...({ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } as const), backgroundColor: t.colors.overlay },
  sheet: {
    backgroundColor: t.colors.surface,
    borderTopLeftRadius: t.radius.xxl,
    borderTopRightRadius: t.radius.xxl,
    padding: t.spacing.xl,
    gap: t.spacing.md,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  icons: { gap: 8 },
  iconPick: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.surfaceRaised,
  },
}));
