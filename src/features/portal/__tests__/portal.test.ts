import { Platform } from 'react-native';
import { initDB } from '@/api/db';
import { getPref, setPref } from '@/api/prefs';
import {
  compareVersions, fetchLatest, parseLatest, PORTAL_URL, PUSH_SENT_PREF, PUSH_TOKEN_PREF, registerForPush,
  showMessagesInForeground, updateState,
} from '../portal';

const N = jest.requireMock('expo-notifications');
const ok = (body: unknown) => jest.fn(async () => ({ ok: true, json: async () => body })) as unknown as typeof fetch;

describe('versions', () => {
  it('compares numerically', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBe(1);
    expect(compareVersions('v1.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.9', '1')).toBe(-1);
  });
});

describe('parseLatest', () => {
  it('keeps well-formed fields', () => {
    expect(
      parseLatest({
        version: 'v1.2.0', apkUrl: 'https://dl/a.apk', notes: ' New ', minVersion: '1.0.0',
        announcement: { id: '7', text: 'Hi', level: 'warning' },
      }),
    ).toEqual({
      version: '1.2.0', apkUrl: 'https://dl/a.apk', notes: 'New', minVersion: '1.0.0',
      announcement: { id: '7', text: 'Hi', level: 'warning' },
    });
  });

  it('drops anything odd', () => {
    expect(parseLatest(null)).toBeNull();
    expect(parseLatest('x')).toBeNull();
    expect(
      parseLatest({ version: 'latest', apkUrl: 'http://insecure/a.apk', minVersion: 5, announcement: { text: 'no id' } }),
    ).toEqual({ version: null, apkUrl: null, notes: null, minVersion: null, announcement: null });
  });
});

describe('fetchLatest', () => {
  it('reads the portal', async () => {
    const f = ok({ version: '1.1.0', apkUrl: 'https://dl/a.apk' });
    expect((await fetchLatest(f))?.version).toBe('1.1.0');
    expect((f as jest.Mock).mock.calls[0][0]).toBe(`${PORTAL_URL}/api/latest`);
  });

  it('returns null offline or on errors', async () => {
    expect(await fetchLatest(jest.fn(async () => ({ ok: false })) as unknown as typeof fetch)).toBeNull();
    expect(await fetchLatest(jest.fn(async () => { throw new Error('offline'); }) as unknown as typeof fetch)).toBeNull();
  });
});

describe('updateState', () => {
  const latest = { version: '1.2.0', apkUrl: 'https://dl/a.apk', notes: 'n', minVersion: null, announcement: null };
  it('offers a newer version', () => {
    expect(updateState('1.0.0', latest)).toEqual({ kind: 'available', version: '1.2.0', apkUrl: 'https://dl/a.apk', notes: 'n' });
  });
  it('says nothing when up to date, unknown or without an APK', () => {
    expect(updateState('1.2.0', latest)).toEqual({ kind: 'none' });
    expect(updateState('1.0.0', null)).toEqual({ kind: 'none' });
    expect(updateState('1.0.0', { ...latest, apkUrl: null })).toEqual({ kind: 'none' });
  });
  it('requires an update below the minimum', () => {
    expect(updateState('1.0.0', { ...latest, minVersion: '1.1.0' })).toEqual({
      kind: 'required', version: '1.2.0', apkUrl: 'https://dl/a.apk', minVersion: '1.1.0',
    });
    expect(updateState('1.1.0', { ...latest, minVersion: '1.1.0' }).kind).toBe('available');
  });
});

describe('registerForPush', () => {
  beforeEach(() => {
    initDB();
    jest.replaceProperty(Platform, 'OS', 'android');
  });

  it('sends the FCM token once a week', async () => {
    const f = jest.fn(async () => ({ ok: true })) as unknown as typeof fetch;
    expect(await registerForPush({ fetchImpl: f, now: 1000 })).toBe(true);
    const [url, init] = (f as jest.Mock).mock.calls[0];
    expect(url).toBe(`${PORTAL_URL}/api/devices`);
    expect(JSON.parse(init.body)).toEqual({ token: 'fcm-token-0123456789abcdef', appVersion: expect.any(String), platform: 'android' });
    expect(getPref(PUSH_TOKEN_PREF)).toBe('fcm-token-0123456789abcdef');

    expect(await registerForPush({ fetchImpl: f, now: 2000 })).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    await registerForPush({ fetchImpl: f, now: 1000 + 8 * 864e5 });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('re-sends when the token changes', async () => {
    setPref(PUSH_TOKEN_PREF, 'old-token');
    setPref(PUSH_SENT_PREF, String(Date.now()));
    const f = jest.fn(async () => ({ ok: true })) as unknown as typeof fetch;
    await registerForPush({ fetchImpl: f });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('never asks for permission and skips when not allowed', async () => {
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, status: 'undetermined' });
    const f = jest.fn() as unknown as typeof fetch;
    expect(await registerForPush({ fetchImpl: f })).toBe(false);
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
  });

  it('does not remember a failed send', async () => {
    const f = jest.fn(async () => ({ ok: false })) as unknown as typeof fetch;
    expect(await registerForPush({ fetchImpl: f })).toBe(false);
    expect(getPref(PUSH_TOKEN_PREF)).toBeFalsy();
    const g = jest.fn(async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await registerForPush({ fetchImpl: g })).toBe(false);
  });

  it('skips iOS', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    expect(await registerForPush({ fetchImpl: jest.fn() as unknown as typeof fetch })).toBe(false);
  });
});

it('shows messages while the app is open, set up once', async () => {
  await showMessagesInForeground();
  await showMessagesInForeground();
  expect(N.setNotificationHandler).toHaveBeenCalledTimes(1);
  const { handleNotification } = N.setNotificationHandler.mock.calls[0][0];
  expect(await handleNotification()).toMatchObject({ shouldShowBanner: true, shouldShowList: true });
});
