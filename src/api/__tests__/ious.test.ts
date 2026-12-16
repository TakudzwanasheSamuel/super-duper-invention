import { initDB, migrateToVersionForTests, SCHEMA_VERSION } from '@/api/db';
import { all, first, run } from '@/api/sql';
import {
  createIou,
  deleteIou,
  dueLabel,
  getIou,
  iouTotals,
  listIous,
  listPayments,
  recentPeople,
  recordPayment,
  reopenIou,
  settleIou,
  updateIou,
  validateIou,
} from '@/api/ious';
import { createWallet, walletBalance } from '@/api/wallets';
import { spendByCategory } from '@/features/budget/compute';
import { iouReminders } from '@/store/useIouStore';

let cash: number;
const setup = () => {
  initDB();
  cash = createWallet({ method: 'cash', currency: 'USD', opening_cents: 10000 });
};

const iouTx = () =>
  all<{ type: string; amount: number; note: string; name: string; wallet_id: number }>(
    `SELECT t.type, t.amount, t.note, c.name, t.wallet_id FROM transactions t JOIN categories c ON c.id = t.category_id ORDER BY t.id`,
  );

describe('migration v8', () => {
  it('adds the IOU tables to an existing database', () => {
    migrateToVersionForTests(7);
    initDB();
    expect(first<{ user_version: number }>('PRAGMA user_version')!.user_version).toBe(SCHEMA_VERSION);
    expect(all('SELECT * FROM ious')).toEqual([]);
    expect(all('SELECT * FROM iou_payments')).toEqual([]);
  });
});

describe('IOUs', () => {
  beforeEach(setup);
  it('lending takes money out of the wallet under IOUs, not spending', () => {
    const id = createIou({ person: ' Tendai ', direction: 'lent', amount: 2000, currency: 'USD', walletId: cash });
    expect(getIou(id)).toMatchObject({ person: 'Tendai', remaining: 2000, paid: 0, settled_at: null });
    expect(walletBalance(cash)).toBe(8000);
    expect(iouTx()).toEqual([{ type: 'expense', amount: 2000, note: 'Lent to Tendai', name: 'IOUs', wallet_id: cash }]);

    const names = new Map(all<{ id: number; name: string }>('SELECT id, name FROM categories').map(c => [c.id, c.name]));
    const rows = all<any>("SELECT category_id, currency, SUM(amount) AS total FROM transactions GROUP BY category_id, currency");
    expect(spendByCategory(rows, names, 'USD', 1)).toMatchObject({ spent: 0, saved: 0 });
  });

  it('borrowing brings money in; paying back takes it out', () => {
    const id = createIou({ person: 'Mai', direction: 'borrowed', amount: 5000, currency: 'USD', walletId: cash });
    expect(walletBalance(cash)).toBe(15000);
    expect(recordPayment(id, 2000, cash)).toBe(2000);
    expect(walletBalance(cash)).toBe(13000);
    expect(getIou(id)).toMatchObject({ remaining: 3000, settled_at: null });
    expect(iouTx().map(t => [t.type, t.note])).toEqual([
      ['income', 'Borrowed from Mai'],
      ['expense', 'Paid back Mai'],
    ]);
  });

  it('caps payments at what is left and settles when paid off', () => {
    const id = createIou({ person: 'Tendai', direction: 'lent', amount: 2000, currency: 'USD', walletId: cash });
    recordPayment(id, 500, cash, 100);
    expect(recordPayment(id, 9999, cash, 200)).toBe(1500);
    expect(getIou(id)).toMatchObject({ remaining: 0, settled_at: 200 });
    expect(walletBalance(cash)).toBe(10000);
    expect(recordPayment(id, 100, cash)).toBe(0);
    expect(listPayments(id).map(p => p.amount)).toEqual([1500, 500]);
  });

  it('can record an IOU with no cash moving', () => {
    const id = createIou({ person: 'Rudo', direction: 'borrowed', amount: 300, currency: 'USD', walletId: null });
    recordPayment(id, 300, null);
    expect(iouTx()).toEqual([]);
    expect(getIou(id)!.settled_at).not.toBeNull();
  });

  it('settles, reopens and edits', () => {
    const id = createIou({ person: 'Tendai', direction: 'lent', amount: 2000, currency: 'USD' });
    settleIou(id, 50);
    expect(getIou(id)!.settled_at).toBe(50);
    reopenIou(id);
    expect(getIou(id)!.settled_at).toBeNull();
    updateIou(id, { person: '  ', note: ' bus ', dueAt: 123 });
    expect(getIou(id)).toMatchObject({ person: 'Tendai', note: 'bus', due_at: 123 });
  });

  it('deleting removes every transaction it logged', () => {
    const id = createIou({ person: 'Tendai', direction: 'lent', amount: 2000, currency: 'USD', walletId: cash });
    recordPayment(id, 500, cash);
    run("INSERT INTO transactions (type, amount, currency, rate, timestamp, note) VALUES ('expense', 1, 'USD', 1, 1, 'keep')");
    deleteIou(id);
    expect(listIous()).toEqual([]);
    expect(all('SELECT * FROM iou_payments')).toEqual([]);
    expect(all<{ note: string }>('SELECT note FROM transactions').map(r => r.note)).toEqual(['keep']);
    expect(walletBalance(cash)).toBe(10000);
  });

  it('lists open first by due date, totals what is owed, remembers people', () => {
    const a = createIou({ person: 'A', direction: 'lent', amount: 100, currency: 'USD', timestamp: 1 });
    createIou({ person: 'B', direction: 'lent', amount: 200, currency: 'ZiG', dueAt: 50, timestamp: 2 });
    createIou({ person: 'C', direction: 'borrowed', amount: 300, currency: 'USD', dueAt: 10, timestamp: 3 });
    createIou({ person: 'a', direction: 'borrowed', amount: 50, currency: 'USD', timestamp: 4 });
    settleIou(a);
    expect(listIous().map(i => i.person)).toEqual(['C', 'B', 'a', 'A']);
    expect(iouTotals(listIous())).toEqual({ owedToYou: { USD: 0, ZiG: 200 }, youOwe: { USD: 350, ZiG: 0 } });
    expect(recentPeople()).toEqual(['a', 'C', 'B']);
  });

  it('validates input', () => {
    expect(validateIou({ person: ' ', amount: 1 })).toBe('Who is it with?');
    expect(validateIou({ person: 'x', amount: 0 })).toBe('Enter an amount');
    expect(() => createIou({ person: '', direction: 'lent', amount: 1, currency: 'USD' })).toThrow('Who is it with?');
  });
});

