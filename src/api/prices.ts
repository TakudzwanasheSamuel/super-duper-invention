/**
 * Grocery price history: what each item on your list cost, when, and where.
 * Feeds "Cooking oil ▲ 12%", the cheapest shop for an item, and how much your
 * usual basket has gone up.
 */
import type { GroceryItemRow, GroceryPriceRow } from '@/api/db';
import { all, first, run } from '@/api/sql';

/**
 * Save a price point. Skipped when nothing changed (same price, currency
 * and shop as the latest point), so editing a name doesn't add noise.
 */
export function recordPrice(itemId: number, price: number, currency: 'USD' | 'ZiG', store = '', at = Date.now()): boolean {
  if (!(price > 0)) return false;
  const shop = store.trim();
  const last = first<GroceryPriceRow>(
    'SELECT * FROM grocery_prices WHERE item_id = ? ORDER BY recorded_at DESC, id DESC LIMIT 1',
    [itemId],
  );
  if (last && last.price === price && last.currency === currency && last.store === shop) return false;
  run('INSERT INTO grocery_prices (item_id, price, currency, store, recorded_at) VALUES (?, ?, ?, ?, ?)', [
    itemId,
    price,
    currency,
    shop,
    at,
  ]);
  return true;
}

export function priceHistory(itemId: number, limit = 12): GroceryPriceRow[] {
  return all<GroceryPriceRow>(
    'SELECT * FROM grocery_prices WHERE item_id = ? ORDER BY recorded_at DESC, id DESC LIMIT ?',
    [itemId, limit],
  );
}

export function deletePrices(itemId: number) {
  run('DELETE FROM grocery_prices WHERE item_id = ?', [itemId]);
}

export type PriceChange = { from: number; to: number; pct: number };

/** Change between the latest price and the one before it (same currency). */
export function lastChange(history: GroceryPriceRow[]): PriceChange | null {
  const [now, ...rest] = history;
  if (!now) return null;
  const prev = rest.find(p => p.currency === now.currency && p.price !== now.price);
  if (!prev || prev.price <= 0) return null;
  return { from: prev.price, to: now.price, pct: (now.price - prev.price) / prev.price };
}

/** Latest price changes for every item, keyed by item id (one query). */
export function changesByItem(): Map<number, PriceChange> {
  const rows = all<GroceryPriceRow>('SELECT * FROM grocery_prices ORDER BY item_id, recorded_at DESC, id DESC');
  const byItem = new Map<number, GroceryPriceRow[]>();
  for (const r of rows) {
    if (!byItem.has(r.item_id)) byItem.set(r.item_id, []);
    byItem.get(r.item_id)!.push(r);
  }
  const out = new Map<number, PriceChange>();
  byItem.forEach((h, id) => {
    const c = lastChange(h);
    if (c) out.set(id, c);
  });
  return out;
}

/** Cheapest shop by each shop's latest price in the last `days` (needs two or more shops). */
export function cheapestStore(history: GroceryPriceRow[], currency: 'USD' | 'ZiG', now = Date.now(), days = 180) {
  const latest = new Map<string, GroceryPriceRow>();
  for (const p of history) {
    if (!p.store || p.currency !== currency || p.recorded_at < now - days * 864e5) continue;
    if (!latest.has(p.store)) latest.set(p.store, p);
  }
  if (latest.size < 2) return null;
  const sorted = [...latest.values()].sort((a, b) => a.price - b.price);
  return { store: sorted[0].store, price: sorted[0].price, dearest: sorted[sorted.length - 1] };
}

export function recentStores(limit = 6): string[] {
  return all<{ store: string }>(
    "SELECT store FROM grocery_prices WHERE store <> '' GROUP BY lower(store) ORDER BY MAX(recorded_at) DESC LIMIT ?",
    [limit],
  ).map(r => r.store);
}

/**
 * How much your list costs now versus its first recorded prices, for items
 * whose currency hasn't changed. `since` is the oldest price used.
 */
export function basketTrend(
  items: Pick<GroceryItemRow, 'id' | 'default_price' | 'currency'>[],
  /** Put both currencies on one scale (e.g. into the primary currency). */
  convert: (cents: number, currency: 'USD' | 'ZiG') => number = c => c,
) {
  let then = 0;
  let now = 0;
  let since = Infinity;
  for (const i of items) {
    const firstPoint = first<GroceryPriceRow>(
      'SELECT * FROM grocery_prices WHERE item_id = ? AND currency = ? ORDER BY recorded_at, id LIMIT 1',
      [i.id, i.currency],
    );
    if (!firstPoint || firstPoint.price <= 0 || i.default_price <= 0) continue;
    then += convert(firstPoint.price, i.currency);
    now += convert(i.default_price, i.currency);
    since = Math.min(since, firstPoint.recorded_at);
  }
  if (then <= 0 || now === then) return null;
  return { pct: (now - then) / then, since };
}
