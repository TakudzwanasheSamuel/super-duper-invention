/**
 * IOUs — money lent to or borrowed from people, and paid back over time.
 *
 * When money actually changes hands it is logged as a transaction in the
 * "IOUs" category against a wallet, so wallet balances stay true while
 * spending, income and savings figures ignore it.
 */
import type { IouDirection, IouPaymentRow, IouRow, WalletRow } from '@/api/db';
import { all, atomically, first, insert, run } from '@/api/sql';
import { IOU_CATEGORY_NAME } from '@/utils/finance';

export type Iou = IouRow & { paid: number; remaining: number };

export type NewIou = {
  person: string;
  direction: IouDirection;
  amount: number;
  currency: 'USD' | 'ZiG';
  note?: string;
  dueAt?: number | null;
  /** Wallet the money left (lent) or arrived in (borrowed). Omit when no cash moved now. */
  walletId?: number | null;
  timestamp?: number;
};

const IOU_SQL = `SELECT i.*, COALESCE((SELECT SUM(p.amount) FROM iou_payments p WHERE p.iou_id = i.id), 0) AS paid FROM ious i`;

function withRemaining(r: IouRow & { paid: number }): Iou {
  return { ...r, remaining: Math.max(0, r.amount - r.paid) };
}

export function iouCategoryId(type: 'income' | 'expense'): number {
  const hit = first<{ id: number }>('SELECT id FROM categories WHERE lower(name) = ? AND type = ? LIMIT 1', [
    IOU_CATEGORY_NAME.toLowerCase(),
    type,
  ]);
  return hit ? hit.id : insert('INSERT INTO categories (name, icon_name, type) VALUES (?, ?, ?)', [IOU_CATEGORY_NAME, 'handshake', type]);
}

/** Log money moving in or out of a wallet for an IOU. Returns the transaction id. */
function logMovement(walletId: number, type: 'income' | 'expense', cents: number, note: string, ts: number): number {
  const w = first<WalletRow>('SELECT * FROM wallets WHERE id = ?', [walletId]);
  if (!w) throw new Error('Wallet not found');
  return insert(
    `INSERT INTO transactions (type, amount, currency, rate, category_id, note, payment_method, timestamp, wallet_id)
     VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)`,
    [type, cents, w.currency, iouCategoryId(type), note, w.method, ts, w.id],
  );
}

export function validateIou(i: Pick<NewIou, 'person' | 'amount'>): string | null {
  if (!i.person.trim()) return 'Who is it with?';
  if (!(i.amount > 0)) return 'Enter an amount';
  return null;
}

export function createIou(i: NewIou): number {
  const error = validateIou(i);
  if (error) throw new Error(error);
  const ts = i.timestamp ?? Date.now();
  const person = i.person.trim();
  return atomically(() => {
    let txId: number | null = null;
    if (i.walletId != null) {
      const type = i.direction === 'lent' ? 'expense' : 'income';
      txId = logMovement(i.walletId, type, i.amount, i.direction === 'lent' ? `Lent to ${person}` : `Borrowed from ${person}`, ts);
    }
    return insert(
      'INSERT INTO ious (person, direction, amount, currency, note, tx_id, due_at, settled_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)',
      [person, i.direction, i.amount, i.currency, (i.note ?? '').trim(), txId, i.dueAt ?? null, ts],
    );
  });
}

export function getIou(id: number): Iou | null {
  const r = first<IouRow & { paid: number }>(`${IOU_SQL} WHERE i.id = ?`, [id]);
  return r ? withRemaining(r) : null;
}

/** Open IOUs first (soonest due, then newest), then settled ones. */
export function listIous(includeSettled = true): Iou[] {
  return all<IouRow & { paid: number }>(
    `${IOU_SQL} ${includeSettled ? '' : 'WHERE i.settled_at IS NULL'}
     ORDER BY (i.settled_at IS NOT NULL), (i.due_at IS NULL), i.due_at, i.created_at DESC, i.id DESC`,
  ).map(withRemaining);
}

export function listPayments(iouId: number): IouPaymentRow[] {
  return all<IouPaymentRow>('SELECT * FROM iou_payments WHERE iou_id = ? ORDER BY timestamp DESC, id DESC', [iouId]);
}

