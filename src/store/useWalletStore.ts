import { create } from 'zustand';
import { getPref, setPref } from '@/api/prefs';
import type { TransferRow } from '@/api/db';
import {
  createTransfer,
  createWallet,
  Currency,
  deleteTransfer,
  listTransfers,
  listWallets,
  NewTransfer,
  reconcileWallet,
  updateWallet,
  WalletWithBalance,
} from '@/api/wallets';
import type { PaymentMethod } from '@/constants/paymentMethods';
import { useTransactionStore } from './useTransactionStore';
import { useCategoryStore } from './useCategoryStore';

const SETUP_KEY = 'wallets.setupDone';

type State = {
  wallets: WalletWithBalance[];
  archived: WalletWithBalance[];
  transfers: TransferRow[];
  /** User has set (or dismissed) starting balances. */
  setupDone: boolean;
};

type Actions = {
  fetch: () => void;
  addWallet: (w: { name?: string; method: PaymentMethod; currency: Currency; balanceCents?: number }) => number;
  renameWallet: (id: number, name: string) => void;
  setArchived: (id: number, archived: boolean) => void;
  /** Set a wallet's balance to what's really in it. */
  reconcile: (id: number, actualCents: number) => void;
  transfer: (t: NewTransfer) => number;
  removeTransfer: (id: number) => TransferRow | null;
  markSetupDone: () => void;
};

/** Anything that changes balances also changes the transaction list (fees). */
function afterChange(get: () => State & Actions) {
  // A transfer fee may have created the "Fees & charges" category.
  useCategoryStore.getState().fetchCategories();
  get().fetch();
  useTransactionStore.getState().fetchTransactions();
}

export const useWalletStore = create<State & Actions>((set, get) => ({
  wallets: [],
  archived: [],
  transfers: [],
  setupDone: false,

  fetch: () => {
    const all = listWallets(true);
    set({
      wallets: all.filter(w => !w.archived),
      archived: all.filter(w => w.archived),
      transfers: listTransfers(30),
      setupDone: getPref(SETUP_KEY) === '1',
    });
  },

  addWallet: ({ name, method, currency, balanceCents }) => {
    const id = createWallet({ name, method, currency, opening_cents: balanceCents ?? 0 });
    get().fetch();
    return id;
  },

  renameWallet: (id, name) => {
    updateWallet(id, { name });
    get().fetch();
  },

  setArchived: (id, archived) => {
    updateWallet(id, { archived: archived ? 1 : 0 });
    get().fetch();
  },

  reconcile: (id, actualCents) => {
    reconcileWallet(id, actualCents);
    afterChange(get);
  },

  transfer: t => {
    const id = createTransfer(t);
    afterChange(get);
    return id;
  },

  removeTransfer: id => {
    const row = deleteTransfer(id);
    afterChange(get);
    return row;
  },

  markSetupDone: () => {
    setPref(SETUP_KEY, '1');
    set({ setupDone: true });
  },
}));
