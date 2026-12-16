import { initDB } from '@/api/db';
import { ANNOUNCEMENT_DISMISSED_PREF, UPDATE_DISMISSED_PREF, usePortalStore } from '../usePortalStore';
import { getPref } from '@/api/prefs';

const latest = (o = {}) => ({
  version: '9.0.0', apkUrl: 'https://dl/a.apk', notes: null, minVersion: null,
  announcement: { id: 'a1', text: 'Hello', level: 'info' as const }, ...o,
});

beforeEach(() => {
  initDB();
  usePortalStore.setState({ update: { kind: 'none' }, announcement: null, checkedAt: 0 });
});

it('loads the update and announcement, throttled', async () => {
  const fetcher = jest.fn(async () => latest());
  await usePortalStore.getState().check({ fetcher, now: 1e9 });
  expect(usePortalStore.getState().update).toMatchObject({ kind: 'available', version: '9.0.0' });
  expect(usePortalStore.getState().announcement?.id).toBe('a1');
  await usePortalStore.getState().check({ fetcher, now: 1e9 + 1000 });
  expect(fetcher).toHaveBeenCalledTimes(1);
  await usePortalStore.getState().check({ fetcher, now: 1e9 + 1000, force: true });
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('keeps what it had when offline', async () => {
  await usePortalStore.getState().check({ fetcher: async () => latest(), force: true });
  await usePortalStore.getState().check({ fetcher: async () => null, force: true });
  expect(usePortalStore.getState().update.kind).toBe('available');
});

it('remembers dismissals per announcement and per version', async () => {
  await usePortalStore.getState().check({ fetcher: async () => latest(), force: true });
  usePortalStore.getState().dismissAnnouncement();
  usePortalStore.getState().dismissUpdate();
  expect(getPref(ANNOUNCEMENT_DISMISSED_PREF)).toBe('a1');
  expect(getPref(UPDATE_DISMISSED_PREF)).toBe('9.0.0');

  await usePortalStore.getState().check({ fetcher: async () => latest(), force: true });
  expect(usePortalStore.getState().announcement).toBeNull();
  expect(usePortalStore.getState().update.kind).toBe('none');

  await usePortalStore.getState().check({
    fetcher: async () => latest({ version: '9.1.0', announcement: { id: 'a2', text: 'New', level: 'info' } }),
    force: true,
  });
  expect(usePortalStore.getState().announcement?.id).toBe('a2');
  expect(usePortalStore.getState().update).toMatchObject({ version: '9.1.0' });
});

it('a required update cannot be dismissed', async () => {
  await usePortalStore.getState().check({ fetcher: async () => latest({ minVersion: '8.0.0' }), force: true });
  usePortalStore.getState().dismissUpdate();
  expect(usePortalStore.getState().update.kind).toBe('required');
});
