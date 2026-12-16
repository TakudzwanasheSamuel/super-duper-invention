/**
 * Monthly Wrapped: a short, shareable story of one month's money.
 */
import { expenseByDay, expenseByMonth, totalsByMonth } from '@/api/queries';
import type { Currency } from '@/api/queries';
import { all } from '@/api/sql';
import {
  categoryBreakdown,
  compareMonths,
  dailyTotals,
  MonthKey,
  monthBounds,
  monthLabel,
  monthlyTrend,
  shiftMonth,
} from '@/features/insights/compute';
import { convertAmountCents, formatCurrency, isNonSpendCategoryName } from '@/utils/finance';

type Ctx = { names: Map<number, string>; primary: Currency; rate: number };

export type Persona = { emoji: string; title: string; line: string };

export type Wrapped = {
  month: MonthKey;
  label: string;
  spent: number;
  income: number;
  kept: number | null;
  change: ReturnType<typeof compareMonths>;
  logs: number;
  daysLogged: number;
  daysInMonth: number;
  noSpendDays: number;
  top: { name: string; cents: number; share: number } | null;
  biggest: { label: string; cents: number; day: number } | null;
  bigDay: { day: number; cents: number } | null;
  wallet: { name: string; uses: number } | null;
  saved: number;
  persona: Persona;
};

const SPEND_ROW_SQL = `SELECT t.amount, t.currency, t.note, t.timestamp, c.name AS category FROM transactions t
  LEFT JOIN categories c ON c.id = t.category_id
  WHERE t.type = 'expense' AND t.timestamp >= ? AND t.timestamp < ?`;

/** Pick a light-hearted label for how the month went. */
export function personaFor(w: Pick<Wrapped, 'kept' | 'top' | 'noSpendDays' | 'daysLogged' | 'daysInMonth' | 'spent'>): Persona {
  const top = w.top?.name.toLowerCase() ?? '';
  if (w.spent === 0) return { emoji: '🌱', title: 'Fresh start', line: 'A quiet month. Next month is yours to write.' };
  if (w.kept != null && w.kept >= 0.3) return { emoji: '🏦', title: 'The Saver', line: 'You kept a big slice of what came in. Proper discipline.' };
  if (w.kept != null && w.kept < 0) return { emoji: '🎢', title: 'The Rollercoaster', line: 'More went out than came in. Next month, steadier.' };
  // No-spend days only mean something if you log most days.
  if (w.noSpendDays >= 10 && w.daysLogged >= 10) return { emoji: '🧘', title: 'The Minimalist', line: `${w.noSpendDays} days without spending a cent.` };
  if (top.includes('transport') || top.includes('fuel')) return { emoji: '🚌', title: 'The Commuter', line: 'Kombi fares were your biggest story.' };
  if (top.includes('grocer') || top.includes('food')) return { emoji: '🛒', title: 'The Provider', line: 'Keeping the house fed came first.' };
  if (top.includes('rent') || top.includes('housing')) return { emoji: '🏠', title: 'The Homemaker', line: 'A roof over your head took the lead.' };
  if (top.includes('airtime') || top.includes('data') || top.includes('tech')) return { emoji: '📶', title: 'Always Online', line: 'Data and tech were your top spend.' };
  if (w.daysLogged >= Math.round(w.daysInMonth * 0.8)) return { emoji: '📒', title: 'The Bookkeeper', line: 'You logged almost every single day.' };
  return { emoji: '✨', title: 'The All-Rounder', line: 'A balanced month across the board.' };
}

