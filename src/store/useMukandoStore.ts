import { create } from 'zustand';
import type { MukandoEntryRow, MukandoGroupRow } from '@/api/db';
import {
  createMukando,
  deleteEntry,
  deleteMukando,
  listEntries,
  listMukando,
  mukandoStatus,
  NewMukando,
  payRound,
  receivePayout,
  setMukandoArchived,
} from '@/api/mukando';
import { replaceReminders, ReminderRequest } from '@/features/notifications/notify';
import { formatCurrency } from '@/utils/finance';
import { useCategoryStore } from './useCategoryStore';
import { useTransactionStore } from './useTransactionStore';

type State = { groups: MukandoGroupRow[]; entries: MukandoEntryRow[] };

type Actions = {
  fetch: () => void;
  add: (g: NewMukando) => number;
  pay: (groupId: number, round: number, walletId: number | null) => boolean;
  receive: (groupId: number, walletId: number | null, amount?: number) => boolean;
  undo: (entryId: number) => void;
  archive: (groupId: number, archived: boolean) => void;
  remove: (groupId: number) => void;
};

export const MUKANDO_REMINDER_PREFIX = 'mukando-';

const at9 = (t: number) => {
  const d = new Date(t);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
};

/** 9am on the next contribution day and on your payout day, for active groups. */
export function mukandoReminders(groups: MukandoGroupRow[], entries: MukandoEntryRow[], now = Date.now()): ReminderRequest[] {
  const out: ReminderRequest[] = [];
  for (const g of groups) {
    if (g.archived) continue;
    const s = mukandoStatus(g, entries, now);
    if (s.nextToPay != null && at9(s.nextToPayDate!) > now) {
      out.push({
        identifier: `${MUKANDO_REMINDER_PREFIX}${g.id}-pay`,
        title: `${g.name}: round ${s.nextToPay} is due`,
        body: `Your ${formatCurrency(g.contribution / 100, g.currency)} contribution is due today.`,
        trigger: { type: 'date', date: at9(s.nextToPayDate!) },
      });
    }
    if (!s.received && at9(s.payoutDate) > now) {
      out.push({
        identifier: `${MUKANDO_REMINDER_PREFIX}${g.id}-payout`,
        title: `It’s your turn in ${g.name} 🎉`,
        body: `${formatCurrency(s.pot / 100, g.currency)} pot pays out to you today.`,
        trigger: { type: 'date', date: at9(s.payoutDate) },
      });
    }
  }
  return out;
}

function afterChange(get: () => State & Actions, moneyMoved: boolean) {
  get().fetch();
  const { groups, entries } = get();
  void replaceReminders(MUKANDO_REMINDER_PREFIX, mukandoReminders(groups, entries), false);
  if (moneyMoved) {
    useCategoryStore.getState().fetchCategories();
    useTransactionStore.getState().fetchTransactions();
  }
}

export const useMukandoStore = create<State & Actions>((set, get) => ({
  groups: [],
  entries: [],

  fetch: () => set({ groups: listMukando(true), entries: listEntries() }),

  add: g => {
    const id = createMukando(g);
    afterChange(get, false);
    return id;
  },

  pay: (groupId, round, walletId) => {
    const ok = payRound(groupId, round, walletId) != null;
    if (ok) afterChange(get, walletId != null);
    return ok;
  },

  receive: (groupId, walletId, amount) => {
    const ok = receivePayout(groupId, walletId, amount) != null;
    if (ok) afterChange(get, walletId != null);
    return ok;
  },

  undo: entryId => {
    deleteEntry(entryId);
    afterChange(get, true);
  },

  archive: (groupId, archived) => {
    setMukandoArchived(groupId, archived);
    afterChange(get, false);
  },

  remove: groupId => {
    deleteMukando(groupId);
    afterChange(get, true);
  },
}));
