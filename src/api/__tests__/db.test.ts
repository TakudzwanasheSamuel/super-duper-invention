import { initDB, SCHEMA_VERSION } from '@/api/db';
import { openLegacyDatabase, isReadStatement } from '@/api/sqliteCompat';
import { getPref, setPref } from '@/api/prefs';
import { expenseByDay, expenseByMonth, searchTransactions } from '@/api/queries';

const db = openLegacyDatabase('dark-luxury.db');

function query<T = any>(sql: string, params: any[] = []): T[] {
  let out: T[] = [];
  db.transaction(tx => {
    tx.executeSql(sql, params, (_, { rows }) => {
      out = rows._array;
    });
  });
  return out;
}

describe('isReadStatement', () => {
  it.each([
    ['SELECT 1', true],
    ['  select * from x', true],
    ['WITH a AS (SELECT 1) SELECT * FROM a', true],
    ['PRAGMA user_version;', true],
    ['PRAGMA user_version = 3;', false],
    ['INSERT INTO t (a) VALUES (1) RETURNING id', true],
    ['INSERT INTO t (a) VALUES (1)', false],
    ['UPDATE t SET a = 1', false],
  ])('%p -> %p', (sql, expected) => {
    expect(isReadStatement(sql)).toBe(expected);
  });
});

describe('migrations', () => {
  it('stamps the schema version', () => {
    initDB();
    expect(query('PRAGMA user_version')[0].user_version).toBe(SCHEMA_VERSION);
  });

  it('is idempotent across launches and seeds categories once', () => {
    initDB();
    initDB();
    initDB();
    expect(query('SELECT COUNT(*) AS n FROM categories')[0].n).toBe(6);
  });

  it('skips already-applied migrations', () => {
    initDB();
    // A migration that re-ran would hit this duplicate and fail loudly; make
    // sure a second launch leaves the version untouched instead.
    db.transaction(tx => tx.executeSql('PRAGMA user_version = 999;'));
    initDB();
    expect(query('PRAGMA user_version')[0].user_version).toBe(999);
  });
});

describe('prefs', () => {
  beforeEach(() => initDB());

  it('returns the fallback when unset', () => {
    expect(getPref('theme', 'dark')).toBe('dark');
  });

  it('upserts values', () => {
    setPref('theme', 'light');
    setPref('theme', 'system');
    expect(getPref('theme')).toBe('system');
  });
});

describe('v4 payment-method migration', () => {
  it('keeps existing rows when upgrading from v3 and accepts mobile money', () => {
    // Build a v3 database by hand: old CHECK constraint with only card/cash.
    db.transaction(tx => {
      tx.executeSql('CREATE TABLE users (id INTEGER PRIMARY KEY NOT NULL, userName TEXT NOT NULL, primaryCurrency TEXT NOT NULL)');
      tx.executeSql(
        `CREATE TABLE categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, icon_name TEXT, type TEXT NOT NULL)`,
      );
      tx.executeSql(
        `CREATE TABLE transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, amount INTEGER NOT NULL,
          currency TEXT NOT NULL, rate REAL, category_id INTEGER, note TEXT,
          payment_method TEXT CHECK(payment_method IN ('card', 'cash')), timestamp INTEGER NOT NULL)`,
      );
      tx.executeSql(
        `INSERT INTO transactions (type, amount, currency, rate, category_id, note, payment_method, timestamp)
         VALUES ('expense', 1234, 'USD', 1, NULL, 'bread', 'cash', 10), ('income', 50000, 'ZiG', 26, NULL, '', 'card', 20)`,
      );
      tx.executeSql('PRAGMA user_version = 3;');
    });

    initDB();

    expect(query('PRAGMA user_version')[0].user_version).toBe(SCHEMA_VERSION);
    expect(query('SELECT id, amount, note, payment_method FROM transactions ORDER BY id')).toEqual([
      { id: 1, amount: 1234, note: 'bread', payment_method: 'cash' },
      { id: 2, amount: 50000, note: '', payment_method: 'card' },
    ]);

    db.transaction(tx =>
      tx.executeSql(
        `INSERT INTO transactions (type, amount, currency, payment_method, timestamp) VALUES ('expense', 300, 'USD', 'ecocash', 30)`,
      ),
    );
    expect(query("SELECT COUNT(*) AS n FROM transactions WHERE payment_method = 'ecocash'")[0].n).toBe(1);
    expect(query("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'transactions'").length).toBe(3);
  });

  it('rejects unknown payment methods', () => {
    initDB();
    let failed = false;
    db.transaction(tx =>
      tx.executeSql(
        `INSERT INTO transactions (type, amount, currency, payment_method, timestamp) VALUES ('expense', 1, 'USD', 'paypal', 1)`,
        [],
        undefined,
        () => {
          failed = true;
          return true;
        },
      ),
    );
    expect(failed).toBe(true);
  });

  it('rolls back a failed migration instead of half-applying it', () => {
    // A v3 DB whose transactions table is missing a column the copy needs.
    db.transaction(tx => {
      tx.executeSql('CREATE TABLE categories (id INTEGER PRIMARY KEY, name TEXT, icon_name TEXT, type TEXT)');
      tx.executeSql('CREATE TABLE transactions (id INTEGER PRIMARY KEY, amount INTEGER)');
      tx.executeSql('INSERT INTO transactions (amount) VALUES (77)');
      tx.executeSql('PRAGMA user_version = 3;');
    });
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});

    initDB();

    expect(query('PRAGMA user_version')[0].user_version).toBe(3);
    expect(query('SELECT amount FROM transactions')).toEqual([{ amount: 77 }]);
    expect(query("SELECT name FROM sqlite_master WHERE name = 'transactions_v4'")).toEqual([]);
    spy.mockRestore();
  });
});

