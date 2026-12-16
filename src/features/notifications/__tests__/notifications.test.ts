import { initDB } from '@/api/db';
import { replaceReminders } from '../notify';
import { nextNudgeAt, nudgeText, readDaily, syncDailyNudge, writeDaily } from '../daily';
import { billReminders } from '@/store/useSubscriptionStore';

const N = jest.requireMock('expo-notifications');

beforeEach(() => initDB());

describe('replaceReminders', () => {
  it('replaces only reminders with the same prefix', async () => {
    await replaceReminders('bill-', [
      { identifier: 'bill-1', title: 'a', body: 'b', trigger: { type: 'monthly', day: 1, hour: 9, minute: 0 } },
    ]);
    await replaceReminders('daily-', [{ identifier: 'daily-log', title: 'a', body: 'b', trigger: { type: 'date', date: 1 } }]);
    await replaceReminders('bill-', [
      { identifier: 'bill-2', title: 'a', body: 'b', trigger: { type: 'monthly', day: 2, hour: 9, minute: 0 } },
    ]);
    expect([...N.__scheduled.keys()].sort()).toEqual(['bill-2', 'daily-log']);
  });

  it('gives up quietly without permission', async () => {
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, status: 'denied' });
    N.requestPermissionsAsync.mockResolvedValueOnce({ granted: false, status: 'denied' });
    expect(await replaceReminders('x-', [])).toBe(false);
  });
});

describe('billReminders', () => {
  it('builds monthly reminders, clamping to day 28 and wording income', () => {
    const r = billReminders([
      { id: 1, service_name: 'Rent', amount: 25000, currency: 'USD', billing_day: 31, category_id: null },
      { id: 2, service_name: 'Salary', amount: 85000, currency: 'USD', billing_day: 25, category_id: null, type: 'income' },
    ]);
    expect(r[0]).toEqual({
      identifier: 'bill-1',
      title: 'Bill due today',
      body: 'Rent renews today (USD 250.00).',
      trigger: { type: 'monthly', day: 28, hour: 9, minute: 0 },
    });
    expect(r[1]).toMatchObject({ title: 'Payday', body: 'Salary (USD 850.00) is expected today.' });
  });
});

describe('daily nudge', () => {
  const at = { hour: 19, minute: 30 };
  it('fires today if not logged and not yet time, otherwise tomorrow', () => {
    expect(nextNudgeAt(at, false, new Date(2026, 11, 16, 10))).toEqual(new Date(2026, 11, 16, 19, 30));
    expect(nextNudgeAt(at, true, new Date(2026, 11, 16, 10))).toEqual(new Date(2026, 11, 17, 19, 30));
    expect(nextNudgeAt(at, false, new Date(2026, 11, 31, 20))).toEqual(new Date(2027, 0, 1, 19, 30));
  });

  it('mentions the streak when there is one', () => {
    expect(nudgeText(5).title).toBe('🔥 5-day streak');
    expect(nudgeText(0).title).toBe('Quick check-in');
  });

  it('defaults off and schedules one nudge when enabled', async () => {
    expect(readDaily()).toEqual({ enabled: false, hour: 19, minute: 30 });
    await syncDailyNudge({ loggedToday: false, streak: 0 });
    expect(N.__scheduled.size).toBe(0);
    writeDaily({ enabled: true, hour: 21, minute: 0 });
    await syncDailyNudge({ loggedToday: true, streak: 3, now: new Date(2026, 11, 16, 12) });
    const req = N.__scheduled.get('daily-log');
    expect(req).toMatchObject({ content: { title: '🔥 3-day streak' }, trigger: { type: 'date', date: new Date(2026, 11, 17, 21).getTime() } });
    writeDaily({ enabled: false, hour: 21, minute: 0 });
    await syncDailyNudge({ loggedToday: true, streak: 3 });
    expect(N.__scheduled.has('daily-log')).toBe(false);
  });
});
