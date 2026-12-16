import { initDB } from '@/api/db';
import { listIous } from '@/api/ious';
import { all, atomically, run } from '@/api/sql';
import { createWallet, walletBalance } from '@/api/wallets';
import { evenShares, planSplit, saveSplit } from '../split';

describe('evenShares', () => {
  it.each([
    [1000, 1, [500, 500]],
    [1000, 2, [334, 333, 333]],
    [1001, 3, [251, 250, 250, 250]],
    [2, 3, [1, 1, 0, 0]],
  ])('%i between you and %i others', (total, others, expected) => {
    expect(evenShares(total, others)).toEqual(expected);
    expect(evenShares(total, others).reduce((a, b) => a + b, 0)).toBe(total);
  });
  it('handles nothing to split', () => expect(evenShares(0, 2)).toEqual([0, 0, 0]));
});

describe('planSplit', () => {
  it('splits evenly with you taking the odd cent', () => {
    expect(planSplit(1000, [{ person: ' Tendai ' }, { person: 'Mai' }], 'even')).toEqual({
      mine: 334,
      shares: [
        { person: 'Tendai', cents: 333 },
        { person: 'Mai', cents: 333 },
      ],
      owedToYou: 666,
    });
  });
  it('gives you what is left in custom mode', () => {
    expect(planSplit(1500, [{ person: 'Tendai', cents: 800 }], 'custom')).toEqual({
      mine: 700,
      shares: [{ person: 'Tendai', cents: 800 }],
      owedToYou: 800,
    });
    expect(planSplit(1500, [{ person: 'Tendai', cents: 1500 }], 'custom')).toMatchObject({ mine: 0 });
  });
  it.each([
    [0, [{ person: 'A' }], 'even', 'Enter the total'],
    [100, [{ person: ' ' }], 'even', 'Add who you split it with'],
    [100, [{ person: 'A' }, { person: 'a' }], 'even', 'Each person only once'],
    [100, [{ person: 'A', cents: 0 }], 'custom', 'Give everyone an amount'],
    [100, [{ person: 'A', cents: 101 }], 'custom', 'Shares add up to more than the total'],
  ] as const)('rejects %i %j %s', (total, people, mode, error) => {
    expect(planSplit(total, [...people], mode)).toEqual({ error });
  });
});

describe('saveSplit', () => {
  let eco: number;
  beforeEach(() => {
    initDB();
    eco = createWallet({ method: 'ecocash', currency: 'USD', opening_cents: 5000 });
  });

  it('logs your share as spending and an IOU per person, all from one wallet', () => {
    const food = all<{ id: number }>("SELECT id FROM categories WHERE type = 'expense' LIMIT 1")[0].id;
    saveSplit({ total: 3000, walletId: eco, categoryId: food, note: 'Pizza', people: [{ person: 'Tendai' }, { person: 'Mai' }], mode: 'even', timestamp: 7 });
    expect(walletBalance(eco)).toBe(2000);
    expect(all<any>('SELECT amount, note, category_id FROM transactions ORDER BY id')).toEqual([
      { amount: 1000, note: 'Pizza (my share)', category_id: food },
      { amount: 1000, note: 'Lent to Tendai', category_id: expect.any(Number) },
      { amount: 1000, note: 'Lent to Mai', category_id: expect.any(Number) },
    ]);
    expect(listIous().map(i => [i.person, i.amount, i.note, i.direction])).toEqual([
      ['Mai', 1000, 'Share of Pizza', 'lent'],
      ['Tendai', 1000, 'Share of Pizza', 'lent'],
    ]);
  });

  it('skips your expense when your share is zero, and is all-or-nothing', () => {
    saveSplit({ total: 1000, walletId: eco, categoryId: null, note: '', people: [{ person: 'A', cents: 1000 }], mode: 'custom' });
    expect(all('SELECT * FROM transactions WHERE note LIKE ?', ['%share%'])).toEqual([]);
    expect(listIous()[0].note).toBe('Share of a bill');
    expect(() => saveSplit({ total: 1000, walletId: 999, categoryId: null, note: '', people: [{ person: 'B' }], mode: 'even' })).toThrow(
      'Wallet not found',
    );
    expect(listIous()).toHaveLength(1);
  });
});

describe('atomically', () => {
  beforeEach(() => initDB());
  it('nests inside an outer transaction and rolls back everything', () => {
    expect(() =>
      atomically(() => {
        run("INSERT INTO app_prefs (key, value) VALUES ('a', '1')");
        atomically(() => run("INSERT INTO app_prefs (key, value) VALUES ('b', '1')"));
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(all("SELECT * FROM app_prefs WHERE key IN ('a', 'b')")).toEqual([]);
    atomically(() => atomically(() => run("INSERT INTO app_prefs (key, value) VALUES ('c', '1')")));
    expect(all("SELECT key FROM app_prefs WHERE key = 'c'")).toEqual([{ key: 'c' }]);
  });
});