describe('insight queries', () => {
  const insert = (type: string, amount: number, ts: number, note = '', method = 'cash', cat: number | null = 1) =>
    db.transaction(tx =>
      tx.executeSql(
        'INSERT INTO transactions (type, amount, currency, rate, category_id, note, payment_method, timestamp) VALUES (?, ?, ?, 1, ?, ?, ?, ?)',
        [type, amount, 'USD', cat, note, method, ts],
      ),
    );

  beforeEach(() => {
    initDB();
    insert('expense', 100, new Date(2026, 10, 30, 23).getTime(), 'Kombi fare', 'cash', 4);
    insert('expense', 200, new Date(2026, 11, 1, 1).getTime(), 'Bread', 'ecocash', 1);
    insert('expense', 300, new Date(2026, 11, 4, 12).getTime(), '50% off sale', 'card', 1);
    insert('income', 900, new Date(2026, 11, 5, 9).getTime(), 'Salary', 'bank', 5);
  });

  it('groups expenses by local month and day', () => {
    const months = expenseByMonth(0, Date.now() * 2);
    expect(months.map((r: any) => [r.month, r.total]).sort()).toEqual([
      ['2026-11', 100],
      ['2026-12', 500],
    ]);
    const days = expenseByDay(new Date(2026, 11, 1).getTime(), new Date(2027, 0, 1).getTime());
    expect(days.map((r: any) => [r.day, r.weekday, r.total])).toEqual([
      ['2026-12-01', 2, 200],
      ['2026-12-04', 5, 300],
    ]);
  });

  it('searches notes and category names, with filters and paging', () => {
    expect(searchTransactions({ search: 'bread' }).map((t: any) => t.note)).toEqual(['Bread']);
    expect(searchTransactions({ search: 'groc' }).map((t: any) => t.note)).toEqual(['50% off sale', 'Bread']);
    expect(searchTransactions({ search: '%' }).map((t: any) => t.note)).toEqual(['50% off sale']);
    expect(searchTransactions({ type: 'income' }).map((t: any) => t.note)).toEqual(['Salary']);
    expect(searchTransactions({ method: 'card' })).toHaveLength(1);
    expect(searchTransactions({ limit: 2 }).map((t: any) => t.note)).toEqual(['Salary', '50% off sale']);
    expect(searchTransactions({ limit: 2, offset: 2 }).map((t: any) => t.note)).toEqual(['Bread', 'Kombi fare']);
    expect(searchTransactions({ from: new Date(2026, 11, 2).getTime(), to: new Date(2026, 11, 5).getTime() })).toHaveLength(1);
  });
});
