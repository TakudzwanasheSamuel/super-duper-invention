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
  /** Chosen wallet; null = the store resolves/creates one for method + currency. */
  walletId?: number | null;
  categoryId: number | null;
  note: string;
  /** 0 = today, 1 = yesterday... Keeps the current time of day. */
  daysAgo?: number;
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
    wallet_id: d.walletId ?? undefined,
    timestamp: dateFor(d.daysAgo ?? 0, ctx.now ?? Date.now()),
  };
}

// ---- Remembered choices -------------------------------------------------

const PREF_KEY = 'quickAdd.last';

export type QuickAddMemory = {
  currency: Currency;
  method: PaymentMethod;
  /** Last wallet used per currency. */
  wallets: { USD: number | null; ZiG: number | null };
  expenseCategoryId: number | null;
  incomeCategoryId: number | null;
};

export function loadMemory(primary: Currency): QuickAddMemory {
  const fallback: QuickAddMemory = {
    currency: primary,
    method: 'cash',
    wallets: { USD: null, ZiG: null },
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
      wallets: {
        USD: typeof p.wallets?.USD === 'number' ? p.wallets.USD : null,
        ZiG: typeof p.wallets?.ZiG === 'number' ? p.wallets.ZiG : null,
      },
      expenseCategoryId: typeof p.expenseCategoryId === 'number' ? p.expenseCategoryId : null,
      incomeCategoryId: typeof p.incomeCategoryId === 'number' ? p.incomeCategoryId : null,
    };
  } catch {
    return fallback;
  }
}

export function rememberDraft(
  d: QuickAddDraft,
  savedCategoryId: number | null,
  prev: QuickAddMemory,
  savedWalletId?: number | null,
) {
  const next: QuickAddMemory = {
    ...prev,
    currency: d.currency,
    method: d.method,
    wallets: { ...prev.wallets, [d.currency]: savedWalletId ?? prev.wallets[d.currency] },
    ...(d.type === 'expense'
      ? { expenseCategoryId: savedCategoryId }
      : { incomeCategoryId: savedCategoryId }),
  };
  setPref(PREF_KEY, JSON.stringify(next));
  return next;
}

/** `now` moved back by whole days, keeping the time of day. */
export function dateFor(daysAgo: number, now: number = Date.now()): number {
  const d = new Date(now);
  d.setDate(d.getDate() - Math.max(0, Math.floor(daysAgo)));
  return d.getTime();
}

export type SuggestionLike = {
  type: TxType;
  amount: number;
  currency: Currency;
  category_id: number | null;
  note: string;
  wallet_id: number | null;
  payment_method: string;
};

/** Fill a draft from a repeated spend; the user still taps Log to save it. */
export function applySuggestion(d: QuickAddDraft, s: SuggestionLike): QuickAddDraft {
  return {
    ...d,
    type: s.type,
    entry: (s.amount / 100).toFixed(2).replace(/\.00$/, ''),
    currency: s.currency,
    categoryId: s.category_id,
    note: s.note,
    walletId: s.wallet_id ?? undefined,
    method: isPaymentMethod(s.payment_method) ? s.payment_method : d.method,
  };
}
