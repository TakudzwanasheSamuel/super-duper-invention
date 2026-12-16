import { DEFAULT_CONFIG, validateConfig } from '../config';

describe('validateConfig', () => {
  it('accepts an announcement and a version, dropping the v', () => {
    const r = validateConfig({ announcement: { text: ' Hello ', level: 'warning' }, minVersion: 'v1.2.0' }, 1000);
    expect(r).toEqual({
      ok: true,
      config: { announcement: { id: '1000', text: 'Hello', level: 'warning' }, minVersion: '1.2.0', updatedAt: 1000 },
    });
  });

  it('clears both when they are empty', () => {
    expect(validateConfig({ announcement: null, minVersion: '' }, 5)).toEqual({
      ok: true,
      config: { ...DEFAULT_CONFIG, updatedAt: 5 },
    });
  });

  it('treats unknown levels as info', () => {
    const r = validateConfig({ announcement: { text: 'x', level: 'shout' } }, 1);
    expect(r.ok && r.config.announcement?.level).toBe('info');
  });

  it('keeps the id when the announcement is unchanged so dismissed banners stay dismissed', () => {
    const prev = { announcement: { id: 'old', text: 'Hi', level: 'info' as const }, minVersion: null, updatedAt: 1 };
    const same = validateConfig({ announcement: { text: 'Hi', level: 'info' } }, 99, prev);
    const changed = validateConfig({ announcement: { text: 'Hi!', level: 'info' } }, 99, prev);
    expect(same.ok && same.config.announcement?.id).toBe('old');
    expect(changed.ok && changed.config.announcement?.id).toBe('99');
  });

  it('reports every problem', () => {
    const r = validateConfig({ announcement: { text: '   ' }, minVersion: 'latest' });
    expect(r).toEqual({ ok: false, errors: ['Announcement text is empty', 'Minimum version must look like 1.2.0'] });
    const long = validateConfig({ announcement: { text: 'x'.repeat(281) } });
    expect(long.ok).toBe(false);
  });
});
