import { openLegacyDatabase } from '@/api/sqliteCompat';
import { ReactNode } from 'react';
import { getDefaultIconForCategory } from '@/constants/categories';
import { PaymentMethod } from '@/constants/paymentMethods';

// --- TypeScript Interfaces ---
export interface TransactionRow {
  id: number;
  type: 'income' | 'expense';
  amount: number; // Stored in cents
  currency: 'USD' | 'ZiG';
  rate: number;
  /**
   * Nullable so Quick Add / widget-driven entries can record an
   * "Uncategorized" transaction when the user hasn't created or selected a
   * category yet. Consumers must treat null as "Uncategorized".
   */
  category_id: number | null;
  note: string;
  payment_method: PaymentMethod;
  /**
   * Wallet the money moved in/out of. Optional on insert: the transaction
   * store resolves it from payment method + currency when omitted.
   */
  wallet_id?: number | null;
  timestamp: number;
}

export interface CategoryRow {
  id: number;
  name: string;
  icon_name: string;
  type: 'income' | 'expense';
}

export interface RateHistoryRow {
  id: number;
  rate: number;
  timestamp: number;
}

export interface GroceryItemRow {
  id: number;
  name: string;
  default_price: number; // Stored in cents
  currency: 'USD' | 'ZiG';
  is_checked: boolean;
}

export interface GroceryPriceRow {
  id: number;
  item_id: number;
  price: number;
  currency: 'USD' | 'ZiG';
  store: string;
  recorded_at: number;
}

export interface SubscriptionRow {
  id: number;
  service_name: string;
  amount: number; // Stored in cents
  currency: 'USD' | 'ZiG';
  billing_day: number;
  category_id: number | null;
  /** 'expense' = a bill; 'income' = e.g. salary. */
  type?: 'income' | 'expense';
  wallet_id?: number | null;
  /** YYYY-MM of the last month it was marked paid / received. */
  last_paid_month?: string | null;
  /** 1 = log automatically on the billing day. */
  auto_log?: number;
}

export interface CategoryBudgetRow {
  category_id: number;
  limit_cents: number;
  currency: 'USD' | 'ZiG';
}

export interface GoalRow {
  id: number;
  name: string;
  icon: string;
  target_cents: number;
  saved_cents: number;
  currency: 'USD' | 'ZiG';
  deadline: number | null;
  created_at: number;
}

export type IouDirection = 'lent' | 'borrowed';

export interface IouRow {
  id: number;
  person: string;
  direction: IouDirection;
  amount: number;
  currency: 'USD' | 'ZiG';
  note: string;
  tx_id: number | null;
  due_at: number | null;
  settled_at: number | null;
  created_at: number;
}

export interface IouPaymentRow {
  id: number;
  iou_id: number;
  amount: number;
  tx_id: number | null;
  timestamp: number;
}

export type MukandoFrequency = 'weekly' | 'monthly';

export interface MukandoGroupRow {
  id: number;
  name: string;
  contribution: number;
  currency: 'USD' | 'ZiG';
  frequency: MukandoFrequency;
  members: number;
  my_turn: number;
  start_at: number;
  archived: number;
  created_at: number;
}

export interface MukandoEntryRow {
  id: number;
  group_id: number;
  round: number;
  kind: 'paid' | 'received';
  amount: number;
  tx_id: number | null;
  timestamp: number;
}

export interface WalletRow {
  id: number;
  name: string;
  method: PaymentMethod;
  currency: 'USD' | 'ZiG';
  opening_cents: number;
  archived: number;
  created_at: number;
}

export interface TransferRow {
  id: number;
  from_wallet: number;
  to_wallet: number;
  amount_from: number;
  amount_to: number;
  fee_tx_id: number | null;
  note: string;
  timestamp: number;
}

export interface SavingsGoalRow {
  id: number;
  month: string; // Format: YYYY-MM
  is_met: boolean;
}

// --- Database Connection ---
const db = openLegacyDatabase('dark-luxury.db');