/**
 * Record a repayment (capped at what's left). Money comes in for a loan you
 * gave, goes out for one you took. Settles the IOU once fully paid.
 * Returns the amount recorded.
 */
export function recordPayment(iouId: number, cents: number, walletId: number | null, timestamp = Date.now()): number {
  const iou = getIou(iouId);
  if (!iou || iou.settled_at != null) return 0;
  const amount = Math.min(Math.round(cents), iou.remaining);
  if (amount <= 0) return 0;
  atomically(() => {
    let txId: number | null = null;
    if (walletId != null) {
      const type = iou.direction === 'lent' ? 'income' : 'expense';
      txId = logMovement(
        walletId,
        type,
        amount,
        iou.direction === 'lent' ? `${iou.person} paid back` : `Paid back ${iou.person}`,
        timestamp,
      );
    }
    run('INSERT INTO iou_payments (iou_id, amount, tx_id, timestamp) VALUES (?, ?, ?, ?)', [iouId, amount, txId, timestamp]);
    if (amount >= iou.remaining) run('UPDATE ious SET settled_at = ? WHERE id = ?', [timestamp, iouId]);
  });
  return amount;
}

/** Close an IOU without more money moving (forgiven, or paid in kind). */
export function settleIou(id: number, at = Date.now()) {
  run('UPDATE ious SET settled_at = ? WHERE id = ? AND settled_at IS NULL', [at, id]);
}

export function reopenIou(id: number) {
  const iou = getIou(id);
  if (iou && iou.remaining > 0) run('UPDATE ious SET settled_at = NULL WHERE id = ?', [id]);
}

export function updateIou(id: number, patch: { person?: string; note?: string; dueAt?: number | null }) {
  const iou = getIou(id);
  if (!iou) return;
  const person = (patch.person ?? iou.person).trim() || iou.person;
  run('UPDATE ious SET person = ?, note = ?, due_at = ? WHERE id = ?', [
    person,
    (patch.note ?? iou.note).trim(),
    patch.dueAt === undefined ? iou.due_at : patch.dueAt,
    id,
  ]);
}

/** Delete an IOU and every transaction it logged. */
export function deleteIou(id: number) {
  const iou = first<IouRow>('SELECT * FROM ious WHERE id = ?', [id]);
  if (!iou) return;
  atomically(() => {
    const txIds = [iou.tx_id, ...listPayments(id).map(p => p.tx_id)].filter((t): t is number => t != null);
    for (const t of txIds) run('DELETE FROM transactions WHERE id = ?', [t]);
    run('DELETE FROM iou_payments WHERE iou_id = ?', [id]);
    run('DELETE FROM ious WHERE id = ?', [id]);
  });
}

/** Names used before, most recent first, for quick picking. */
export function recentPeople(limit = 6): string[] {
  return all<{ person: string }>(
    'SELECT person FROM ious GROUP BY lower(person) ORDER BY MAX(created_at) DESC LIMIT ?',
    [limit],
  ).map(r => r.person);
}

/** What's still owed each way, per currency (open IOUs only). */
export function iouTotals(ious: Iou[]) {
  const out = { owedToYou: { USD: 0, ZiG: 0 }, youOwe: { USD: 0, ZiG: 0 } };
  for (const i of ious) {
    if (i.settled_at != null) continue;
    (i.direction === 'lent' ? out.owedToYou : out.youOwe)[i.currency] += i.remaining;
  }
  return out;
}

const DAY = 86_400_000;

/** "Due today", "Due in 3 days", "2 days late" — relative to `now`'s calendar day. */
export function dueLabel(dueAt: number | null, now = Date.now()): { text: string; late: boolean } | null {
  if (dueAt == null) return null;
  const start = (t: number) => new Date(new Date(t).toDateString()).getTime();
  const days = Math.round((start(dueAt) - start(now)) / DAY);
  if (days === 0) return { text: 'Due today', late: false };
  if (days === 1) return { text: 'Due tomorrow', late: false };
  if (days > 1) return { text: `Due in ${days} days`, late: false };
  return { text: days === -1 ? '1 day late' : `${-days} days late`, late: true };
}