export function buildWrapped(month: MonthKey, ctx: Ctx): Wrapped {
  const b = monthBounds(month);
  const isSpend = (name?: string | null) => !isNonSpendCategoryName(name ?? undefined);
  const conv = (cents: number, c: Currency) => convertAmountCents(cents, c, ctx.primary, ctx.rate);

  const prevStart = monthBounds(shiftMonth(month, -1)).start;
  const byMonth = expenseByMonth(prevStart, b.end);
  const trend = monthlyTrend(byMonth, month, 2, ctx);
  const spent = trend[1].cents;
  const incomeTrend = monthlyTrend(totalsByMonth('income', b.start, b.end), month, 1, ctx);
  const income = incomeTrend[0].cents;

  const daily = dailyTotals(expenseByDay(b.start, b.end), month, ctx);
  const now = Date.now();
  // For the running month, only count days that have happened.
  const daysSoFar = now >= b.end ? b.days : now < b.start ? 0 : new Date(now).getDate();
  const noSpendDays = daily.slice(0, daysSoFar).filter(v => v === 0).length;
  let bigDay: Wrapped['bigDay'] = null;
  daily.forEach((v, i) => {
    if (v > 0 && (!bigDay || v > bigDay.cents)) bigDay = { day: i + 1, cents: v };
  });

  const counts = all<{ logs: number; days: number }>(
    `SELECT COUNT(*) AS logs, COUNT(DISTINCT date(timestamp / 1000, 'unixepoch', 'localtime')) AS days
     FROM transactions WHERE timestamp >= ? AND timestamp < ?`,
    [b.start, b.end],
  )[0] ?? { logs: 0, days: 0 };

  let biggest: Wrapped['biggest'] = null;
  for (const r of all<{ amount: number; currency: Currency; note: string; timestamp: number; category: string | null }>(
    `${SPEND_ROW_SQL} ORDER BY t.amount DESC LIMIT 40`,
    [b.start, b.end],
  )) {
    if (!isSpend(r.category)) continue;
    const cents = conv(r.amount, r.currency);
    if (!biggest || cents > biggest.cents) {
      biggest = { label: r.note?.trim() || r.category || 'Something', cents, day: new Date(r.timestamp).getDate() };
    }
  }

  const wallet =
    all<{ name: string; uses: number }>(
      `SELECT w.name, COUNT(*) AS uses FROM transactions t JOIN wallets w ON w.id = t.wallet_id
       WHERE t.timestamp >= ? AND t.timestamp < ? GROUP BY w.id ORDER BY uses DESC, w.id LIMIT 1`,
      [b.start, b.end],
    )[0] ?? null;

  const saved = all<{ type: string; currency: Currency; total: number }>(
    `SELECT t.type, t.currency, SUM(t.amount) AS total FROM transactions t JOIN categories c ON c.id = t.category_id
     WHERE lower(c.name) IN ('savings', 'savings goal') AND t.timestamp >= ? AND t.timestamp < ?
     GROUP BY t.type, t.currency`,
    [b.start, b.end],
  ).reduce((s, r) => s + (r.type === 'expense' ? 1 : -1) * conv(r.total, r.currency), 0);

  const breakdown = categoryBreakdown(byMonth, month, ctx, 1);
  const topSlice = breakdown.find(s => s.categoryId !== -1);
  const top = topSlice ? { name: topSlice.name, cents: topSlice.cents, share: topSlice.share } : null;
  const kept = income > 0 ? (income - spent) / income : null;

  const base = {
    month,
    label: monthLabel(month),
    spent,
    income,
    kept,
    change: compareMonths(spent, trend[0].cents),
    logs: counts.logs,
    daysLogged: counts.days,
    daysInMonth: b.days,
    noSpendDays,
    top,
    biggest,
    bigDay,
    wallet,
    saved: Math.max(0, saved),
  };
  return { ...base, persona: personaFor(base) };
}

/** Plain-text summary for sharing. Amounts are left out when `hide` is set. */
export function wrappedShareText(w: Wrapped, currency: Currency, hide = false): string {
  const m = (c: number) => (hide ? '••••' : formatCurrency(c / 100, currency));
  const lines = [
    `My ${w.label} on myBudget ${w.persona.emoji}`,
    `${w.persona.title}: ${w.persona.line}`,
    `Spent ${m(w.spent)}${w.change.pct != null ? ` (${w.change.pct > 0 ? '+' : ''}${w.change.pct}% vs last month)` : ''}`,
  ];
  if (w.kept != null) lines.push(w.kept >= 0 ? `Kept ${Math.round(w.kept * 100)}% of what came in` : 'Spent more than came in');
  if (w.top) lines.push(`Top category: ${w.top.name} (${Math.round(w.top.share * 100)}%)`);
  lines.push(`Logged ${w.logs} ${w.logs === 1 ? 'entry' : 'entries'} on ${w.daysLogged} days · ${w.noSpendDays} no-spend days`);
  return lines.join('\n');
}

/** The month whose Wrapped to offer on Home: last month, during the first week. */
export function wrappedToOffer(now = new Date()): MonthKey | null {
  if (now.getDate() > 7) return null;
  return shiftMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, -1);
}