// --- Seeding Function ---
const seedCategories = () => {
    db.transaction(tx => {
        tx.executeSql(
            'SELECT COUNT(*) as count FROM categories',
            [],
            (_, { rows }) => {
                if (rows._array[0].count === 0) {
                    const defaultCategories: { name: string; type: 'income' | 'expense' }[] = [
                        { name: 'Groceries', type: 'expense' },
                        { name: 'Tech', type: 'expense' },
                        { name: 'Subscriptions', type: 'expense' },
                        { name: 'Transport', type: 'expense' },
                        { name: 'Income', type: 'income' },
                        { name: 'Savings', type: 'expense' },
                    ];

                    defaultCategories.forEach(cat => {
                        tx.executeSql(
                          'INSERT INTO categories (name, icon_name, type) VALUES (?, ?, ?)',
                          [cat.name, getDefaultIconForCategory(cat.name), cat.type],
                        );
                    });
                }
            }
        );
    });
};

// --- Migrations ---
/**
 * SQLite-level migration system using PRAGMA user_version.
 *
 * Each entry runs ONCE when the on-disk DB version is below its index + 1.
 * Append new migrations to the end of the array — NEVER edit or reorder
 * existing ones, or installed users will skip steps.
 *
 * Index 0 (target version 1) is the initial schema. Subsequent indexes are
 * incremental ALTER / CREATE statements.
 */
