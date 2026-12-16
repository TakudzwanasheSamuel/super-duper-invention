import { create } from 'zustand';
import {
  createIou,
  deleteIou,
  Iou,
  listIous,
  NewIou,
  recordPayment,
  reopenIou,
  settleIou,
  updateIou,
} from '@/api/ious';
import { replaceReminders, ReminderRequest } from '@/features/notifications/notify';
import { NewSplit, saveSplit } from '@/features/split/split';
import { formatCurrency } from '@/utils/finance';
import { useCategoryStore } from './useCategoryStore';
import { useTransactionStore } from './useTransactionStore';

type State = { ious: Iou[] };

type Actions = {
  fetch: () => void;
  add: (i: NewIou) => number;
  pay: (id: number, cents: number, walletId: number | null) => number;
  settle: (id: number) => void;
  reopen: (id: number) => void;
  update: (id: number, patch: { person?: string; note?: string; dueAt?: number | null }) => void;
  remove: (id: number) => void;
  /** Split a bill you paid: your share is spending, the rest become IOUs. */
  split: (s: NewSplit) => number[];
};

export const IOU_REMINDER_PREFIX = 'iou-';

/** A 9am reminder on the due day of every open IOU that isn't due yet. */
export function iouReminders(ious: Iou[], now = Date.now()): ReminderRequest[] {
  const out: ReminderRequest[] = [];
  for (const i of ious) {
    if (i.settled_at != null || i.due_at == null) continue;
    const at = new Date(i.due_at);
    at.setHours(9, 0, 0, 0);
    if (at.getTime() <= now) continue;
    const amount = formatCurrency(i.remaining / 100, i.currency);
    out.push({
      identifier: `${IOU_REMINDER_PREFIX}${i.id}`,
      title: i.direction === 'lent' ? `${i.person} owes you ${amount}` : `You owe ${i.person} ${amount}`,
      body: i.direction === 'lent' ? 'It’s due today. A friendly nudge might help.' : 'It’s due today.',
      trigger: { type: 'date', date: at.getTime() },
    });
  }
  return out;
}

export function syncIouReminders(ious: Iou[]) {
  return replaceReminders(IOU_REMINDER_PREFIX, iouReminders(ious), false);
}

function afterChange(get: () => State & Actions, moneyMoved = true) {
  get().fetch();
  void syncIouReminders(get().ious);
  if (moneyMoved) {
    // The first IOU creates its category; logged money changes the feed.
    useCategoryStore.getState().fetchCategories();
    useTransactionStore.getState().fetchTransactions();
  }
}

export const useIouStore = create<State & Actions>((set, get) => ({
  ious: [],

  fetch: () => set({ ious: listIous() }),

  add: i => {
    const id = createIou(i);
    afterChange(get, i.walletId != null);
    return id;
  },

  pay: (id, cents, walletId) => {
    const paid = recordPayment(id, cents, walletId);
    if (paid > 0) afterChange(get, walletId != null);
    return paid;
  },

  settle: id => {
    settleIou(id);
    afterChange(get, false);
  },

  reopen: id => {
    reopenIou(id);
    afterChange(get, false);
  },

  update: (id, patch) => {
    updateIou(id, patch);
    afterChange(get, false);
  },

  remove: id => {
    deleteIou(id);
    afterChange(get);
  },

  split: s => {
    const { iouIds } = saveSplit(s);
    afterChange(get);
    return iouIds;
  },
}));
