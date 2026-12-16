import { initDB } from '@/api/db';
import { all, run } from '@/api/sql';
import { openLegacyDatabase } from '@/api/sqliteCompat';
import {
  convertForTransfer,
  createTransfer,
  createWallet,
  deleteTransfer,
  holdingsByCurrency,
  imtt,
  listTransfers,
  listWallets,
  reconcileWallet,
  resolveWalletId,
  updateWallet,
  walletBalance,
} from '@/api/wallets';

const db = openLegacyDatabase('dark-luxury.db');
const addTx = (type: string, amount: number, currency: string, method: string, walletId: number | null = null) =>
  run(
    'INSERT INTO transactions (type, amount, currency, rate, payment_method, timestamp, wallet_id, note) VALUES (?, ?, ?, 1, ?, ?, ?, ?)',
    [type, amount, currency, method, Date.now(), walletId, ''],
  );

describe('v6 wallet migration', () => {
  it('creates wallets from history and assigns every transaction', () => {
    db.transaction(tx => {
      tx.executeSql('CREATE TABLE users (id INTEGER PRIMARY KEY NOT NULL, userName TEXT NOT NULL, primaryCurrency TEXT NOT NULL)');
      tx.executeSql("INSERT INTO users (userName, primaryCurrency) VALUES ('Taku', 'ZiG')");
      tx.executeSql('CREATE TABLE categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, icon_name TEXT, type TEXT NOT NULL)');
      tx.executeSql(
        `CREATE TABLE transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, amount INTEGER NOT NULL,
          currency TEXT NOT NULL, rate REAL, category_id INTEGER, note TEXT,
          payment_method TEXT CHECK(payment_method IN ('cash','card','ecocash','innbucks','omari','bank')), timestamp INTEGER NOT NULL)`,
      );
      tx.executeSql(
        `INSERT INTO transactions (type, amount, currency, payment_method, timestamp) VALUES
          ('income', 10000, 'USD', 'ecocash', 1), ('expense', 2500, 'USD', 'ecocash', 2),
          ('expense', 900, 'ZiG', 'ecocash', 3), ('expense', 100, 'USD', NULL, 4)`,
      );
      tx.executeSql('PRAGMA user_version = 5;');
    });
    initDB();

    const wallets = listWallets();
    expect(wallets.map(w => w.name).sort()).toEqual(['Cash USD', 'Cash ZiG', 'EcoCash USD', 'EcoCash ZiG']);
    expect(all('SELECT COUNT(*) AS n FROM transactions WHERE wallet_id IS NULL')[0]).toEqual({ n: 0 });
    const byName = Object.fromEntries(wallets.map(w => [w.name, w.balance]));
    expect(byName).toEqual({ 'EcoCash USD': 7500, 'EcoCash ZiG': -900, 'Cash USD': -100, 'Cash ZiG': 0 });
  });

  it('gives a fresh install a cash wallet', () => {
    initDB();
    expect(listWallets().map(w => w.name)).toEqual(['Cash USD']);
  });
});

describe('wallet operations', () => {
  beforeEach(() => initDB());

  it('resolves (and creates once) a wallet per method + currency', () => {
    const a = resolveWalletId('innbucks', 'USD');
    expect(resolveWalletId('innbucks', 'USD')).toBe(a);
    expect(listWallets().find(w => w.id === a)?.name).toBe('InnBucks USD');
  });

  it('reconciles to the real balance without touching history', () => {
    const id = createWallet({ name: 'CBZ', method: 'bank', currency: 'USD' });
    addTx('expense', 3000, 'USD', 'bank', id);
    expect(walletBalance(id)).toBe(-3000);
    reconcileWallet(id, 41250);
    expect(walletBalance(id)).toBe(41250);
    expect(all('SELECT COUNT(*) AS n FROM transactions')[0]).toEqual({ n: 1 });
  });

  it('renames and archives, keeping archived money in holdings', () => {
    const id = createWallet({ method: 'omari', currency: 'USD', opening_cents: 500 });
    updateWallet(id, { name: '  Old phone  ', archived: 1 });
    expect(listWallets().some(w => w.id === id)).toBe(false);
    expect(listWallets(true).find(w => w.id === id)?.name).toBe('Old phone');
    expect(holdingsByCurrency().USD).toBe(500);
  });

  it('counts legacy transactions without a wallet in holdings', () => {
    addTx('income', 700, 'ZiG', 'cash', null);
    expect(holdingsByCurrency()).toEqual({ USD: 0, ZiG: 700 });
  });
});