const MIGRATIONS: readonly ((tx: any) => void)[] = [
  // v1 — initial schema
  (tx) => {
    tx.executeSql(
      'CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY NOT NULL, userName TEXT NOT NULL, primaryCurrency TEXT NOT NULL);'
    );
    tx.executeSql(
      'CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY NOT NULL, isFirstLaunch INTEGER NOT NULL);'
    );
    tx.executeSql(
      `CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        icon_name TEXT,
        type TEXT NOT NULL CHECK(type IN ('income', 'expense'))
      );`
    );
    tx.executeSql(
      `CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
        amount INTEGER NOT NULL,
        currency TEXT NOT NULL CHECK(currency IN ('USD', 'ZiG')),
        rate REAL,
        category_id INTEGER,
        note TEXT,
        payment_method TEXT CHECK(payment_method IN ('card', 'cash')),
        timestamp INTEGER NOT NULL,
        FOREIGN KEY (category_id) REFERENCES categories(id)
      );`
    );
    tx.executeSql(
      `CREATE TABLE IF NOT EXISTS rates_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rate REAL NOT NULL,
        timestamp INTEGER NOT NULL
      );`
    );
    tx.executeSql(
      `CREATE TABLE IF NOT EXISTS grocery_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        default_price INTEGER NOT NULL,
        currency TEXT NOT NULL CHECK(currency IN ('USD', 'ZiG')),
        is_checked INTEGER NOT NULL DEFAULT 0
      );`
    );
    tx.executeSql(
      `CREATE TABLE IF NOT EXISTS subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        service_name TEXT NOT NULL,
        amount INTEGER NOT NULL,
        currency TEXT NOT NULL CHECK(currency IN ('USD', 'ZiG')),
        billing_day INTEGER NOT NULL,
        category_id INTEGER,
        FOREIGN KEY (category_id) REFERENCES categories(id)
      );`
    );
    tx.executeSql(
      `CREATE TABLE IF NOT EXISTS savings_goals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        month TEXT NOT NULL UNIQUE,
        is_met INTEGER NOT NULL DEFAULT 0
      );`
    );
  },

  // v2 — performance: index transactions by timestamp (insights queries / list ORDER BY)
  (tx) => {
    tx.executeSql(
      'CREATE INDEX IF NOT EXISTS idx_transactions_timestamp ON transactions(timestamp);'
    );
    tx.executeSql(
      'CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);'
    );
  },

  // v3 — key/value app preferences (theme, etc.)
  (tx) => {
    tx.executeSql(
      'CREATE TABLE IF NOT EXISTS app_prefs (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);'
    );
  },

  // v4 — mobile money + bank payment methods. SQLite can't ALTER a CHECK
  // constraint, so rebuild the table and copy rows across. Runs inside the
  // migration transaction: any failure rolls back and leaves data intact.
  (tx) => {
    tx.executeSql(
      `CREATE TABLE transactions_v4 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
        amount INTEGER NOT NULL,
        currency TEXT NOT NULL CHECK(currency IN ('USD', 'ZiG')),
        rate REAL,
        category_id INTEGER,
        note TEXT,
        payment_method TEXT CHECK(payment_method IN ('cash', 'card', 'ecocash', 'innbucks', 'omari', 'bank')),
        timestamp INTEGER NOT NULL,
        FOREIGN KEY (category_id) REFERENCES categories(id)
      );`
    );
    tx.executeSql(
      `INSERT INTO transactions_v4 (id, type, amount, currency, rate, category_id, note, payment_method, timestamp)
       SELECT id, type, amount, currency, rate, category_id, note, payment_method, timestamp FROM transactions;`
    );
    tx.executeSql('DROP TABLE transactions;');
    tx.executeSql('ALTER TABLE transactions_v4 RENAME TO transactions;');
    tx.executeSql('CREATE INDEX IF NOT EXISTS idx_transactions_timestamp ON transactions(timestamp);');
    tx.executeSql('CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);');
  },

  // v5 — per-category monthly budgets and savings goals
  (tx) => {
    tx.executeSql(
      `CREATE TABLE IF NOT EXISTS category_budgets (
        category_id INTEGER PRIMARY KEY NOT NULL,
        limit_cents INTEGER NOT NULL CHECK(limit_cents > 0),
        currency TEXT NOT NULL CHECK(currency IN ('USD', 'ZiG')),
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
      );`
    );
    tx.executeSql(
      `CREATE TABLE IF NOT EXISTS goals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT 'flag',
        target_cents INTEGER NOT NULL CHECK(target_cents > 0),
        saved_cents INTEGER NOT NULL DEFAULT 0 CHECK(saved_cents >= 0),
        currency TEXT NOT NULL CHECK(currency IN ('USD', 'ZiG')),
        deadline INTEGER,
        created_at INTEGER NOT NULL
      );`
    );
  },

  // v6 — wallets (where money sits, one currency each) and transfers between
  // them. Existing transactions are assigned to a wallet per payment method +
  // currency they used, so history keeps adding up.
  (tx) => {
    tx.executeSql(
      `CREATE TABLE wallets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        method TEXT NOT NULL CHECK(method IN ('cash', 'card', 'ecocash', 'innbucks', 'omari', 'bank')),
        currency TEXT NOT NULL CHECK(currency IN ('USD', 'ZiG')),
        opening_cents INTEGER NOT NULL DEFAULT 0,
        archived INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );`
    );
    tx.executeSql('ALTER TABLE transactions ADD COLUMN wallet_id INTEGER REFERENCES wallets(id);');
    tx.executeSql('CREATE INDEX IF NOT EXISTS idx_transactions_wallet ON transactions(wallet_id);');
    tx.executeSql(
      `CREATE TABLE transfers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        from_wallet INTEGER NOT NULL REFERENCES wallets(id),
        to_wallet INTEGER NOT NULL REFERENCES wallets(id),
        amount_from INTEGER NOT NULL CHECK(amount_from > 0),
        amount_to INTEGER NOT NULL CHECK(amount_to > 0),
        fee_tx_id INTEGER,
        note TEXT NOT NULL DEFAULT '',
        timestamp INTEGER NOT NULL,
        CHECK(from_wallet <> to_wallet)
      );`
    );
    tx.executeSql('CREATE INDEX IF NOT EXISTS idx_transfers_timestamp ON transfers(timestamp);');
    BACKFILL_WALLETS_SQL.forEach(sql => tx.executeSql(sql));
  },

  // v7 — recurring items can be income (salary) or bills, be marked paid,
  // come from a wallet and log themselves automatically.
  (tx) => {
    tx.executeSql("ALTER TABLE subscriptions ADD COLUMN type TEXT NOT NULL DEFAULT 'expense' CHECK(type IN ('income', 'expense'));");
    tx.executeSql('ALTER TABLE subscriptions ADD COLUMN wallet_id INTEGER REFERENCES wallets(id);');
    tx.executeSql('ALTER TABLE subscriptions ADD COLUMN last_paid_month TEXT;');
    tx.executeSql('ALTER TABLE subscriptions ADD COLUMN auto_log INTEGER NOT NULL DEFAULT 0;');
  },

  // v8 — IOUs: money lent to or borrowed from people, paid back over time.
  (tx) => {
    tx.executeSql(
      `CREATE TABLE ious (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        person TEXT NOT NULL,
        direction TEXT NOT NULL CHECK(direction IN ('lent', 'borrowed')),
        amount INTEGER NOT NULL CHECK(amount > 0),
        currency TEXT NOT NULL CHECK(currency IN ('USD', 'ZiG')),
        note TEXT NOT NULL DEFAULT '',
        tx_id INTEGER,
        due_at INTEGER,
        settled_at INTEGER,
        created_at INTEGER NOT NULL
      );`
    );
    tx.executeSql(
      `CREATE TABLE iou_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        iou_id INTEGER NOT NULL REFERENCES ious(id) ON DELETE CASCADE,
        amount INTEGER NOT NULL CHECK(amount > 0),
        tx_id INTEGER,
        timestamp INTEGER NOT NULL
      );`
    );
    tx.executeSql('CREATE INDEX IF NOT EXISTS idx_iou_payments_iou ON iou_payments(iou_id);');
  },

  // v9 — mukando: rotating savings groups, your contributions and your payout.
  (tx) => {
    tx.executeSql(
      `CREATE TABLE mukando_groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        contribution INTEGER NOT NULL CHECK(contribution > 0),
        currency TEXT NOT NULL CHECK(currency IN ('USD', 'ZiG')),
        frequency TEXT NOT NULL CHECK(frequency IN ('weekly', 'monthly')),
        members INTEGER NOT NULL CHECK(members >= 2),
        my_turn INTEGER NOT NULL CHECK(my_turn >= 1 AND my_turn <= members),
        start_at INTEGER NOT NULL,
        archived INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );`
    );
    tx.executeSql(
      `CREATE TABLE mukando_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id INTEGER NOT NULL REFERENCES mukando_groups(id),
        round INTEGER NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('paid', 'received')),
        amount INTEGER NOT NULL CHECK(amount > 0),
        tx_id INTEGER,
        timestamp INTEGER NOT NULL
      );`
    );
    tx.executeSql('CREATE INDEX IF NOT EXISTS idx_mukando_entries_group ON mukando_entries(group_id);');
  },

  // v10 — grocery price history (per item, optionally per shop), seeded
  // with today's prices.
  (tx) => {
    tx.executeSql(
      `CREATE TABLE grocery_prices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER NOT NULL REFERENCES grocery_items(id),
        price INTEGER NOT NULL CHECK(price >= 0),
        currency TEXT NOT NULL CHECK(currency IN ('USD', 'ZiG')),
        store TEXT NOT NULL DEFAULT '',
        recorded_at INTEGER NOT NULL
      );`
    );
    tx.executeSql('CREATE INDEX IF NOT EXISTS idx_grocery_prices_item ON grocery_prices(item_id, recorded_at);');
    tx.executeSql(
      `INSERT INTO grocery_prices (item_id, price, currency, store, recorded_at)
       SELECT id, default_price, currency, '', CAST(strftime('%s','now') AS INTEGER) * 1000 FROM grocery_items WHERE default_price > 0;`
    );
  },
];

