import type { TransactionRow, CategoryRow } from '@/api/db';
import { getPref, setPref } from '@/api/prefs';
import { isPaymentMethod, PaymentMethod } from '@/constants/paymentMethods';
import { entryToCents } from './amountEntry';

export type Currency = 'USD' | 'ZiG';
export type TxType = 'income' | 'expense';

export type QuickAddDraft = {
  entry: string;
  type: TxType;
  currency: Currency;
  method: PaymentMethod;
  categoryId: number | null;
  note: string;
  /** Override for this entry only; falls back to the stored rate. */
  rate: number | null;
};

export type ValidationResult = { ok: true } | { ok: false; reason: 'amount' };

export function validateDraft(d: QuickAddDraft): ValidationResult {
  return entryToCents(d.entry) > 0 ? { ok: true } : { ok: false, reason: 'amount' };
}

/** Choose a category: the user's pick if it still exists for this type, else the first of that type. */
export function resolveCategoryId(
  d: Pick<QuickAddDraft, 'categoryId' | 'type'>,
  categories: CategoryRow[],
): number | null {
  const ofType = categories.filter(c => c.type === d.type);
  if (d.categoryId != null && ofType.some(c => c.id === d.categoryId)) return d.categoryId;
  return ofType[0]?.id ?? null;
}

export function buildTransaction(
  d: QuickAddDraft,
  ctx: { categories: CategoryRow[]; storedRate: number; now?: number },
): Omit<TransactionRow, 'id'> {
  const rate = d.rate && d.rate > 0 ? d.rate : ctx.storedRate > 0 ? ctx.storedRate : 1;
  return {
    type: d.type,
    amount: entryToCents(d.entry),
    currency: d.currency,
    rate,
    category_id: resolveCategoryId(d, ctx.categories),
    note: d.note.trim(),
    payment_method: d.method,
    timestamp: ctx.now ?? Date.now(),
  };
}

// ---- Remembered choices -------------------------------------------------

const PREF_KEY = 'quickAdd.last';

export type QuickAddMemory = {
  currency: Currency;
  method: PaymentMethod;
  expenseCategoryId: number | null;
  incomeCategoryId: number | null;
};

export function loadMemory(primary: Currency): QuickAddMemory {
  const fallback: QuickAddMemory = {
    currency: primary,
    method: 'cash',
    expenseCategoryId: null,
    incomeCategoryId: null,
  };
  try {
    const raw = getPref(PREF_KEY);
    if (!raw) return fallback;
    const p = JSON.parse(raw);
    return {
      currency: p.currency === 'ZiG' || p.currency === 'USD' ? p.currency : fallback.currency,
      method: isPaymentMethod(p.method) ? p.method : fallback.method,
      expenseCategoryId: typeof p.expenseCategoryId === 'number' ? p.expenseCategoryId : null,
      incomeCategoryId: typeof p.incomeCategoryId === 'number' ? p.incomeCategoryId : null,
    };
  } catch {
    return fallback;
  }
}

export function rememberDraft(d: QuickAddDraft, savedCategoryId: number | null, prev: QuickAddMemory) {
  const next: QuickAddMemory = {
    ...prev,
    currency: d.currency,
    method: d.method,
    ...(d.type === 'expense'
      ? { expenseCategoryId: savedCategoryId }
      : { incomeCategoryId: savedCategoryId }),
  };
  setPref(PREF_KEY, JSON.stringify(next));
  return next;
}
