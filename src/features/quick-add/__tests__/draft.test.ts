import { CategoryRow, initDB } from '@/api/db';
import {
  buildTransaction,
  loadMemory,
  QuickAddDraft,
  rememberDraft,
  resolveCategoryId,
  validateDraft,
} from '../draft';
import { setPref } from '@/api/prefs';

const categories: CategoryRow[] = [
  { id: 1, name: 'Groceries', icon_name: 'shopping-cart', type: 'expense' },
  { id: 2, name: 'Transport', icon_name: 'directions-car', type: 'expense' },
  { id: 5, name: 'Income', icon_name: 'attach-money', type: 'income' },
];

const draft = (over: Partial<QuickAddDraft> = {}): QuickAddDraft => ({
  entry: '12.5',
  type: 'expense',
  currency: 'USD',
  method: 'ecocash',
  categoryId: 2,
  note: '  kombi ',
  rate: null,
  ...over,
});

describe('validateDraft', () => {
  it('requires a positive amount', () => {
    expect(validateDraft(draft({ entry: '' }))).toEqual({ ok: false, reason: 'amount' });
    expect(validateDraft(draft({ entry: '0.' }))).toEqual({ ok: false, reason: 'amount' });
    expect(validateDraft(draft())).toEqual({ ok: true });
  });
});

describe('resolveCategoryId', () => {
  it('keeps a valid pick, falls back to first of type, or null', () => {
    expect(resolveCategoryId({ categoryId: 2, type: 'expense' }, categories)).toBe(2);
    expect(resolveCategoryId({ categoryId: 2, type: 'income' }, categories)).toBe(5);
    expect(resolveCategoryId({ categoryId: null, type: 'expense' }, categories)).toBe(1);
    expect(resolveCategoryId({ categoryId: null, type: 'income' }, [])).toBeNull();
  });
});

describe('buildTransaction', () => {
  it('passes the chosen wallet through', () => {
    expect(buildTransaction(draft({ walletId: 9 }), { categories, storedRate: 1 }).wallet_id).toBe(9);
    expect(buildTransaction(draft({ walletId: null }), { categories, storedRate: 1 }).wallet_id).toBeUndefined();
  });

  it('maps the draft to a row', () => {
    expect(buildTransaction(draft(), { categories, storedRate: 26.5, now: 42 })).toEqual({
      type: 'expense',
      amount: 1250,
      currency: 'USD',
      rate: 26.5,
      category_id: 2,
      note: 'kombi',
      payment_method: 'ecocash',
      wallet_id: undefined,
      timestamp: 42,
    });
  });

  it('prefers a per-entry rate and never stores a zero rate', () => {
    expect(buildTransaction(draft({ rate: 30 }), { categories, storedRate: 26.5 }).rate).toBe(30);
    expect(buildTransaction(draft(), { categories, storedRate: 0 }).rate).toBe(1);
  });
});

describe('memory', () => {
  beforeEach(() => initDB());

  it('falls back to primary currency and cash', () => {
    expect(loadMemory('ZiG')).toEqual({
      currency: 'ZiG',
      method: 'cash',
      wallets: { USD: null, ZiG: null },
      expenseCategoryId: null,
      incomeCategoryId: null,
    });
  });

  it('remembers currency, method and per-type category', () => {
    let mem = loadMemory('USD');
    mem = rememberDraft(draft({ currency: 'ZiG', method: 'innbucks' }), 2, mem, 7);
    rememberDraft(draft({ type: 'income' }), 5, mem, 3);
    expect(loadMemory('USD')).toEqual({
      currency: 'USD',
      method: 'ecocash',
      wallets: { USD: 3, ZiG: 7 },
      expenseCategoryId: 2,
      incomeCategoryId: 5,
    });
  });

  it('ignores corrupt or unknown stored values', () => {
    setPref('quickAdd.last', '{not json');
    expect(loadMemory('USD').method).toBe('cash');
    setPref('quickAdd.last', JSON.stringify({ currency: 'EUR', method: 'paypal' }));
    expect(loadMemory('USD')).toMatchObject({ currency: 'USD', method: 'cash' });
  });
});

describe('dateFor & applySuggestion', () => {
  const { dateFor, applySuggestion } = jest.requireActual('../draft');
  it('moves back whole days keeping the time', () => {
    const now = new Date(2027, 0, 1, 14, 5).getTime();
    const d = new Date(dateFor(1, now));
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 31, 14, 5]);
    expect(dateFor(-3, now)).toBe(now);
  });

  it('fills a draft from a suggestion', () => {
    const next = applySuggestion(draft({ type: 'income' }), {
      type: 'expense', amount: 150, currency: 'ZiG', category_id: 2, note: 'Kombi', wallet_id: 4, payment_method: 'cash',
    });
    expect(next).toMatchObject({ type: 'expense', entry: '1.50', currency: 'ZiG', categoryId: 2, note: 'Kombi', walletId: 4, method: 'cash' });
    expect(applySuggestion(draft(), { type: 'expense', amount: 300, currency: 'USD', category_id: null, note: '', wallet_id: null, payment_method: 'x' }))
      .toMatchObject({ entry: '3', method: 'ecocash', walletId: undefined });
  });
});
