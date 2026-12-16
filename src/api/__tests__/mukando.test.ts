import { initDB, migrateToVersionForTests, SCHEMA_VERSION } from '@/api/db';
import { all, first } from '@/api/sql';
import {
  createMukando,
  currentRound,
  deleteEntry,
  deleteMukando,
  getMukando,
  listEntries,
  listMukando,
  mukandoStatus,
  payRound,
  receivePayout,
  roundDate,
  setMukandoArchived,
  validateMukando,
} from '@/api/mukando';
import { createWallet, walletBalance } from '@/api/wallets';
import { spendByCategory } from '@/features/budget/compute';
import { mukandoReminders } from '@/store/useMukandoStore';

const START = new Date(2026, 9, 31, 12).getTime(); // 31 Oct 2026
const base = { name: ' Family ', contribution: 2000, currency: 'USD' as const, frequency: 'monthly' as const, members: 5, myTurn: 3, startAt: START };

let cash: number;
const setup = () => {
  initDB();
  cash = createWallet({ method: 'cash', currency: 'USD', opening_cents: 10000 });
};

describe('migration v9', () => {
  it('adds the mukando tables to an existing database', () => {
    migrateToVersionForTests(8);
    initDB();
    expect(first<{ user_version: number }>('PRAGMA user_version')!.user_version).toBe(SCHEMA_VERSION);
    expect(all('SELECT * FROM mukando_groups')).toEqual([]);
  });
});

describe('schedule', () => {
  const g = { frequency: 'monthly' as const, start_at: START, members: 5 };
  it('keeps the start day each month, clamped to short months', () => {
    expect([1, 2, 3, 5].map(k => new Date(roundDate(g, k)).toDateString())).toEqual([
      new Date(2026, 9, 31).toDateString(),
      new Date(2026, 10, 30).toDateString(),
      new Date(2026, 11, 31).toDateString(),
      new Date(2027, 1, 28).toDateString(),
    ]);
  });
  it('steps weekly', () => {
    expect(new Date(roundDate({ frequency: 'weekly', start_at: START }, 3)).toDateString()).toBe(new Date(2026, 10, 14).toDateString());
  });
  it('knows the current round', () => {
    expect(currentRound(g, new Date(2026, 9, 30).getTime())).toBe(0);
    expect(currentRound(g, new Date(2026, 9, 31, 8).getTime())).toBe(1);
    expect(currentRound(g, new Date(2026, 11, 16).getTime())).toBe(2);
    expect(currentRound(g, new Date(2028, 0, 1).getTime())).toBe(5);
  });
});

describe('mukando groups', () => {
  beforeEach(setup);

  it('validates', () => {
    expect(validateMukando({ ...base, name: '' })).toBe('Give the group a name');
    expect(validateMukando({ ...base, contribution: 0 })).toBe('Enter the amount each member pays');
    expect(validateMukando({ ...base, members: 1 })).toBe('Members must be between 2 and 50');
    expect(validateMukando({ ...base, myTurn: 6 })).toBe('Your turn must be between 1 and 5');
    expect(validateMukando({ ...base, members: NaN })).toBe('Members must be between 2 and 50');
  });

  it('logs contributions and the payout as saving, not spending', () => {
    const id = createMukando(base);
    expect(getMukando(id)).toMatchObject({ name: 'Family', members: 5, my_turn: 3 });
    expect(payRound(id, 1, cash, 1)).not.toBeNull();
    expect(payRound(id, 1, cash, 2)).toBeNull(); // once per round
    payRound(id, 2, cash, 3);
    expect(walletBalance(cash)).toBe(6000);
    receivePayout(id, cash, undefined, 4);
    expect(walletBalance(cash)).toBe(16000);
    expect(receivePayout(id, cash)).toBeNull();

    const names = new Map(all<{ id: number; name: string }>('SELECT id, name FROM categories').map(c => [c.id, c.name]));
    const exp = all<any>("SELECT category_id, currency, SUM(amount) AS total FROM transactions WHERE type = 'expense' GROUP BY category_id, currency");
    expect(spendByCategory(exp, names, 'USD', 1)).toMatchObject({ spent: 0, saved: 4000 });
    expect(all<{ note: string }>('SELECT note FROM transactions WHERE category_id IS NOT NULL ORDER BY id').map(r => r.note)).toEqual([
      'Family · round 1',
      'Family · round 2',
      'Family payout',
    ]);
  });

  it('works out status: behind, next round, payout due, done', () => {
    const id = createMukando(base);
    const at = (y: number, m: number, d: number) => new Date(y, m, d, 15).getTime();
    const status = (now: number) => mukandoStatus(getMukando(id)!, listEntries(), now);

    expect(status(at(2026, 11, 16))).toMatchObject({ pot: 10000, current: 2, behind: [1, 2], nextToPay: 1, payoutDue: false, done: false });
    payRound(id, 1, null);
    payRound(id, 2, null);
    const s = status(at(2026, 11, 16));
    expect(s).toMatchObject({ behind: [], nextToPay: 3, paidTotal: 4000 });
    expect(new Date(s.nextToPayDate!).getDate()).toBe(31);

    expect(status(at(2026, 11, 31)).payoutDue).toBe(true);
    for (const k of [3, 4, 5]) payRound(id, k, null);
    receivePayout(id, null, 9500);
    expect(status(at(2027, 2, 1))).toMatchObject({ done: true, payoutDue: false, nextToPay: null });
    expect(status(at(2027, 2, 1)).received!.amount).toBe(9500);
  });

  it('undoes entries with their money, archives and deletes', () => {
    const id = createMukando(base);
    const e = payRound(id, 1, cash)!;
    deleteEntry(e);
    expect(walletBalance(cash)).toBe(10000);
    expect(listEntries(id)).toEqual([]);

    payRound(id, 1, cash);
    setMukandoArchived(id, true);
    expect(listMukando()).toEqual([]);
    expect(listMukando(true)).toHaveLength(1);
    deleteMukando(id);
    expect(listMukando(true)).toEqual([]);
    expect(walletBalance(cash)).toBe(10000);
  });
});

describe('mukandoReminders', () => {
  beforeEach(setup);
  it('reminds on the next contribution day and on payout day', () => {
    const id = createMukando(base);
    payRound(id, 1, null);
    payRound(id, 2, null);
    const now = new Date(2026, 11, 16, 12).getTime();
    const r = mukandoReminders(listMukando(true), listEntries(), now);
    expect(r.map(x => [x.identifier, x.title])).toEqual([
      [`mukando-${id}-pay`, 'Family: round 3 is due'],
      [`mukando-${id}-payout`, 'It’s your turn in Family 🎉'],
    ]);
    expect(r[0].trigger).toEqual({ type: 'date', date: new Date(2026, 11, 31, 9).getTime() });
    setMukandoArchived(id, true);
    expect(mukandoReminders(listMukando(true), listEntries(), now)).toEqual([]);
  });
});
