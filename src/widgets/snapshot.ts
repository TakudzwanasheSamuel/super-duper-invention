import { getPref } from '@/api/prefs';
import { all, first } from '@/api/sql';
import { holdingsByCurrency } from '@/api/wallets';
import { HIDE_AMOUNTS_PREF_KEY, THEME_PREF_KEY } from '@/store/useUserStore';
import { budgetStatus, monthInfo, safeToSpendToday, toPrimaryCents } from '@/features/budget/compute';
import { convertAmountCents, formatCurrency, isNonSpendCategoryName } from '@/utils/finance';

type Currency = 'USD' | 'ZiG';

export type WidgetSnapshot = {
  dark: boolean;
  hide: boolean;
  balance: string;
  todaySpent: string;
  /** "$12.40 left today" or null without a monthly budget. */
  safeToSpend: string | null;
  budgetRatio: number | null;
};

/**
 * Everything a home-screen widget shows, read straight from the database.
 * Widgets render in a background task where the app's stores aren't loaded.
 */
export function widgetSnapshot(now: Date = new Date()): WidgetSnapshot {
  const primary =
    first<{ primaryCurrency: Currency }>('SELECT primaryCurrency FROM users ORDER BY id DESC LIMIT 1')?.primaryCurrency ?? 'USD';
  const rate = first<{ rate: number }>('SELECT rate FROM rates_history ORDER BY timestamp DESC, id DESC LIMIT 1')?.rate || 1;
  const hide = getPref(HIDE_AMOUNTS_PREF_KEY) === '1';
  const dark = getPref(THEME_PREF_KEY) !== 'light';
  const money = (cents: number) => (hide ? '••••' : formatCurrency(cents / 100, primary));

  const h = holdingsByCurrency();
  const balance = convertAmountCents(h.USD, 'USD', primary, rate) + convertAmountCents(h.ZiG, 'ZiG', primary, rate);

  const names = new Map(all<{ id: number; name: string }>('SELECT id, name FROM categories').map(c => [c.id, c.name]));
  const spendSince = (from: number, to: number) =>
    all<{ category_id: number | null; currency: Currency; total: number }>(
      `SELECT category_id, currency, SUM(amount) AS total FROM transactions
       WHERE type = 'expense' AND timestamp >= ? AND timestamp < ? GROUP BY category_id, currency`,
      [from, to],
    )
      .filter(r => !isNonSpendCategoryName(r.category_id != null ? names.get(r.category_id) : undefined))
      .reduce((s, r) => s + convertAmountCents(r.total, r.currency, primary, rate), 0);

  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const today = spendSince(dayStart, dayStart + 864e5);

  let safe: string | null = null;
  let ratio: number | null = null;
  try {
    const raw = getPref('budget.monthly');
    const monthly = raw ? (JSON.parse(raw) as { cents: number; currency: Currency }) : null;
    if (monthly && monthly.cents > 0) {
      const m = monthInfo(now);
      const limit = toPrimaryCents(monthly, primary, rate);
      const spent = spendSince(m.start, m.end);
      ratio = budgetStatus(spent, limit).ratio;
      safe = ratio > 1 ? 'Over budget' : `${money(safeToSpendToday(limit, spent, m.daysLeft))} left today`;
    }
  } catch {
    // no budget
  }

  return { dark, hide, balance: money(balance), todaySpent: money(today), safeToSpend: safe, budgetRatio: ratio };
}
