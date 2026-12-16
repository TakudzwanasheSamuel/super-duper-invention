import { TransactionRow } from '@/api/db';
import {
  computeNetBalance,
  computeTodaySpend,
  convertAmountCents,
  formatCompactNumber,
  formatCurrency,
  formatShare,
  isNonSpendCategoryName,
  startOfCurrentMonth,
} from '../finance';

const tx = (over: Partial<TransactionRow>): TransactionRow => ({
  id: 1,
  type: 'expense',
  amount: 1000,
  currency: 'USD',
  rate: 1,
  category_id: null,
  note: '',
  payment_method: 'cash',
  timestamp: Date.now(),
  ...over,
});

describe('formatCurrency', () => {
  it('formats USD and ZiG with separators', () => {
    expect(formatCurrency(1234.5, 'USD')).toBe('$1,234.50');
    expect(formatCurrency(1234.5, 'ZiG')).toBe('ZiG 1,234.50');
  });

  it('prefixes negatives and optionally positives', () => {
    expect(formatCurrency(-3, 'USD')).toBe('-$3.00');
    expect(formatCurrency(3, 'USD', { showSign: true })).toBe('+$3.00');
    expect(formatCurrency(0, 'USD', { showSign: true })).toBe('$0.00');
  });

  it('treats non-finite numbers as zero', () => {
    expect(formatCurrency(NaN, 'USD')).toBe('$0.00');
    expect(formatCurrency(Infinity, 'ZiG')).toBe('ZiG 0.00');
  });
});

describe('formatCompactNumber', () => {
  it.each([
    [999, '999'],
    [1234, '1.2k'],
    [1_234_567, '1.2M'],
    [-2500, '-2.5k'],
    [NaN, '0'],
  ])('%p -> %p', (input, expected) => {
    expect(formatCompactNumber(input)).toBe(expected);
  });
});

describe('isNonSpendCategoryName', () => {
  it('matches savings/transfer case-insensitively', () => {
    expect(isNonSpendCategoryName(' Savings ')).toBe(true);
    expect(isNonSpendCategoryName('TRANSFER')).toBe(true);
    expect(isNonSpendCategoryName('Groceries')).toBe(false);
    expect(isNonSpendCategoryName(undefined)).toBe(false);
  });
});

describe('convertAmountCents', () => {
  it('leaves same-currency amounts alone', () => {
    expect(convertAmountCents(500, 'USD', 'USD', 26)).toBe(500);
  });
  it('converts ZiG to USD by dividing and USD to ZiG by multiplying', () => {
    expect(convertAmountCents(2600, 'ZiG', 'USD', 26)).toBe(100);
    expect(convertAmountCents(100, 'USD', 'ZiG', 26)).toBe(2600);
  });
  it('ignores invalid rates', () => {
    expect(convertAmountCents(100, 'USD', 'ZiG', 0)).toBe(100);
    expect(convertAmountCents(100, 'USD', 'ZiG', -1)).toBe(100);
  });
});

describe('computeNetBalance', () => {
  it('adds income, subtracts expense, across currencies', () => {
    const rows = [
      tx({ type: 'income', amount: 10000 }),
      tx({ type: 'expense', amount: 2600, currency: 'ZiG' }),
    ];
    expect(computeNetBalance(rows, 'USD', 26)).toBe(99);
  });
});

describe('computeTodaySpend', () => {
  it('only counts expenses from today', () => {
    const yesterday = Date.now() - 36 * 60 * 60 * 1000;
    const rows = [
      tx({ amount: 500 }),
      tx({ amount: 700, timestamp: yesterday }),
      tx({ type: 'income', amount: 9999 }),
    ];
    expect(computeTodaySpend(rows, 'USD', 1)).toBe(5);
  });
});

describe('startOfCurrentMonth', () => {
  it('returns midnight on the 1st', () => {
    const d = new Date(startOfCurrentMonth());
    expect(d.getDate()).toBe(1);
    expect(d.getHours()).toBe(0);
    expect(d.getMinutes()).toBe(0);
  });
});

describe('formatShare', () => {
  it.each([
    [0, '0%'],
    [0.003, '<1%'],
    [0.25, '25%'],
    [1, '100%'],
    [NaN, '0%'],
  ])('%p -> %p', (share, out) => expect(formatShare(share)).toBe(out));
});
