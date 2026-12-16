/**
 * Mukando — rotating savings groups. Every member pays the same amount each
 * round; each round one member takes the whole pot. We track *your* side:
 * the rounds you've paid and the payout you receive on your turn.
 *
 * Contributions and payouts are logged under a "Mukando" category, which
 * counts as saving (money put away, then taken back out), not spending.
 */
import type { MukandoEntryRow, MukandoFrequency, MukandoGroupRow, WalletRow } from '@/api/db';
import { all, atomically, first, insert, run } from '@/api/sql';

export const MUKANDO_CATEGORY_NAME = 'Mukando';

export type NewMukando = {
  name: string;
  contribution: number;
  currency: 'USD' | 'ZiG';
  frequency: MukandoFrequency;
  members: number;
  myTurn: number;
  startAt: number;
};

export function validateMukando(g: NewMukando): string | null {
  if (!g.name.trim()) return 'Give the group a name';
  if (!(g.contribution > 0)) return 'Enter the amount each member pays';
  if (!Number.isInteger(g.members) || g.members < 2 || g.members > 50) return 'Members must be between 2 and 50';
  if (!Number.isInteger(g.myTurn) || g.myTurn < 1 || g.myTurn > g.members) return `Your turn must be between 1 and ${g.members}`;
  return null;
}

