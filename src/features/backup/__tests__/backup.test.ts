import { createIou, recordPayment } from '@/api/ious';
import { initDB, SCHEMA_VERSION } from '@/api/db';
import { all, run } from '@/api/sql';
import { createTransfer, createWallet, listWallets, resolveWalletId } from '@/api/wallets';
import { setPref } from '@/api/prefs';
import {
  backupFileName,
  createBackup,
  csvCell,
  restoreBackup,
  transactionsCsv,
  validateBackup,
} from '../backup';

function seed() {
  initDB();
  const eco = createWallet({ name: 'EcoCash', method: 'ecocash', currency: 'USD', opening_cents: 5000 });
  const cash = resolveWalletId('cash', 'USD');
  run("INSERT INTO users (userName, primaryCurrency) VALUES ('Taku', 'USD')");
  run(
    `INSERT INTO transactions (type, amount, currency, rate, category_id, note, payment_method, timestamp, wallet_id)
     VALUES ('expense', 1250, 'USD', 1, 1, 'Bread, milk & "eggs"', 'ecocash', ?, ?)`,
    [new Date(2026, 11, 16, 9, 5).getTime(), eco],
  );
  createTransfer({ from: eco, to: cash, amountFrom: 1000, amountTo: 1000, note: 'Cash out', timestamp: new Date(2026, 11, 16, 10).getTime() });
  run("INSERT INTO goals (name, icon, target_cents, saved_cents, currency, created_at) VALUES ('Phone', 'flag', 10000, 2000, 'USD', 1)");
  const iou = createIou({ person: 'Tendai', direction: 'lent', amount: 2000, currency: 'USD', walletId: cash, timestamp: 5 });
  recordPayment(iou, 500, cash, 6);
  setPref('themeMode', 'light');
}

const snapshot = () => {
  const b = createBackup(0);
  return JSON.stringify(b.tables);
};

describe('backup round trip', () => {
  it('restores exactly what was backed up, replacing current data', () => {
    seed();
    const backup = JSON.parse(JSON.stringify(createBackup(123)));
    const before = snapshot();

    run('DELETE FROM goals');
    run("INSERT INTO transactions (type, amount, currency, timestamp, note) VALUES ('expense', 1, 'USD', 1, 'junk')");
    restoreBackup(backup);

    expect(snapshot()).toBe(before);
    expect(backup.tables.ious).toHaveLength(1);
    expect(backup.tables.iou_payments).toHaveLength(1);
    expect(backup).toMatchObject({ app: 'myBudget', format: 1, schemaVersion: SCHEMA_VERSION, exportedAt: 123 });
  });

  it('is atomic: a broken backup leaves data untouched', () => {
    seed();
    const before = snapshot();
    const bad = createBackup();
    bad.tables.transfers = [{ id: 99, from_wallet: 1, to_wallet: 1, amount_from: 5, amount_to: 5, timestamp: 1 }];
    expect(() => restoreBackup(bad)).toThrow();
    expect(snapshot()).toBe(before);
  });

  it('upgrades an old backup without wallets', () => {
    initDB();
    restoreBackup({
      app: 'myBudget',
      format: 1,
      schemaVersion: 5,
      exportedAt: 1,
      tables: {
        users: [{ id: 1, userName: 'Taku', primaryCurrency: 'ZiG' }],
        transactions: [
          { id: 1, type: 'income', amount: 900, currency: 'USD', rate: 1, payment_method: 'omari', timestamp: 1, note: '', legacy_column: 'ignored' },
        ],
      },
    });
    expect(listWallets().map(w => [w.name, w.balance]).sort()).toEqual([
      ['Cash ZiG', 0],
      ["O'mari USD", 900],
    ]);
    expect(all('SELECT COUNT(*) AS n FROM transactions WHERE wallet_id IS NULL')[0]).toEqual({ n: 0 });
  });
});

describe('validateBackup', () => {
  beforeEach(() => initDB());
  it.each([
    [null, "isn't a myBudget backup"],
    [{ app: 'other' }, "isn't a myBudget backup"],
    [{ app: 'myBudget', format: 2, schemaVersion: 1, tables: { transactions: [] } }, 'newer version'],
    [{ app: 'myBudget', format: 1, schemaVersion: 999, tables: { transactions: [] } }, 'newer version'],
    [{ app: 'myBudget', format: 1, schemaVersion: 1, tables: { transactions: 'x' } }, 'damaged'],
    [{ app: 'myBudget', format: 1, schemaVersion: 1, tables: {} }, 'no transactions'],
  ])('rejects %j', (data, msg) => {
    const r = validateBackup(data);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(msg);
  });

  it('accepts a real backup and counts rows', () => {
    seed();
    const r = validateBackup(JSON.parse(JSON.stringify(createBackup())));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.counts).toMatchObject({ transactions: 3, transfers: 1, goals: 1, ious: 1, iou_payments: 1 });
  });
});

describe('CSV export', () => {
  it('escapes cells', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(null)).toBe('');
  });

  it('lists transactions and transfers, newest first, with signed amounts', () => {
    seed();
    const lines = transactionsCsv().trim().split('\n');
    expect(lines[0]).toBe('Date,Time,Type,Amount,Currency,Category,Wallet,Paid with,Note');
    expect(lines[1]).toBe('2026-12-16,10:00,Transfer,10.00,USD,,EcoCash → Cash USD,,Cash out');
    expect(lines[2]).toBe('2026-12-16,09:05,Expense,-12.50,USD,Groceries,EcoCash,EcoCash,"Bread, milk & ""eggs"""');
  });

  it('names files by date', () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe('myBudget-backup-2026-01-05.json');
  });
});