/**
 * Create a wallet for every payment method + currency used, make sure there
 * is a cash wallet in the main currency, and point each transaction without a
 * wallet at its wallet. Idempotent. Used by migration v6 and by restoring a
 * backup made before wallets existed.
 */
export const BACKFILL_WALLETS_SQL: readonly string[] = [
  `INSERT INTO wallets (name, method, currency, created_at)
   SELECT ${WALLET_LABEL_SQL('m')} || ' ' || currency, m, currency, CAST(strftime('%s','now') AS INTEGER) * 1000
   FROM (SELECT DISTINCT COALESCE(payment_method, 'cash') AS m, currency FROM transactions WHERE wallet_id IS NULL) u
   WHERE NOT EXISTS (SELECT 1 FROM wallets w WHERE w.method = u.m AND w.currency = u.currency)
   ORDER BY m, currency;`,
  `INSERT INTO wallets (name, method, currency, created_at)
   SELECT 'Cash ' || c, 'cash', c, CAST(strftime('%s','now') AS INTEGER) * 1000
   FROM (SELECT COALESCE((SELECT primaryCurrency FROM users ORDER BY id DESC LIMIT 1), 'USD') AS c)
   WHERE NOT EXISTS (SELECT 1 FROM wallets WHERE method = 'cash' AND currency = c);`,
  `UPDATE transactions SET wallet_id = (
     SELECT w.id FROM wallets w
     WHERE w.method = COALESCE(transactions.payment_method, 'cash') AND w.currency = transactions.currency
     ORDER BY w.archived, w.id LIMIT 1
   ) WHERE wallet_id IS NULL;`,
];

