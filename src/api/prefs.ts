import { openLegacyDatabase } from '@/api/sqliteCompat';

const db = openLegacyDatabase('dark-luxury.db');

/** Read a preference synchronously. Returns `fallback` when unset or unreadable. */
export function getPref(key: string, fallback: string | null = null): string | null {
  let value: string | null = fallback;
  db.transaction(tx => {
    tx.executeSql(
      'SELECT value FROM app_prefs WHERE key = ?',
      [key],
      (_, { rows }) => {
        if (rows._array.length > 0) value = rows._array[0].value;
      },
      () => true,
    );
  });
  return value;
}

/** Upsert a preference. */
export function setPref(key: string, value: string): void {
  db.transaction(tx => {
    tx.executeSql(
      'INSERT INTO app_prefs (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
      undefined,
      () => true,
    );
  });
}
