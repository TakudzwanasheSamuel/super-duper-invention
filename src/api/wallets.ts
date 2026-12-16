import { all, atomically, first, insert, run } from './sql';
import type { TransferRow, WalletRow } from './db';
import { PAYMENT_METHOD_INFO, PaymentMethod } from '@/constants/paymentMethods';

export type Currency = 'USD' | 'ZiG';
export type WalletWithBalance = WalletRow & { balance: number; uses: number };

const BALANCE_SQL = `
  w.opening_cents
  + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END) FROM transactions t WHERE t.wallet_id = w.id), 0)
  - COALESCE((SELECT SUM(amount_from) FROM transfers WHERE from_wallet = w.id), 0)
  + COALESCE((SELECT SUM(amount_to) FROM transfers WHERE to_wallet = w.id), 0)`;

/** Wallets with live balances (cents, own currency), most used first. */
export function listWallets(includeArchived = false): WalletWithBalance[] {
  return all<WalletWithBalance>(
    `SELECT w.*, ${BALANCE_SQL} AS balance,
            (SELECT COUNT(*) FROM transactions t WHERE t.wallet_id = w.id) AS uses
     FROM wallets w ${includeArchived ? '' : 'WHERE w.archived = 0'}
     ORDER BY w.archived, uses DESC, w.id`,
  );
}

export function walletBalance(id: number): number {
  return first<{ b: number }>(`SELECT ${BALANCE_SQL} AS b FROM wallets w WHERE w.id = ?`, [id])?.b ?? 0;
}

/**
 * Money held per currency (cents) across every wallet, archived included,
 * plus any legacy transactions that have no wallet.
 */
export function holdingsByCurrency(): Record<Currency, number> {
  const out: Record<Currency, number> = { USD: 0, ZiG: 0 };
  for (const r of all<{ currency: Currency; b: number }>(
    `SELECT w.currency, SUM(${BALANCE_SQL}) AS b FROM wallets w GROUP BY w.currency`,
  )) {
    out[r.currency] += r.b ?? 0;
  }
  for (const r of all<{ currency: Currency; b: number }>(
    `SELECT currency, SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END) AS b
     FROM transactions WHERE wallet_id IS NULL GROUP BY currency`,
  )) {
    out[r.currency] += r.b ?? 0;
  }
  return out;
}

export const defaultWalletName = (method: PaymentMethod, currency: Currency) =>
  `${PAYMENT_METHOD_INFO[method].label} ${currency}`;

export function createWallet(w: { name?: string; method: PaymentMethod; currency: Currency; opening_cents?: number }) {
  const name = (w.name ?? '').trim() || defaultWalletName(w.method, w.currency);
  return insert('INSERT INTO wallets (name, method, currency, opening_cents, created_at) VALUES (?, ?, ?, ?, ?)', [
    name,
    w.method,
    w.currency,
    w.opening_cents ?? 0,
    Date.now(),
  ]);
}

export function updateWallet(id: number, w: Partial<Pick<WalletRow, 'name' | 'archived' | 'opening_cents'>>) {
  const cur = first<WalletRow>('SELECT * FROM wallets WHERE id = ?', [id]);
  if (!cur) return;
  run('UPDATE wallets SET name = ?, archived = ?, opening_cents = ? WHERE id = ?', [
    (w.name ?? cur.name).trim() || cur.name,
    w.archived ?? cur.archived,
    w.opening_cents ?? cur.opening_cents,
    id,
  ]);
}

/**
 * Make a wallet's balance equal what is really in it, by adjusting its
 * opening amount. History stays untouched.
 */
export function reconcileWallet(id: number, actualCents: number) {
  const cur = first<WalletRow>('SELECT * FROM wallets WHERE id = ?', [id]);
  if (!cur) return;
  const delta = actualCents - walletBalance(id);
  run('UPDATE wallets SET opening_cents = ? WHERE id = ?', [cur.opening_cents + delta, id]);
}

/** The wallet for a method + currency, creating it on first use. */
export function resolveWalletId(method: PaymentMethod, currency: Currency): number {
  const hit = first<{ id: number }>(
    'SELECT id FROM wallets WHERE method = ? AND currency = ? ORDER BY archived, id LIMIT 1',
    [method, currency],
  );
  return hit ? hit.id : createWallet({ method, currency });
}

// ---- Transfers ---------------------------------------------------------

export type NewTransfer = {
  from: number;
  to: number;
  amountFrom: number;
  amountTo: number;
  feeCents?: number;
  note?: string;
  timestamp?: number;
};

function feesCategoryId(): number {
  const hit = first<{ id: number }>("SELECT id FROM categories WHERE lower(name) = 'fees & charges' LIMIT 1");
  return hit ? hit.id : insert("INSERT INTO categories (name, icon_name, type) VALUES ('Fees & charges', 'attach-money', 'expense')");
}

/**
 * Move money between wallets. A fee (cash-out charge, IMTT) is logged as a
 * real expense from the source wallet so it shows up in spending.
 */
export function createTransfer(t: NewTransfer): number {
  if (t.from === t.to) throw new Error('Pick two different wallets');
  if (t.amountFrom <= 0 || t.amountTo <= 0) throw new Error('Amounts must be above 0');
  const ts = t.timestamp ?? Date.now();
  return atomically(() => {
    let feeTx: number | null = null;
    if (t.feeCents && t.feeCents > 0) {
      const from = first<WalletRow>('SELECT * FROM wallets WHERE id = ?', [t.from])!;
      feeTx = insert(
        `INSERT INTO transactions (type, amount, currency, rate, category_id, note, payment_method, timestamp, wallet_id)
         VALUES ('expense', ?, ?, 1, ?, ?, ?, ?, ?)`,
        [t.feeCents, from.currency, feesCategoryId(), 'Transfer fee', from.method, ts, from.id],
      );
    }
    return insert(
      'INSERT INTO transfers (from_wallet, to_wallet, amount_from, amount_to, fee_tx_id, note, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [t.from, t.to, t.amountFrom, t.amountTo, feeTx, (t.note ?? '').trim(), ts],
    );
  });
}

/** Fee (cents) recorded with a transfer, if any. */
export function transferFee(t: Pick<TransferRow, 'fee_tx_id'>): number {
  if (!t.fee_tx_id) return 0;
  return first<{ amount: number }>('SELECT amount FROM transactions WHERE id = ?', [t.fee_tx_id])?.amount ?? 0;
}

export function deleteTransfer(id: number): TransferRow | null {
  const row = first<TransferRow>('SELECT * FROM transfers WHERE id = ?', [id]);
  if (!row) return null;
  atomically(() => {
    if (row.fee_tx_id) run('DELETE FROM transactions WHERE id = ?', [row.fee_tx_id]);
    run('DELETE FROM transfers WHERE id = ?', [id]);
  });
  return row;
}

export function listTransfers(limit = 20, from?: number, to?: number): TransferRow[] {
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
  params.push(limit);
  return all<TransferRow>(
    `SELECT * FROM transfers ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY timestamp DESC, id DESC LIMIT ?`,
    params,
  );
}

/** Convert an amount between wallets' currencies at a ZiG-per-USD rate. */
export function convertForTransfer(cents: number, from: Currency, to: Currency, rate: number): number {
  if (from === to || !(rate > 0)) return cents;
  return from === 'USD' ? Math.round(cents * rate) : Math.round(cents / rate);
}

/** 2% Intermediated Money Transfer Tax on electronic transfers (rounded to the cent). */
export const IMTT_RATE = 0.02;
export const imtt = (cents: number) => Math.round(cents * IMTT_RATE);
