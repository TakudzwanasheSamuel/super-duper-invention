import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { initDB } from '@/api/db';
import { run } from '@/api/sql';
import { setPref } from '@/api/prefs';
import { createWallet } from '@/api/wallets';
import { widgetSnapshot, WidgetSnapshot } from '../snapshot';
import { ADD_URI, MediumWidget, renderWidgetByName, SmallWidget } from '../Widgets';
import { widgetTaskHandler } from '../taskHandler';

/** Flatten a widget element tree to its text and click actions. */
const LIBRARY = new Set<unknown>([FlexWidget, TextWidget]);
function walk(el: any, out: { texts: string[]; clicks: unknown[] } = { texts: [], clicks: [] }) {
  if (!el || typeof el !== 'object') return out;
  // Expand our own components; read library widgets' props directly.
  if (typeof el.type === 'function' && !LIBRARY.has(el.type)) return walk(el.type(el.props), out);
  if (el.props?.text) out.texts.push(el.props.text);
  if (el.props?.clickAction) out.clicks.push({ action: el.props.clickAction, data: el.props.clickActionData });
  React.Children.toArray(el.props?.children).forEach(c => walk(c, out));
  return out;
}

const NOW = new Date(2026, 11, 16, 15);

beforeEach(() => {
  initDB();
  run("INSERT INTO users (userName, primaryCurrency) VALUES ('Taku', 'USD')");
  run('INSERT INTO rates_history (rate, timestamp) VALUES (25, 1)');
  createWallet({ method: 'ecocash', currency: 'USD', opening_cents: 10000 });
  createWallet({ method: 'cash', currency: 'ZiG', opening_cents: 50000 });
  const ins = (amount: number, ts: number, cat: number | null = 1) =>
    run("INSERT INTO transactions (type, amount, currency, rate, category_id, payment_method, timestamp, note) VALUES ('expense', ?, 'USD', 1, ?, 'cash', ?, '')", [amount, cat, ts]);
  ins(600, new Date(2026, 11, 16, 9).getTime());
  ins(400, new Date(2026, 11, 15, 9).getTime());
  ins(9999, new Date(2026, 11, 16, 10).getTime(), 6); // Savings: not spending
});

describe('widgetSnapshot', () => {
  it('shows real holdings, today’s spend (not savings) and theme', () => {
    const s = widgetSnapshot(NOW);
    // 100 + ZiG 500 @25 - 6 - 4 - 99.99 (all from cash USD wallet)
    expect(s).toMatchObject({ dark: true, hide: false, todaySpent: '$6.00', safeToSpend: null, budgetRatio: null });
    expect(s.balance).toBe('$10.01');
  });

  it('adds the daily allowance when a monthly budget exists', () => {
    setPref('budget.monthly', JSON.stringify({ cents: 32000, currency: 'USD' }));
    const s = widgetSnapshot(NOW);
    expect(s.budgetRatio).toBeCloseTo(1000 / 32000);
    expect(s.safeToSpend).toBe('$19.37 left today');
  });

  it('respects privacy and light theme', () => {
    setPref('privacy.hideAmounts', '1');
    setPref('themeMode', 'light');
    expect(widgetSnapshot(NOW)).toMatchObject({ hide: true, dark: false, balance: '••••', todaySpent: '••••' });
  });
});

describe('widgets', () => {
  const s: WidgetSnapshot = { dark: true, hide: false, balance: '$412.50', todaySpent: '$6.00', safeToSpend: '$19.37 left today', budgetRatio: 0.4 };

  it('small widget shows balance, today and a quick-add button', () => {
    const { texts, clicks } = walk(<SmallWidget s={s} />);
    expect(texts).toEqual(['BALANCE', '+', '$412.50', 'Today −$6.00']);
    expect(clicks).toEqual([{ action: 'OPEN_APP', data: undefined }, { action: 'OPEN_URI', data: { uri: ADD_URI } }]);
  });

  it('medium widget adds the allowance, or a nudge without a budget', () => {
    expect(walk(<MediumWidget s={s} />).texts).toContain('$19.37 left today');
    expect(walk(<MediumWidget s={{ ...s, safeToSpend: null, budgetRatio: null }} />).texts).toContain(
      'Set a budget to see your daily allowance',
    );
  });

  it('picks the widget by name', () => {
    expect(renderWidgetByName('MediumWidget', s).type).toBe(MediumWidget);
    expect(renderWidgetByName('SmallWidget', s).type).toBe(SmallWidget);
  });
});

describe('widgetTaskHandler', () => {
  it('renders on add/update/resize and ignores deletes', async () => {
    const renderWidget = jest.fn();
    const props = (widgetAction: string, widgetName = 'SmallWidget') =>
      ({ widgetAction, widgetInfo: { widgetName, widgetId: 1, height: 100, width: 100, screenInfo: {} }, renderWidget }) as any;
    await widgetTaskHandler(props('WIDGET_ADDED'));
    await widgetTaskHandler(props('WIDGET_RESIZED', 'MediumWidget'));
    await widgetTaskHandler(props('WIDGET_DELETED'));
    expect(renderWidget).toHaveBeenCalledTimes(2);
    expect(renderWidget.mock.calls[1][0].type).toBe(MediumWidget);
  });
});

describe('refreshWidgets', () => {
  it('does nothing off Android', () => {
    const { refreshWidgets } = jest.requireActual('../refresh');
    const update = jest.fn();
    refreshWidgets(0, update);
    expect(update).not.toHaveBeenCalled();
  });

  it('asks Android to redraw both widgets, debounced', async () => {
    jest.useFakeTimers();
    const { Platform } = jest.requireActual('react-native');
    const restore = jest.replaceProperty(Platform, 'OS', 'android');
    const requestWidgetUpdate = jest.fn(async (_: { widgetName: string }) => {});
    const { refreshWidgets } = jest.requireActual('../refresh');
    refreshWidgets(800, requestWidgetUpdate);
    refreshWidgets(800, requestWidgetUpdate);
    await jest.runAllTimersAsync();
    expect(requestWidgetUpdate.mock.calls.map((c: any) => c[0].widgetName)).toEqual(['SmallWidget', 'MediumWidget']);
    restore.restore();
    jest.useRealTimers();
  });
});