describe('transfers', () => {
  let eco: number;
  let cash: number;
  let zig: number;
  beforeEach(() => {
    initDB();
    eco = createWallet({ method: 'ecocash', currency: 'USD', opening_cents: 10000 });
    cash = resolveWalletId('cash', 'USD');
    zig = createWallet({ method: 'bank', currency: 'ZiG' });
  });

  it('moves money without changing total holdings, and logs the fee as spending', () => {
    const before = holdingsByCurrency().USD;
    const id = createTransfer({ from: eco, to: cash, amountFrom: 5000, amountTo: 5000, feeCents: 125, note: 'Cash out' });
    expect(walletBalance(eco)).toBe(10000 - 5000 - 125);
    expect(walletBalance(cash)).toBe(5000);
    expect(holdingsByCurrency().USD).toBe(before - 125);
    const fee = all<any>("SELECT t.amount, c.name FROM transactions t JOIN categories c ON c.id = t.category_id WHERE t.note = 'Transfer fee'");
    expect(fee).toEqual([{ amount: 125, name: 'Fees & charges' }]);
    expect(listTransfers()[0]).toMatchObject({ id, note: 'Cash out', amount_from: 5000 });
  });

  it('converts currency (buying ZiG with USD)', () => {
    const amountTo = convertForTransfer(2000, 'USD', 'ZiG', 26.8);
    createTransfer({ from: eco, to: zig, amountFrom: 2000, amountTo });
    expect(walletBalance(zig)).toBe(53600);
    expect(convertForTransfer(53600, 'ZiG', 'USD', 26.8)).toBe(2000);
    expect(convertForTransfer(100, 'USD', 'USD', 26.8)).toBe(100);
  });

  it('deleting a transfer also removes its fee', () => {
    const id = createTransfer({ from: eco, to: cash, amountFrom: 1000, amountTo: 1000, feeCents: 20 });
    const row = deleteTransfer(id);
    expect(row?.amount_from).toBe(1000);
    expect(walletBalance(eco)).toBe(10000);
    expect(all('SELECT COUNT(*) AS n FROM transactions')[0]).toEqual({ n: 0 });
    expect(deleteTransfer(id)).toBeNull();
  });

  it('rejects invalid transfers atomically', () => {
    expect(() => createTransfer({ from: eco, to: eco, amountFrom: 1, amountTo: 1 })).toThrow('different');
    expect(() => createTransfer({ from: eco, to: cash, amountFrom: 0, amountTo: 1 })).toThrow('above 0');
    expect(() => createTransfer({ from: eco, to: 9999, amountFrom: 5, amountTo: 5, feeCents: 1 })).toThrow();
    expect(all('SELECT COUNT(*) AS n FROM transactions')[0]).toEqual({ n: 0 });
  });

  it('computes IMTT at 2%', () => {
    expect(imtt(10000)).toBe(200);
    expect(imtt(125)).toBe(3);
  });
});

describe('frequentTransactions', () => {
  const { frequentTransactions } = jest.requireActual('@/api/queries');
  beforeEach(() => initDB());
  it('ranks repeats and skips app-generated rows and old ones', () => {
    const ins = (note: string, amount: number, ts: number) =>
      run("INSERT INTO transactions (type, amount, currency, rate, payment_method, timestamp, note) VALUES ('expense', ?, 'USD', 1, 'cash', ?, ?)", [amount, ts, note]);
    const now = Date.now();
    ins('Kombi', 150, now - 1000);
    ins(' kombi ', 150, now - 2000);
    ins('Bread', 100, now - 500);
    ins('Saved for Phone', 5000, now);
    ins('Transfer fee', 40, now);
    ins('Rent', 25000, now - 90 * 864e5);
    const out = frequentTransactions(now - 60 * 864e5);
    expect(out.map((s: any) => [s.note, s.uses])).toEqual([
      ['Kombi', 2],
      ['Bread', 1],
    ]);
  });
});