describe('dueLabel', () => {
  const now = new Date(2026, 11, 16, 18).getTime();
  const on = (d: number) => new Date(2026, 11, d, 8).getTime();
  it.each([
    [16, 'Due today', false],
    [17, 'Due tomorrow', false],
    [20, 'Due in 4 days', false],
    [15, '1 day late', true],
    [10, '6 days late', true],
  ])('day %i → %s', (d, text, late) => expect(dueLabel(on(d), now)).toEqual({ text, late }));
  it('is empty without a due date', () => expect(dueLabel(null, now)).toBeNull());
});

describe('iouReminders', () => {
  beforeEach(setup);
  it('schedules 9am on the due day for open future IOUs only', () => {
    const now = new Date(2026, 11, 16, 12).getTime();
    const future = createIou({ person: 'Tendai', direction: 'lent', amount: 2000, currency: 'USD', dueAt: new Date(2026, 11, 20, 12).getTime() });
    createIou({ person: 'Past', direction: 'lent', amount: 1, currency: 'USD', dueAt: new Date(2026, 11, 16, 8).getTime() });
    const done = createIou({ person: 'Done', direction: 'lent', amount: 1, currency: 'USD', dueAt: new Date(2026, 11, 22).getTime() });
    settleIou(done);
    createIou({ person: 'Mai', direction: 'borrowed', amount: 500, currency: 'USD', dueAt: new Date(2026, 11, 18).getTime() });
    const r = iouReminders(listIous(), now);
    expect(r.map(x => x.title)).toEqual(['You owe Mai $5.00', 'Tendai owes you $20.00']);
    expect(r[1]).toMatchObject({ identifier: `iou-${future}`, trigger: { type: 'date', date: new Date(2026, 11, 20, 9).getTime() } });
  });
});
