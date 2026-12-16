/** Tiny synchronous helpers over the legacy transaction API. */
import { openLegacyDatabase } from '@/api/sqliteCompat';

const db = openLegacyDatabase('dark-luxury.db');
type Param = string | number | null;

/** Run a read and return its rows ([] on error). */
export function all<T>(sql: string, params: Param[] = []): T[] {
  let out: T[] = [];
  db.transaction(tx => {
    tx.executeSql(sql, params, (_, { rows }) => (out = rows._array), () => true);
  });
  return out;
}

export function first<T>(sql: string, params: Param[] = []): T | null {
  return all<T>(sql, params)[0] ?? null;
}

/** Run a write. Throws on SQL error so callers can't silently lose data. */
export function run(sql: string, params: Param[] = []): void {
  let error: unknown = null;
  db.transaction(tx => {
    tx.executeSql(sql, params, undefined, (_, e) => {
      error = e;
      return true;
    });
  });
  if (error) throw error;
}

/** Insert and return the new row id. */
export function insert(sql: string, params: Param[] = []): number {
  run(sql, params);
  return first<{ id: number }>('SELECT last_insert_rowid() AS id')!.id;
}

let depth = 0;

/** Run several writes atomically. Nested calls join the outer transaction. */
export function atomically<T>(fn: () => T): T {
  if (depth > 0) {
    depth++;
    try {
      return fn();
    } finally {
      depth--;
    }
  }
  run('BEGIN;');
  depth = 1;
  try {
    const out = fn();
    depth = 0;
    run('COMMIT;');
    return out;
  } catch (e) {
    depth = 0;
    try {
      run('ROLLBACK;');
    } catch {
      // nothing to roll back
    }
    throw e;
  }
}
