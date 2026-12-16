import { initDB, SCHEMA_VERSION } from '@/api/db';
import { openLegacyDatabase, isReadStatement } from '@/api/sqliteCompat';
import { getPref, setPref } from '@/api/prefs';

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
