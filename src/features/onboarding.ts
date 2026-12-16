import { openLegacyDatabase } from '@/api/sqliteCompat';

const db = openLegacyDatabase('dark-luxury.db');

/**
 * Create or update the single users row. Going back and forth in onboarding
 * used to insert a new row each time.
 */
export function upsertUser(fields: { userName?: string; primaryCurrency?: 'USD' | 'ZiG' }) {
  db.transaction(tx => {
    tx.executeSql('SELECT id, userName, primaryCurrency FROM users ORDER BY id DESC LIMIT 1', [], (_, { rows }) => {
      const cur = rows._array[0];
      if (cur) {
        tx.executeSql('UPDATE users SET userName = ?, primaryCurrency = ? WHERE id = ?', [
          fields.userName ?? cur.userName,
          fields.primaryCurrency ?? cur.primaryCurrency,
          cur.id,
        ]);
      } else {
        tx.executeSql('INSERT INTO users (userName, primaryCurrency) VALUES (?, ?)', [
          fields.userName ?? 'Guest',
          fields.primaryCurrency ?? 'USD',
        ]);
      }
    });
  });
}

/** Typewriter text for `progress` characters (clamped). */
export const typed = (full: string, progress: number) => full.slice(0, Math.max(0, Math.min(full.length, progress)));
