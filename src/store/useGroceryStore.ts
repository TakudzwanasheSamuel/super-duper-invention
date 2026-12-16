import { create } from 'zustand';
import { PaymentMethod } from '@/constants/paymentMethods';
import { convertAmountCents } from '@/utils/finance';
import { GroceryItemRow } from '@/api/db';
import { all, atomically, insert, run } from '@/api/sql';
import { deletePrices, recordPrice } from '@/api/prices';
import { useTransactionStore } from './useTransactionStore';
import { useCategoryStore } from './useCategoryStore';
import { useUserStore } from './useUserStore';
import { useRateStore } from './useRateStore';
import { useWalletStore } from './useWalletStore';

type State = {
  groceryItems: GroceryItemRow[];
  /** Bumped whenever prices are recorded, so price views refresh. */
  pricesVersion: number;
};

type Actions = {
  fetchGroceryItems: () => void;
  addGroceryItem: (item: Omit<GroceryItemRow, 'id' | 'is_checked'>) => number;
  updateGroceryItem: (item: GroceryItemRow) => void;
  deleteGroceryItem: (id: number) => void;
  resetList: () => void;
  /**
   * Logs ticked items as one Groceries expense (from a wallet when given),
   * saves today's prices (and shop) for each, and unticks them.
   * Returns the transaction id.
   */
  finalizeShopping: (opts?: { method?: PaymentMethod; walletId?: number | null; store?: string }) => number | null;
};

export const useGroceryStore = create<State & Actions>((set, get) => ({
  groceryItems: [],
  pricesVersion: 0,

  fetchGroceryItems: () => {
    const rows = all<Omit<GroceryItemRow, 'is_checked'> & { is_checked: number }>('SELECT * FROM grocery_items ORDER BY id');
    set({ groceryItems: rows.map(item => ({ ...item, is_checked: !!item.is_checked })) });
  },

  addGroceryItem: item => {
    const id = atomically(() => {
      const newId = insert('INSERT INTO grocery_items (name, default_price, currency) VALUES (?, ?, ?)', [
        item.name,
        item.default_price,
        item.currency,
      ]);
      recordPrice(newId, item.default_price, item.currency);
      return newId;
    });
    set(s => ({ pricesVersion: s.pricesVersion + 1 }));
    get().fetchGroceryItems();
    return id;
  },

  updateGroceryItem: item => {
    atomically(() => {
      run('UPDATE grocery_items SET name = ?, default_price = ?, currency = ?, is_checked = ? WHERE id = ?', [
        item.name,
        item.default_price,
        item.currency,
        item.is_checked ? 1 : 0,
        item.id,
      ]);
      if (recordPrice(item.id, item.default_price, item.currency)) set(s => ({ pricesVersion: s.pricesVersion + 1 }));
    });
    get().fetchGroceryItems();
  },

  deleteGroceryItem: id => {
    atomically(() => {
      deletePrices(id);
      run('DELETE FROM grocery_items WHERE id = ?', [id]);
    });
    get().fetchGroceryItems();
  },

  resetList: () => {
    run('UPDATE grocery_items SET is_checked = 0');
    get().fetchGroceryItems();
  },

  finalizeShopping: opts => {
    const { groceryItems } = get();
    const { addTransaction } = useTransactionStore.getState();
    const { categories } = useCategoryStore.getState();
    const { primaryCurrency } = useUserStore.getState();
    const { lastRate } = useRateStore.getState();

    const checkedItems = groceryItems.filter(item => item.is_checked);
    if (checkedItems.length === 0) return null;

    const wallet =
      opts?.walletId != null ? useWalletStore.getState().wallets.find(w => w.id === opts.walletId) : undefined;
    const currency = wallet?.currency ?? primaryCurrency;

    // Items can be priced in either currency; total in the paying currency.
    const total = checkedItems.reduce(
      (sum, item) => sum + convertAmountCents(item.default_price, item.currency, currency, lastRate || 1),
      0,
    );

    const groceriesCategory =
      categories.find(c => c.name === 'Groceries' && c.type === 'expense') ??
      categories.find(c => c.type === 'expense') ??
      null;

    const store = opts?.store?.trim() ?? '';
    const now = Date.now();
    const id = addTransaction({
      type: 'expense',
      amount: total,
      currency,
      rate: lastRate || 1.0,
      category_id: groceriesCategory ? groceriesCategory.id : null,
      note: store ? `Groceries at ${store}` : 'Grocery Shopping',
      payment_method: wallet?.method ?? opts?.method ?? 'cash',
      wallet_id: wallet?.id,
      timestamp: now,
    });

    atomically(() => {
      for (const item of checkedItems) recordPrice(item.id, item.default_price, item.currency, store, now);
    });
    set(s => ({ pricesVersion: s.pricesVersion + 1 }));
    get().resetList();
    return id;
  },
}));
