import { initDB } from '@/api/db';
import { run } from '@/api/sql';
import { createWallet } from '@/api/wallets';
import { buildWrapped, personaFor, wrappedShareText, wrappedToOffer } from '../wrapped';
import { ordinal } from '@/components/insights/WrappedStory';

const cats = () => new Map<number, string>([[1, 'Groceries'], [2, 'Tech'], [3, 'Subscriptions'], [4, 'Transport'], [5, 'Income'], [6, 'Savings']]);
const ctx = () => ({ names: cats(), primary: 'USD' as const, rate: 25 });
const at = (m: number, d: number, h = 12) => new Date(2026, m, d, h).getTime();
const tx = (type: string, amount: number, cat: number | null, ts: number, note = '', currency = 'USD', wallet: number | null = null) =>
  run('INSERT INTO transactions (type, amount, currency, rate, category_id, note, timestamp, wallet_id) VALUES (?, ?, ?, 1, ?, ?, ?, ?)', [
    type, amount, currency, cat, note, ts, wallet,
  ]);

describe('buildWrapped', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2027, 0, 3) });
    initDB();
  });
  afterEach(() => jest.useRealTimers());

  it('tells the story of a month', () => {
    const eco = createWallet({ name: 'EcoCash', method: 'ecocash', currency: 'USD' });
    tx('income', 50000, 5, at(11, 1), 'Salary', 'USD', eco);
    tx('expense', 6000, 1, at(11, 4), 'OK Mart', 'USD', eco);
    tx('expense', 2000, 4, at(11, 4, 18), 'Kombi', 'USD', eco);
    tx('expense', 100000, 1, at(11, 20), 'Mealie-meal bulk', 'ZiG'); // $40 at 25
    tx('expense', 9000, 6, at(11, 21), 'Saved for phone');
    tx('expense', 99999, 6, at(11, 22)); // savings: never "biggest"
    tx('expense', 10000, 1, at(10, 15)); // November

    const w = buildWrapped('2026-12', ctx());
    expect(w).toMatchObject({
      label: 'December 2026',
      spent: 12000,
      income: 50000,
      kept: (50000 - 12000) / 50000,
      change: { pct: 20, direction: 'up' },
      logs: 6,
      daysLogged: 5,
      daysInMonth: 31,
      noSpendDays: 31 - 2,
      top: { name: 'Groceries', cents: 10000 },
      biggest: { label: 'OK Mart', cents: 6000, day: 4 },
      bigDay: { day: 4, cents: 8000 },
      wallet: { name: 'EcoCash', uses: 3 },
      saved: 9000 + 99999,
    });
    expect(w.persona.title).toBe('The Saver');
  });

  it('counts only the days so far in the running month', () => {
    tx('expense', 500, 4, at(11, 31));
    jest.setSystemTime(new Date(2026, 11, 10, 9));
    expect(buildWrapped('2026-12', ctx()).noSpendDays).toBe(10);
  });

  it('handles an empty month', () => {
    const w = buildWrapped('2026-12', ctx());
    expect(w).toMatchObject({ spent: 0, top: null, biggest: null, bigDay: null, wallet: null, kept: null });
    expect(w.persona.title).toBe('Fresh start');
  });
});

describe('personaFor', () => {
  const base = { kept: null, top: null, noSpendDays: 0, daysLogged: 10, daysInMonth: 30, spent: 100 };
  it.each([
    [{ kept: -0.1 }, 'The Rollercoaster'],
    [{ noSpendDays: 12 }, 'The Minimalist'],
    [{ noSpendDays: 25, daysLogged: 5 }, 'The All-Rounder'],
    [{ top: { name: 'Transport', cents: 1, share: 1 } }, 'The Commuter'],
    [{ top: { name: 'Groceries', cents: 1, share: 1 } }, 'The Provider'],
    [{ top: { name: 'Rent', cents: 1, share: 1 } }, 'The Homemaker'],
    [{ top: { name: 'Tech', cents: 1, share: 1 } }, 'Always Online'],
    [{ daysLogged: 28 }, 'The Bookkeeper'],
    [{}, 'The All-Rounder'],
  ])('%j → %s', (over, title) => expect(personaFor({ ...base, ...over }).title).toBe(title));
});

describe('sharing and offering', () => {
  const w = {
    label: 'December 2026', spent: 12000, income: 50000, kept: 0.76, change: { pct: 20, direction: 'up' as const },
    logs: 6, daysLogged: 5, noSpendDays: 29, top: { name: 'Groceries', cents: 10000, share: 0.83 },
    persona: { emoji: '🏦', title: 'The Saver', line: 'Proper discipline.' },
  } as any;

  it('writes a shareable summary, hiding amounts on request', () => {
    expect(wrappedShareText(w, 'USD')).toBe(
      [
        'My December 2026 on myBudget 🏦',
        'The Saver: Proper discipline.',
        'Spent $120.00 (+20% vs last month)',
        'Kept 76% of what came in',
        'Top category: Groceries (83%)',
        'Logged 6 entries on 5 days · 29 no-spend days',
      ].join('\n'),
    );
    expect(wrappedShareText(w, 'USD', true)).toContain('Spent •••• (+20%');
  });

  it('offers last month during the first week only', () => {
    expect(wrappedToOffer(new Date(2027, 0, 3))).toBe('2026-12');
    expect(wrappedToOffer(new Date(2027, 0, 8))).toBeNull();
  });

  it('writes ordinals', () => expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 31].map(ordinal)).toEqual(
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '31st'],
  ));
});
