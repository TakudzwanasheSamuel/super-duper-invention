/**
 * Aggregate queries that run over *all* transactions in SQL, rather than the
 * 50-row page held in the transaction store. Use these for balances, month
 * totals and budgets so figures stay right as history grows.
 */
import { openLegacyDatabase } from '@/api/sqliteCompat';

const db = openLegacyDatabase('dark-luxury.db');

export type Currency = 'USD' | 'ZiG';

function all<T>(sql: string, params: (string | number)[] = []): T[] {
  let out: T[] = [];
  db.transaction(tx => {
    tx.executeSql(
      sql,
      params,
      (_, { rows }) => {
        out = rows._array;
      },
      () => true,
    );
  });
  return out;
}

export type TypeCurrencyTotal = { type: 'income' | 'expense'; currency: Currency; total: number };

/** Sum of amounts (cents) by type and currency, optionally within [from, to). */
export function totalsByTypeAndCurrency(from?: number, to?: number): TypeCurrencyTotal[] {
  const where: string[] = [];
  const params: number[] = [];
  if (from != null) {
    where.push('timestamp >= ?');
    params.push(from);
  }
  if (to != null) {
    where.push('timestamp < ?');
    params.push(to);
  }
  return all<TypeCurrencyTotal>(
    `SELECT type, currency, SUM(amount) AS total FROM transactions
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     GROUP BY type, currency`,
    params,
  );
}

export type CategoryCurrencyTotal = { category_id: number | null; currency: Currency; total: number };

/** Expense totals (cents) by category and currency within [from, to). */
export function expenseByCategory(from: number, to: number): CategoryCurrencyTotal[] {
  return all<CategoryCurrencyTotal>(
    `SELECT category_id, currency, SUM(amount) AS total FROM transactions
     WHERE type = 'expense' AND timestamp >= ? AND timestamp < ?
     GROUP BY category_id, currency`,
    [from, to],
  );
}

/** Distinct local calendar days (YYYY-MM-DD) that have at least one transaction, newest first. */
export function activeDays(limit = 400): string[] {
  return all<{ day: string }>(
    `SELECT DISTINCT date(timestamp / 1000, 'unixepoch', 'localtime') AS day
     FROM transactions ORDER BY day DESC LIMIT ?`,
    [limit],
  ).map(r => r.day);
}