/** SQL CASE that turns a payment-method column into its display label. */
function WALLET_LABEL_SQL(col: string) {
  return `CASE ${col} WHEN 'cash' THEN 'Cash' WHEN 'card' THEN 'Card' WHEN 'ecocash' THEN 'EcoCash'
    WHEN 'innbucks' THEN 'InnBucks' WHEN 'omari' THEN 'O''mari' ELSE 'Bank' END`;
}

/**
 * Test helper: build a database exactly as an older app version left it,
 * by running only the first `version` migrations.
 */
export function migrateToVersionForTests(version: number) {
  db.transaction((tx: any) => {
    for (let i = 0; i < version; i++) MIGRATIONS[i](tx);
    tx.executeSql(`PRAGMA user_version = ${version};`);
  });
}

/** Schema version the app expects after migrations (exported for tests). */
export const SCHEMA_VERSION = MIGRATIONS.length;

/**
 * Reads PRAGMA user_version, runs any pending migrations, and bumps the
 * stored version. Safe to call on every app start.
 */
const runMigrations = (onDone?: () => void) => {
  let began = false;
  db.transaction(
    (tx: any) => {
      // Any statement error inside a migration aborts the whole run.
      const strict = {
        executeSql: (sql: string, params: any[] = [], ok?: any) =>
          tx.executeSql(sql, params, ok, (_: unknown, error: unknown) => {
            throw error;
          }),
      };

      let current = 0;
      strict.executeSql('PRAGMA user_version;', [], (_: any, { rows }: any) => {
        current = rows._array?.[0]?.user_version ?? 0;
      });

      const target = MIGRATIONS.length;
      if (current >= target) return;

      strict.executeSql('BEGIN;');
      began = true;
      for (let i = current; i < target; i++) {
        MIGRATIONS[i](strict);
      }
      // user_version doesn't accept parametrized binding — interpolate the
      // integer literal directly. target is hard-coded above, not user input.
      strict.executeSql(`PRAGMA user_version = ${target};`);
      strict.executeSql('COMMIT;');
      began = false;
    },
    (error: unknown) => {
      if (began) {
        db.transaction(tx => tx.executeSql('ROLLBACK;', [], undefined, () => true));
      }
      if (__DEV__) console.error('Database migration error:', error);
    },
    () => {
      onDone?.();
    }
  );
};

// --- Initialization Function ---
export const initDB = () => {
  runMigrations(() => {
    seedCategories();
  });
};


// --- DatabaseProvider Component ---
interface DatabaseProviderProps {
    children: ReactNode;
}

export const DatabaseProvider = ({ children }: DatabaseProviderProps) => {
    return children;
};
