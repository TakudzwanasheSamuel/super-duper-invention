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
  return totalsByCategory('expense', from, to);
}

/** Totals (cents) of one type by category and currency within [from, to). */
export function totalsByCategory(type: 'income' | 'expense', from: number, to: number): CategoryCurrencyTotal[] {
  return all<CategoryCurrencyTotal>(
    `SELECT category_id, currency, SUM(amount) AS total FROM transactions
     WHERE type = ? AND timestamp >= ? AND timestamp < ?
     GROUP BY category_id, currency`,
    [type, from, to],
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

export type MonthCategoryTotal = { month: string; category_id: number | null; currency: Currency; total: number };

/** Expense totals per local month (YYYY-MM), category and currency since `from`. */
export function expenseByMonth(from: number, to: number): MonthCategoryTotal[] {
  return totalsByMonth('expense', from, to);
}

export function totalsByMonth(type: 'income' | 'expense', from: number, to: number): MonthCategoryTotal[] {
  return all<MonthCategoryTotal>(
    `SELECT strftime('%Y-%m', timestamp / 1000, 'unixepoch', 'localtime') AS month,
            category_id, currency, SUM(amount) AS total
     FROM transactions
     WHERE type = ? AND timestamp >= ? AND timestamp < ?
     GROUP BY month, category_id, currency`,
    [type, from, to],
  );
}

export type DayCategoryTotal = { day: string; weekday: number; category_id: number | null; currency: Currency; total: number };

/** Expense totals per local day within [from, to). `weekday` is 0 = Sunday. */
export function expenseByDay(from: number, to: number): DayCategoryTotal[] {
  return all<DayCategoryTotal>(
    `SELECT date(timestamp / 1000, 'unixepoch', 'localtime') AS day,
            CAST(strftime('%w', timestamp / 1000, 'unixepoch', 'localtime') AS INTEGER) AS weekday,
            category_id, currency, SUM(amount) AS total
     FROM transactions
     WHERE type = 'expense' AND timestamp >= ? AND timestamp < ?
     GROUP BY day, category_id, currency`,
    [from, to],
  );
}

export type TransactionQuery = {
  search?: string;
  type?: 'income' | 'expense';
  method?: string;
  categoryId?: number | null;
  from?: number;
  to?: number;
  limit?: number;
  offset?: number;
};

/**
 * Filtered, paged transaction search. `search` matches the note or the
 * category name, case-insensitively.
 */
export function searchTransactions(q: TransactionQuery) {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (q.search?.trim()) {
    where.push('(t.note LIKE ? OR c.name LIKE ?)');
    const like = `%${q.search.trim().replace(/[%_]/g, m => `\\${m}`)}%`;
    params.push(like, like);
  }
  if (q.type) {
    where.push('t.type = ?');
    params.push(q.type);
  }
  if (q.method) {
    where.push('t.payment_method = ?');
    params.push(q.method);
  }
  if (q.categoryId !== undefined) {
    if (q.categoryId === null) where.push('t.category_id IS NULL');
    else {
      where.push('t.category_id = ?');
      params.push(q.categoryId);
    }
  }
  if (q.from != null) {
    where.push('t.timestamp >= ?');
    params.push(q.from);
  }
  if (q.to != null) {
    where.push('t.timestamp < ?');
    params.push(q.to);
  }
  params.push(q.limit ?? 30, q.offset ?? 0);
  return all<import('@/api/db').TransactionRow>(
    `SELECT t.* FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY t.timestamp DESC, t.id DESC LIMIT ? OFFSET ?`.replace(/LIKE \?/g, "LIKE ? ESCAPE '\\'"),
    params,
  );
}

export type Suggestion = {
  type: 'income' | 'expense';
  amount: number;
  currency: Currency;
  category_id: number | null;
  note: string;
  wallet_id: number | null;
  payment_method: string;
  uses: number;
  last: number;
};

/**
 * Spends you repeat (same note, category and amount), most frequent first.
 * Powers one-tap "same again" in Quick Add. Ignores transfer fees and goal
 * top-ups, which the app logs for you.
 */
export function frequentTransactions(since: number, limit = 6): Suggestion[] {
  return all<Suggestion>(
    `SELECT type, amount, currency, category_id, TRIM(COALESCE(note, '')) AS note,
            wallet_id, payment_method, COUNT(*) AS uses, MAX(timestamp) AS last
     FROM transactions
     WHERE timestamp >= ? AND note NOT IN ('Transfer fee') AND note NOT LIKE 'Saved for %'
     GROUP BY type, LOWER(TRIM(COALESCE(note, ''))), category_id, amount, currency
     ORDER BY uses DESC, last DESC
     LIMIT ?`,
    [since, limit],
  );
}
