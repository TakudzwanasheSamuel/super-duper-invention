/**
 * Split a bill you paid: your share is logged as spending, everyone else's
 * share becomes an IOU ("owes you"), all from the wallet you paid with.
 */
import { createIou } from '@/api/ious';
import { atomically, first, insert } from '@/api/sql';
import type { WalletRow } from '@/api/db';

export type SplitMode = 'even' | 'custom';

export type SplitShare = { person: string; cents: number };

/**
 * Divide `total` evenly between you and `others` people. Odd cents land on
 * the first shares so the parts always add up to the total exactly.
 * Returns [yourShare, ...othersShares].
 */
export function evenShares(total: number, others: number): number[] {
  const n = others + 1;
  if (total <= 0 || n < 1) return Array(Math.max(n, 1)).fill(0);
  const base = Math.floor(total / n);
  const extra = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

export type SplitPlan = { mine: number; shares: SplitShare[]; owedToYou: number };

/**
 * Work out who owes what. In custom mode each person's amount is given and
 * your share is whatever is left. Returns an error message when it can't add up.
 */
export function planSplit(
  total: number,
  people: { person: string; cents?: number }[],
  mode: SplitMode,
): SplitPlan | { error: string } {
  if (!(total > 0)) return { error: 'Enter the total' };
  const named = people.map(p => ({ ...p, person: p.person.trim() })).filter(p => p.person);
  if (!named.length) return { error: 'Add who you split it with' };
  const lower = named.map(p => p.person.toLowerCase());
  if (new Set(lower).size !== lower.length) return { error: 'Each person only once' };

  if (mode === 'even') {
    const [mine, ...rest] = evenShares(total, named.length);
    const shares = named.map((p, i) => ({ person: p.person, cents: rest[i] }));
    return { mine, shares, owedToYou: total - mine };
  }
  const shares = named.map(p => ({ person: p.person, cents: Math.max(0, Math.round(p.cents ?? 0)) }));
  if (shares.some(s => s.cents <= 0)) return { error: 'Give everyone an amount' };
  const owedToYou = shares.reduce((s, p) => s + p.cents, 0);
  if (owedToYou > total) return { error: 'Shares add up to more than the total' };
  return { mine: total - owedToYou, shares, owedToYou };
}

export type NewSplit = {
  total: number;
  walletId: number;
  categoryId: number | null;
  note: string;
  people: { person: string; cents?: number }[];
  mode: SplitMode;
  dueAt?: number | null;
  timestamp?: number;
};

/** Save a split: your share as an expense, one IOU per person. Returns the IOU ids. */
export function saveSplit(s: NewSplit): { expenseId: number | null; iouIds: number[] } {
  const plan = planSplit(s.total, s.people, s.mode);
  if ('error' in plan) throw new Error(plan.error);
  const w = first<WalletRow>('SELECT * FROM wallets WHERE id = ?', [s.walletId]);
  if (!w) throw new Error('Wallet not found');
  const ts = s.timestamp ?? Date.now();
  const what = s.note.trim();
  return atomically(() => {
    const expenseId =
      plan.mine > 0
        ? insert(
            `INSERT INTO transactions (type, amount, currency, rate, category_id, note, payment_method, timestamp, wallet_id)
             VALUES ('expense', ?, ?, 1, ?, ?, ?, ?, ?)`,
            [plan.mine, w.currency, s.categoryId, what ? `${what} (my share)` : 'My share', w.method, ts, w.id],
          )
        : null;
    const iouIds = plan.shares.map(p =>
      createIou({
        person: p.person,
        direction: 'lent',
        amount: p.cents,
        currency: w.currency,
        note: what ? `Share of ${what}` : 'Share of a bill',
        walletId: w.id,
        dueAt: s.dueAt ?? null,
        timestamp: ts,
      }),
    );
    return { expenseId, iouIds };
  });
}
