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
  Sheet,
  Chip,
  TextField,
  useToast,
} from '@/components/ui';
import { useGoalStore } from '@/store/useGoalStore';
import { useUserStore } from '@/store/useUserStore';
import { endOfMonthIn, goalPlan, GoalPlan, goalProgress } from '@/features/budget/compute';
import { MONTHS_SHORT, shortDate } from '@/utils/dates';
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
  const withdraw = useGoalStore(s => s.withdraw);
  const removeGoal = useGoalStore(s => s.deleteGoal);
  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState<GoalRow | null>(null);
  const [taking, setTaking] = useState<GoalRow | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const open = goals.find(g => g.id === openId) ?? null;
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
            <GoalCard key={g.id} goal={g} onAdd={() => setAdding(g)} onOpen={() => setOpenId(g.id)} />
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
      <AmountSheet
        visible={taking != null}
        title={taking ? `Take out of ${taking.name}` : ''}
        subtitle={
          taking
            ? `Up to ${formatCurrency(taking.saved_cents / 100, taking.currency)}. It goes back to your wallet.`
            : ''
        }
        defaultCurrency={taking?.currency ?? 'USD'}
        lockCurrency
        confirmLabel="Take out"
        onSubmit={({ cents }) => {
          if (!taking) return;
          const out = withdraw(taking.id, cents);
          setTaking(null);
          toast.show({
            message: `${formatCurrency(out / 100, taking.currency)} taken out of ${taking.name}`,
            tone: 'info',
          });
        }}
        onClose={() => setTaking(null)}
      />
      <GoalDetailSheet
        goal={open}
        onClose={() => setOpenId(null)}
        onAdd={() => (setOpenId(null), setAdding(open))}
        onTake={() => (setOpenId(null), setTaking(open))}
        onDelete={() => {
          if (!open) return;
          removeGoal(open.id);
          setOpenId(null);
          toast.show({ message: `${open.name} deleted`, tone: 'info' });
        }}
      />
      <NewGoalSheet visible={creating} onClose={() => setCreating(false)} />
      {celebrate ? (
        <ConfettiCannon
          count={160}
          origin={{ x: -10, y: 0 }}
          fadeOut
          autoStart
          onAnimationEnd={() => setCelebrate(false)}
        />
      ) : null}
    </View>
  );
}

export function planLabel(plan: GoalPlan, currency: 'USD' | 'ZiG', deadline?: number | null) {
  switch (plan.kind) {
    case 'done':
      return 'Done! 🎉';
    case 'open':
      return 'No deadline';
    case 'late':
      return `Past ${deadline ? shortDate(deadline) : 'deadline'}: ${formatCurrency(plan.remaining / 100, currency)} to go`;
    case 'plan': {
      const d = new Date(deadline!);
      return `${formatCurrency(plan.perWeek / 100, currency)}/week to make ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
    }
  }
}

function GoalCard({ goal, onAdd, onOpen }: { goal: GoalRow; onAdd: () => void; onOpen: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const p = goalProgress(goal.saved_cents, goal.target_cents);
  const plan = goalPlan(goal.saved_cents, goal.target_cents, goal.deadline);
  const color = p.done ? t.colors.success : plan.kind === 'late' ? t.colors.danger : t.colors.primaryAlt;
  return (
    <Card style={styles.goal} testID={`goal-${goal.id}`}>
      <View style={styles.goalBody}>
        <Pressable
          testID={`goal-open-${goal.id}`}
          accessibilityRole="button"
          accessibilityLabel={`${goal.name}: ${Math.round(p.ratio * 100)} percent saved. ${planLabel(plan, goal.currency, goal.deadline)}. Open details`}
          onPress={onOpen}
          style={styles.goalBody}
        >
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
          {!p.done && goal.deadline ? (
            <AppText
              variant="caption"
              style={{ color: plan.kind === 'late' ? t.colors.danger : t.colors.textFaint }}
              align="center"
              numberOfLines={2}
            >
              {planLabel(plan, goal.currency, goal.deadline)}
            </AppText>
          ) : null}
        </Pressable>
        {!p.done ? <Button label="Add money" size="sm" variant="secondary" icon="add" onPress={onAdd} /> : null}
      </View>
    </Card>
  );
}

function GoalDetailSheet({
  goal,
  onClose,
  onAdd,
  onTake,
  onDelete,
}: {
  goal: GoalRow | null;
  onClose: () => void;
  onAdd: () => void;
  onTake: () => void;
  onDelete: () => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const [confirm, setConfirm] = useState(false);
  if (!goal) return null;
  const p = goalProgress(goal.saved_cents, goal.target_cents);
  const plan = goalPlan(goal.saved_cents, goal.target_cents, goal.deadline);
  return (
    <Sheet
      visible
      title={goal.name}
      subtitle={planLabel(plan, goal.currency, goal.deadline)}
      onClose={() => (setConfirm(false), onClose())}
      footer={
        <>
          {!p.done ? <Button label="Add money" icon="add" fullWidth onPress={onAdd} /> : null}
          {goal.saved_cents > 0 ? (
            <Button label="Take money out" icon="arrow-undo" variant="secondary" fullWidth onPress={onTake} />
          ) : null}
          <Button
            label={confirm ? 'Tap again to delete goal' : 'Delete goal'}
            variant="ghost"
            size="sm"
            onPress={() => (confirm ? (setConfirm(false), onDelete()) : setConfirm(true))}
          />
        </>
      }
    >
      <View style={styles.detail}>
        <ProgressRing progress={p.ratio} size={120} stroke={12} color={p.done ? t.colors.success : t.colors.primaryAlt}>
          <AppText variant="title">{Math.round(p.ratio * 100)}%</AppText>
        </ProgressRing>
        <AmountText value={goal.saved_cents / 100} currency={goal.currency} variant="display" testID="goal-saved" />
        <AppText variant="caption" tone="muted">
          of {formatCurrency(goal.target_cents / 100, goal.currency)}
          {goal.deadline ? ` by ${shortDate(goal.deadline)} ${new Date(goal.deadline).getFullYear()}` : ''}
        </AppText>
      </View>
    </Sheet>
  );
}

const DEADLINES = [
  { label: 'No date', months: null },
  { label: '3 months', months: 3 },
  { label: '6 months', months: 6 },
  { label: '1 year', months: 12 },
] as const;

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
  const [months, setMonths] = useState<number | null>(null);
  const [error, setError] = useState<string>();

  const reset = () => {
    setName('');
    setTarget('');
    setIcon('flag');
    setMonths(null);
    setError(undefined);
  };

  const save = () => {
    const cents = entryToCents(target.replace(/,/g, '').trim());
    if (!name.trim()) return setError('Give your goal a name');
    if (cents <= 0) return setError('Set a target above 0');
    addGoal({ name, icon, target_cents: cents, currency, deadline: months ? endOfMonthIn(months) : null });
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
          <TextField
            label="Target"
            placeholder="0.00"
            keyboardType="decimal-pad"
            value={target}
            onChangeText={setTarget}
          />
          <AppText variant="caption" tone="muted">
            By when?
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.icons}>
            {DEADLINES.map(d => (
              <Chip key={d.label} label={d.label} selected={months === d.months} onPress={() => setMonths(d.months)} />
            ))}
          </ScrollView>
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
  detail: { alignItems: 'center', gap: t.spacing.sm },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    ...({ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } as const),
    backgroundColor: t.colors.overlay,
  },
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
