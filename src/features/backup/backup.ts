import { BACKFILL_WALLETS_SQL, SCHEMA_VERSION } from '@/api/db';
import { all, atomically, run } from '@/api/sql';
import { PAYMENT_METHOD_INFO, PaymentMethod, isPaymentMethod } from '@/constants/paymentMethods';
import { MONTHS_SHORT } from '@/utils/dates';

/** Every table that holds user data, in an order that satisfies foreign keys on insert. */
export const BACKUP_TABLES = [
  'users',
  'settings',
  'app_prefs',
  'categories',
  'wallets',
  'transactions',
  'transfers',
  'rates_history',
  'grocery_items',
  'subscriptions',
  'savings_goals',
  'category_budgets',
  'goals',
  'ious',
  'iou_payments',
  'mukando_groups',
  'mukando_entries',
  'grocery_prices',
] as const;

export const BACKUP_APP = 'myBudget';
export const BACKUP_FORMAT = 1;

export type Backup = {
  app: typeof BACKUP_APP;
  format: number;
  schemaVersion: number;
  exportedAt: number;
  tables: Partial<Record<(typeof BACKUP_TABLES)[number], Record<string, unknown>[]>>;
};

function tableExists(name: string) {
  return all("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", [name]).length > 0;
}

function columns(table: string): string[] {
  return all<{ name: string }>(`PRAGMA table_info(${table})`).map(c => c.name);
}

/** Snapshot of all user data. The PIN lives in secure storage and is never included. */
export function createBackup(now = Date.now()): Backup {
  const tables: Backup['tables'] = {};
  for (const t of BACKUP_TABLES) {
    if (tableExists(t)) tables[t] = all<Record<string, unknown>>(`SELECT * FROM ${t}`);
  }
  return { app: BACKUP_APP, format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: now, tables };
}

export type ValidationResult = { ok: true; backup: Backup; counts: Record<string, number> } | { ok: false; error: string };

/** Check a parsed file really is a myBudget backup this version can restore. */
export function validateBackup(data: unknown): ValidationResult {
  if (!data || typeof data !== 'object') return { ok: false, error: "That file isn't a myBudget backup." };
  const b = data as Partial<Backup>;
  if (b.app !== BACKUP_APP || typeof b.format !== 'number' || !b.tables || typeof b.tables !== 'object') {
    return { ok: false, error: "That file isn't a myBudget backup." };
  }
  if (b.format > BACKUP_FORMAT || (b.schemaVersion ?? 0) > SCHEMA_VERSION) {
    return { ok: false, error: 'This backup is from a newer version of myBudget. Update the app first.' };
  }
  const counts: Record<string, number> = {};
  for (const [name, rows] of Object.entries(b.tables)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(name)) continue;
    if (!Array.isArray(rows) || rows.some(r => !r || typeof r !== 'object')) {
      return { ok: false, error: `The backup looks damaged (${name}).` };
    }
    counts[name] = rows.length;
  }
  if (!Array.isArray(b.tables.transactions)) return { ok: false, error: 'The backup has no transactions table.' };
  return { ok: true, backup: b as Backup, counts };
}

/**
 * Replace all data with the backup, atomically: if anything fails nothing
 * changes. Columns are matched by name, so backups from older versions load
 * into the current schema (and get wallets back-filled).
 */
export function restoreBackup(b: Backup) {
  atomically(() => {
    for (const t of [...BACKUP_TABLES].reverse()) {
      if (tableExists(t)) run(`DELETE FROM ${t}`);
    }
    for (const t of BACKUP_TABLES) {
      const rows = b.tables[t];
      if (!rows?.length || !tableExists(t)) continue;
      const cols = columns(t);
      for (const row of rows) {
        const keys = Object.keys(row).filter(k => cols.includes(k));
        if (!keys.length) continue;
        run(
          `INSERT INTO ${t} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
          keys.map(k => {
            const v = row[k];
            return v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : (v as string | number | null);
          }),
        );
      }
    }
    BACKFILL_WALLETS_SQL.forEach(sql => run(sql));
  });
}

export function backupFileName(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `myBudget-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

// ---- CSV ------------------------------------------------------------------

export function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const date = (ts: number) => {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return [`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, `${p(d.getHours())}:${p(d.getMinutes())}`];
};

/** Every transaction and transfer as a spreadsheet-friendly CSV, newest first. */
export function transactionsCsv(): string {
  const header = ['Date', 'Time', 'Type', 'Amount', 'Currency', 'Category', 'Wallet', 'Paid with', 'Note'];
  const tx = all<any>(
    `SELECT t.timestamp, t.type, t.amount, t.currency, c.name AS category, w.name AS wallet, t.payment_method, t.note
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN wallets w ON w.id = t.wallet_id`,
  ).map(r => ({
    ts: r.timestamp,
    cells: [
      ...date(r.timestamp),
      r.type === 'income' ? 'Income' : 'Expense',
      ((r.type === 'income' ? 1 : -1) * r.amount / 100).toFixed(2),
      r.currency,
      r.category ?? 'Uncategorized',
      r.wallet ?? '',
      isPaymentMethod(r.payment_method) ? PAYMENT_METHOD_INFO[r.payment_method as PaymentMethod].label : '',
      r.note ?? '',
    ],
  }));
  const tr = all<any>(
    `SELECT x.timestamp, x.amount_from, f.currency AS cur, f.name AS fromName, t.name AS toName, x.note
     FROM transfers x JOIN wallets f ON f.id = x.from_wallet JOIN wallets t ON t.id = x.to_wallet`,
  ).map(r => ({
    ts: r.timestamp,
    cells: [...date(r.timestamp), 'Transfer', (r.amount_from / 100).toFixed(2), r.cur, '', `${r.fromName} → ${r.toName}`, '', r.note ?? ''],
  }));
  const rows = [...tx, ...tr].sort((a, b) => b.ts - a.ts).map(r => r.cells);
  return [header, ...rows].map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

export const csvFileName = (now = new Date()) =>
  `myBudget-transactions-${now.getDate()}-${MONTHS_SHORT[now.getMonth()]}-${now.getFullYear()}.csv`;