export function createMukando(g: NewMukando, now = Date.now()): number {
  const error = validateMukando(g);
  if (error) throw new Error(error);
  return insert(
    `INSERT INTO mukando_groups (name, contribution, currency, frequency, members, my_turn, start_at, archived, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [g.name.trim(), g.contribution, g.currency, g.frequency, g.members, g.myTurn, g.startAt, now],
  );
}

export function listMukando(includeArchived = false): MukandoGroupRow[] {
  return all<MukandoGroupRow>(
    `SELECT * FROM mukando_groups ${includeArchived ? '' : 'WHERE archived = 0'} ORDER BY archived, created_at DESC, id DESC`,
  );
}

export function getMukando(id: number): MukandoGroupRow | null {
  return first<MukandoGroupRow>('SELECT * FROM mukando_groups WHERE id = ?', [id]);
}

export function listEntries(groupId?: number): MukandoEntryRow[] {
  return groupId == null
    ? all<MukandoEntryRow>('SELECT * FROM mukando_entries ORDER BY timestamp, id')
    : all<MukandoEntryRow>('SELECT * FROM mukando_entries WHERE group_id = ? ORDER BY timestamp, id', [groupId]);
}

export function setMukandoArchived(id: number, archived: boolean) {
  run('UPDATE mukando_groups SET archived = ? WHERE id = ?', [archived ? 1 : 0, id]);
}

function mukandoCategoryId(type: 'income' | 'expense'): number {
  const hit = first<{ id: number }>('SELECT id FROM categories WHERE lower(name) = ? AND type = ? LIMIT 1', [
    MUKANDO_CATEGORY_NAME.toLowerCase(),
    type,
  ]);
  return hit ? hit.id : insert('INSERT INTO categories (name, icon_name, type) VALUES (?, ?, ?)', [MUKANDO_CATEGORY_NAME, 'groups', type]);
}

function logMovement(walletId: number, type: 'income' | 'expense', cents: number, note: string, ts: number): number {
  const w = first<WalletRow>('SELECT * FROM wallets WHERE id = ?', [walletId]);
  if (!w) throw new Error('Wallet not found');
  return insert(
    `INSERT INTO transactions (type, amount, currency, rate, category_id, note, payment_method, timestamp, wallet_id)
     VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)`,
    [type, cents, w.currency, mukandoCategoryId(type), note, w.method, ts, w.id],
  );
}

/** Record your contribution for a round (once per round). Returns the entry id, or null if already paid. */
export function payRound(groupId: number, round: number, walletId: number | null, timestamp = Date.now()): number | null {
  const g = getMukando(groupId);
  if (!g || round < 1 || round > g.members) return null;
  if (first('SELECT id FROM mukando_entries WHERE group_id = ? AND round = ? AND kind = ?', [groupId, round, 'paid'])) return null;
  return atomically(() => {
    const txId = walletId != null ? logMovement(walletId, 'expense', g.contribution, `${g.name} · round ${round}`, timestamp) : null;
    return insert('INSERT INTO mukando_entries (group_id, round, kind, amount, tx_id, timestamp) VALUES (?, ?, ?, ?, ?, ?)', [
      groupId,
      round,
      'paid',
      g.contribution,
      txId,
      timestamp,
    ]);
  });
}

/** Record your payout (defaults to the full pot). Returns the entry id, or null if already received. */
export function receivePayout(
  groupId: number,
  walletId: number | null,
  amount?: number,
  timestamp = Date.now(),
): number | null {
  const g = getMukando(groupId);
  if (!g) return null;
  if (first('SELECT id FROM mukando_entries WHERE group_id = ? AND kind = ?', [groupId, 'received'])) return null;
  const cents = Math.round(amount ?? potSize(g));
  if (cents <= 0) return null;
  return atomically(() => {
    const txId = walletId != null ? logMovement(walletId, 'income', cents, `${g.name} payout`, timestamp) : null;
    return insert('INSERT INTO mukando_entries (group_id, round, kind, amount, tx_id, timestamp) VALUES (?, ?, ?, ?, ?, ?)', [
      groupId,
      g.my_turn,
      'received',
      cents,
      txId,
      timestamp,
    ]);
  });
}

/** Undo one contribution or payout, and the money it logged. */
export function deleteEntry(entryId: number) {
  const e = first<MukandoEntryRow>('SELECT * FROM mukando_entries WHERE id = ?', [entryId]);
  if (!e) return;
  atomically(() => {
    if (e.tx_id != null) run('DELETE FROM transactions WHERE id = ?', [e.tx_id]);
    run('DELETE FROM mukando_entries WHERE id = ?', [entryId]);
  });
}

/** Delete a group, its history and the money it logged. */
export function deleteMukando(id: number) {
  atomically(() => {
    for (const e of listEntries(id)) if (e.tx_id != null) run('DELETE FROM transactions WHERE id = ?', [e.tx_id]);
    run('DELETE FROM mukando_entries WHERE group_id = ?', [id]);
    run('DELETE FROM mukando_groups WHERE id = ?', [id]);
  });
}

// --- Schedule maths (pure) ---

export const potSize = (g: Pick<MukandoGroupRow, 'contribution' | 'members'>) => g.contribution * g.members;

/** Date of round `k` (1-based). Monthly rounds keep the start day, clamped to short months. */
export function roundDate(g: Pick<MukandoGroupRow, 'frequency' | 'start_at'>, k: number): number {
  const s = new Date(g.start_at);
  if (g.frequency === 'weekly') {
    return new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7 * (k - 1), s.getHours(), s.getMinutes()).getTime();
  }
  const y = s.getFullYear();
  const m = s.getMonth() + k - 1;
  const last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(s.getDate(), last), s.getHours(), s.getMinutes()).getTime();
}

const startOfDay = (t: number) => new Date(new Date(t).toDateString()).getTime();

/** The round that's due as of `now` (0 before the first round; capped at the last round). */
export function currentRound(g: Pick<MukandoGroupRow, 'frequency' | 'start_at' | 'members'>, now = Date.now()): number {
  const today = startOfDay(now);
  let k = 0;
  while (k < g.members && startOfDay(roundDate(g, k + 1)) <= today) k++;
  return k;
}

export type MukandoStatus = {
  pot: number;
  paidRounds: number[];
  paidTotal: number;
  received: MukandoEntryRow | null;
  current: number;
  /** Rounds that are due but not yet paid. */
  behind: number[];
  /** The next round to pay (lowest unpaid), or null when all paid. */
  nextToPay: number | null;
  nextToPayDate: number | null;
  payoutDate: number;
  /** It's your turn (or past it) and you haven't recorded the payout. */
  payoutDue: boolean;
  done: boolean;
};

export function mukandoStatus(g: MukandoGroupRow, entries: MukandoEntryRow[], now = Date.now()): MukandoStatus {
  const mine = entries.filter(e => e.group_id === g.id);
  const paidRounds = [...new Set(mine.filter(e => e.kind === 'paid').map(e => e.round))].sort((a, b) => a - b);
  const paid = new Set(paidRounds);
  const received = mine.find(e => e.kind === 'received') ?? null;
  const current = currentRound(g, now);
  const behind: number[] = [];
  for (let k = 1; k <= current; k++) if (!paid.has(k)) behind.push(k);
  let nextToPay: number | null = null;
  for (let k = 1; k <= g.members; k++) {
    if (!paid.has(k)) {
      nextToPay = k;
      break;
    }
  }
  return {
    pot: potSize(g),
    paidRounds,
    paidTotal: mine.filter(e => e.kind === 'paid').reduce((s, e) => s + e.amount, 0),
    received,
    current,
    behind,
    nextToPay,
    nextToPayDate: nextToPay != null ? roundDate(g, nextToPay) : null,
    payoutDate: roundDate(g, g.my_turn),
    payoutDue: !received && current >= g.my_turn,
    done: nextToPay == null && !!received,
  };
}
