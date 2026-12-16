import { dayKey, dayTitle, groupByDay, loggingStreak } from '../activity';
import { dayPart, greeting } from '../greeting';
import type { TransactionRow } from '@/api/db';

describe('greeting', () => {
  it.each([
    [6, 'morning'],
    [12, 'afternoon'],
    [18, 'evening'],
    [23, 'night'],
    [3, 'night'],
  ])('%p:00 is %p', (h, part) => {
    expect(dayPart(new Date(2026, 11, 16, h))).toBe(part);
  });

  it('rotates languages by day and uses the first name', () => {
    const langs = [14, 15, 16].map(d => greeting(new Date(2026, 11, d, 8), 'Takudzwanashe Samuel').lang);
    expect(new Set(langs).size).toBe(3);
    const g = greeting(new Date(2026, 11, 16, 8), 'Takudzwanashe Samuel');
    expect(g.title).toMatch(/^(Good morning|Mangwanani|Livukile), Takudzwanashe$/);
    expect(g.subtitle.length).toBeGreaterThan(0);
  });

  it('skips the placeholder guest name', () => {
    expect(greeting(new Date(2026, 11, 16, 8), 'Guest').title).not.toMatch(/Guest/);
  });
});

describe('loggingStreak', () => {
  const now = new Date(2026, 11, 16, 20);
  it('counts back from today', () => {
    expect(loggingStreak(['2026-12-16', '2026-12-15', '2026-12-14', '2026-12-12'], now)).toEqual({
      count: 3,
      loggedToday: true,
      atRisk: false,
    });
  });
  it('keeps yesterday’s streak alive but at risk', () => {
    expect(loggingStreak(['2026-12-15', '2026-12-14'], now)).toEqual({ count: 2, loggedToday: false, atRisk: true });
  });
  it('is zero after a missed day', () => {
    expect(loggingStreak(['2026-12-13'], now).count).toBe(0);
  });
  it('crosses month boundaries', () => {
    expect(loggingStreak(['2027-01-01', '2026-12-31', '2026-12-30'], new Date(2027, 0, 1, 9)).count).toBe(3);
  });
});

describe('groupByDay', () => {
  const now = new Date(2026, 11, 16, 20);
  const row = (id: number, d: Date): TransactionRow => ({
    id, type: 'expense', amount: 100, currency: 'USD', rate: 1, category_id: null,
    note: '', payment_method: 'cash', timestamp: d.getTime(),
  });

  it('groups newest first with friendly titles', () => {
    const sections = groupByDay(
      [
        row(1, new Date(2026, 11, 14, 9)),
        row(2, new Date(2026, 11, 16, 8)),
        row(3, new Date(2026, 11, 15, 22)),
        row(4, new Date(2026, 11, 16, 19)),
      ],
      now,
    );
    expect(sections.map(s => s.title)).toEqual(['Today', 'Yesterday', 'Mon 14 Dec']);
    expect(sections[0].items.map(r => r.id)).toEqual([4, 2]);
  });

  it('shows the year for older entries', () => {
    expect(dayTitle('2025-03-02', now)).toBe('Sun 2 Mar 2025');
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
