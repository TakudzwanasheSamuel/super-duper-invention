/**
 * In-memory stand-in for `expo-sqlite`'s synchronous API, backed by sql.js
 * (pure-JS SQLite). Lets store and migration tests run real SQL in Jest.
 *
 * All databases opened with the same name share one in-memory instance, which
 * mirrors how the app opens 'dark-luxury.db' from several modules.
 */
import initSqlJs, { Database, SqlJsStatic } from 'sql.js';

let SQL: SqlJsStatic | null = null;
const dbs = new Map<string, Database>();

export async function initFakeSqlite(): Promise<void> {
  if (SQL) return;
  // The asm.js build is the one that runs inside the React Native Jest
  // environment; silence its one-off deprecation notice.
  const warn = console.warn;
  console.warn = () => {};
  try {
    SQL = await initSqlJs();
  } finally {
    console.warn = warn;
  }
}

function getDb(name: string): Database {
  if (!SQL) throw new Error('fakeSqlite: call initFakeSqlite() first');
  let db = dbs.get(name);
  if (!db) {
    db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON;');
    dbs.set(name, db);
  }
  return db;
}

/** Drop every open database so each test starts from an empty file. */
export function resetFakeSqlite(): void {
  dbs.forEach(db => db.close());
  dbs.clear();
}

type Params = (string | number | null | boolean)[];

function normalise(params: Params = []) {
  return params.map(p => (typeof p === 'boolean' ? (p ? 1 : 0) : p ?? null));
}

export function openDatabaseSync(name: string) {
  return {
    getAllSync<T>(sql: string, params: Params = []): T[] {
      const stmt = getDb(name).prepare(sql);
      try {
        stmt.bind(normalise(params));
        const out: T[] = [];
        while (stmt.step()) out.push(stmt.getAsObject() as T);
        return out;
      } finally {
        stmt.free();
      }
    },
    getFirstSync<T>(sql: string, params: Params = []): T | null {
      return this.getAllSync<T>(sql, params)[0] ?? null;
    },
    runSync(sql: string, params: Params = []) {
      const db = getDb(name);
      db.run(sql, normalise(params));
      const id = db.exec('SELECT last_insert_rowid() AS id')[0]?.values[0][0] as number;
      return { lastInsertRowId: id, changes: db.getRowsModified() };
    },
    execSync(sql: string) {
      getDb(name).exec(sql);
    },
  };
}
