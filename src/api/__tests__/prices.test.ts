import { initDB, migrateToVersionForTests, SCHEMA_VERSION } from '@/api/db';
import { all, first, insert } from '@/api/sql';
import { basketTrend, cheapestStore, lastChange, priceHistory, recentStores, recordPrice } from '@/api/prices';

describe('migration v10', () => {
  it('seeds price history from the list as it stands', () => {
    migrateToVersionForTests(9);
    insert("INSERT INTO grocery_items (name, default_price, currency) VALUES ('Bread', 120, 'USD')");
    insert("INSERT INTO grocery_items (name, default_price, currency) VALUES ('Free', 0, 'USD')");
    initDB();
    expect(first<{ user_version: number }>('PRAGMA user_version')!.user_version).toBe(SCHEMA_VERSION);
    expect(all<any>('SELECT item_id, price, currency, store FROM grocery_prices')).toEqual([
      { item_id: 1, price: 120, currency: 'USD', store: '' },
    ]);
  });
});

describe('prices', () => {
  let bread: number;
  beforeEach(() => {
    initDB();
    bread = insert("INSERT INTO grocery_items (name, default_price, currency) VALUES ('Bread', 100, 'USD')");
  });

  it('records only real changes', () => {
    expect(recordPrice(bread, 100, 'USD', '', 1)).toBe(true);
    expect(recordPrice(bread, 100, 'USD', ' ', 2)).toBe(false);
    expect(recordPrice(bread, 100, 'USD', 'TM', 3)).toBe(true);
    expect(recordPrice(bread, 0, 'USD', '', 4)).toBe(false);
    expect(recordPrice(bread, 120, 'USD', 'TM', 5)).toBe(true);
    expect(priceHistory(bread).map(p => [p.price, p.store])).toEqual([
      [120, 'TM'],
      [100, 'TM'],
      [100, ''],
    ]);
    expect(recentStores()).toEqual(['TM']);
  });

  it('measures the latest change in the same currency', () => {
    recordPrice(bread, 100, 'USD', '', 1);
    recordPrice(bread, 2500, 'ZiG', '', 2);
    expect(lastChange(priceHistory(bread))).toBeNull();
    recordPrice(bread, 2000, 'ZiG', '', 3);
    expect(lastChange(priceHistory(bread))).toEqual({ from: 2500, to: 2000, pct: -0.2 });
    expect(lastChange([])).toBeNull();
  });

  it('finds the cheapest recent shop by its latest price', () => {
    const now = 1000 * 864e5;
    recordPrice(bread, 90, 'USD', 'Spar', now - 300 * 864e5); // too old
    recordPrice(bread, 130, 'USD', 'OK', now - 20 * 864e5);
    recordPrice(bread, 110, 'USD', 'TM', now - 10 * 864e5);
    recordPrice(bread, 125, 'USD', 'OK', now - 5 * 864e5);
    const c = cheapestStore(priceHistory(bread), 'USD', now)!;
    expect([c.store, c.price, c.dearest.store, c.dearest.price]).toEqual(['TM', 110, 'OK', 125]);
    expect(cheapestStore(priceHistory(bread), 'ZiG', now)).toBeNull();
  });

  it('compares the list now with its first prices', () => {
    const oil = insert("INSERT INTO grocery_items (name, default_price, currency) VALUES ('Oil', 5000, 'ZiG')");
    recordPrice(bread, 100, 'USD', '', 10);
    recordPrice(oil, 5000, 'ZiG', '', 20);
    const toUsd = (c: number, cur: 'USD' | 'ZiG') => (cur === 'ZiG' ? c / 25 : c);
    expect(basketTrend([{ id: bread, default_price: 100, currency: 'USD' }, { id: oil, default_price: 5000, currency: 'ZiG' }], toUsd)).toBeNull();
    const t = basketTrend([{ id: bread, default_price: 150, currency: 'USD' }, { id: oil, default_price: 5000, currency: 'ZiG' }], toUsd)!;
    expect(t.since).toBe(10);
    expect(t.pct).toBeCloseTo(50 / 300);
  });
});
