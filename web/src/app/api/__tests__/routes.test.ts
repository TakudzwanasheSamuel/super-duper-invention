import { HttpError } from '@/lib/http';

const data = vi.hoisted(() => ({
  getConfig: vi.fn(),
  saveConfig: vi.fn(),
  registerDevice: vi.fn(),
  listUsers: vi.fn(),
  deviceCount: vi.fn(),
  pushHistory: vi.fn(),
  sendPush: vi.fn(),
  setUserState: vi.fn(),
}));
const gh = vi.hoisted(() => ({ fetchReleases: vi.fn() }));
const verify = vi.hoisted(() => vi.fn());

vi.mock('@/lib/admin-data', () => data);
vi.mock('@/lib/github', async orig => ({ ...(await orig<typeof import('@/lib/github')>()), fetchReleases: gh.fetchReleases }));
vi.mock('@/lib/firebase-admin', () => ({
  adminAuth: () => ({ verifyIdToken: verify }),
  NotConfiguredError: class extends Error {},
}));

import { GET as latest } from '../latest/route';
import { POST as devices } from '../devices/route';
import { GET as me } from '../admin/me/route';
import { GET as stats } from '../admin/stats/route';
import { GET as users } from '../admin/users/route';
import { POST as userAction } from '../admin/users/[uid]/route';
import { GET as getConfig, PUT as putConfig } from '../admin/config/route';
import { GET as pushes, POST as push } from '../admin/push/route';
import { GET as releases } from '../admin/releases/route';

const OWNER = { uid: 'o', email: 'takudzwanashesamuel@gmail.com', email_verified: true };
const release = (version: string, apk = true, prerelease = false) => ({
  tag: `v${version}`, version, name: version, notes: 'n', publishedAt: '2026-12-01T00:00:00Z', htmlUrl: 'h',
  prerelease, apk: apk ? { name: 'a.apk', url: `https://dl/${version}.apk`, size: 10, downloads: 2 } : null, downloads: 2,
});
const req = (method = 'GET', body?: unknown, token: string | null = 'tok') =>
  new Request('http://x/api', {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });

beforeEach(() => {
  vi.resetAllMocks();
  verify.mockResolvedValue(OWNER);
});

describe('/api/latest', () => {
  it('serves the newest stable APK with the app config', async () => {
    gh.fetchReleases.mockResolvedValue([release('2.0.0', true, true), release('1.1.0', false), release('1.0.0')]);
    data.getConfig.mockResolvedValue({ announcement: { id: '1', text: 'Hi', level: 'info' }, minVersion: '0.9.0', updatedAt: 1 });
    const res = await latest();
    expect(res.headers.get('cache-control')).toContain('s-maxage=300');
    expect(await res.json()).toEqual({
      version: '1.0.0', apkUrl: 'https://dl/1.0.0.apk', size: 10, notes: 'n', publishedAt: '2026-12-01T00:00:00Z',
      minVersion: '0.9.0', announcement: { id: '1', text: 'Hi', level: 'info' },
    });
  });

  it('still answers when nothing is released and the config is unreachable', async () => {
    gh.fetchReleases.mockResolvedValue([]);
    data.getConfig.mockRejectedValue(new Error('no creds'));
    const body = await (await latest()).json();
    expect(body.version).toBeNull();
    expect(body.announcement).toBeNull();
  });
});

describe('/api/devices', () => {
  it('registers a token', async () => {
    const res = await devices(req('POST', { token: 'abc' }, null));
    expect(res.status).toBe(204);
    expect(data.registerDevice).toHaveBeenCalledWith({ token: 'abc' });
  });

  it('reports a bad token', async () => {
    data.registerDevice.mockRejectedValue(new HttpError(400, 'Invalid device token'));
    const res = await devices(req('POST', { token: '' }, null));
    expect(res.status).toBe(400);
  });
});

describe('admin routes', () => {
  const guarded: [string, () => Promise<Response>][] = [
    ['me', () => me(req('GET', undefined, null))],
    ['stats', () => stats(req('GET', undefined, null))],
    ['users', () => users(req('GET', undefined, null))],
    ['config', () => getConfig(req('GET', undefined, null))],
    ['push', () => push(req('POST', { title: 't', body: 'b' }, null))],
    ['releases', () => releases(req('GET', undefined, null))],
  ];
  it.each(guarded)('%s needs a signed-in owner', async (_, call) => {
    const res = await call();
    expect(res.status).toBe(401);
    expect(data.sendPush).not.toHaveBeenCalled();
  });

  it('refuses anyone else and checks for revoked sessions', async () => {
    verify.mockResolvedValue({ uid: 'x', email: 'friend@gmail.com', email_verified: true });
    expect((await users(req())).status).toBe(403);
    expect(data.listUsers).not.toHaveBeenCalled();
    expect(verify).toHaveBeenCalledWith('tok', true);
  });

  it('me returns the email', async () => {
    expect(await (await me(req())).json()).toEqual({ email: OWNER.email });
  });

  it('stats combines users, devices, releases and pushes', async () => {
    data.listUsers.mockResolvedValue([]);
    data.deviceCount.mockResolvedValue(3);
    gh.fetchReleases.mockResolvedValue([release('1.0.0'), release('0.9.0')]);
    data.pushHistory.mockResolvedValue([{ title: 't', body: 'b', sentAt: 42 }]);
    const body = await (await stats(req())).json();
    expect(body).toMatchObject({ users: 0, devices: 3, downloads: 4, latestVersion: '1.0.0', lastPushAt: 42 });
  });

  it('lists users', async () => {
    data.listUsers.mockResolvedValue([{ uid: 'u1' }]);
    expect(await (await users(req())).json()).toEqual({ users: [{ uid: 'u1' }] });
  });

  it('acts on a user and rejects unknown actions', async () => {
    const ctx = { params: Promise.resolve({ uid: 'u1' }) };
    expect((await userAction(req('POST', { action: 'disable' }), ctx)).status).toBe(200);
    expect(data.setUserState).toHaveBeenCalledWith('u1', 'disable');
    expect((await userAction(req('POST', { action: 'promote' }), ctx)).status).toBe(400);
    expect(data.setUserState).toHaveBeenCalledTimes(1);
  });

  it('saves a valid config and refuses an invalid one', async () => {
    data.getConfig.mockResolvedValue({ announcement: null, minVersion: null, updatedAt: null });
    const ok = await putConfig(req('PUT', { announcement: { text: 'Update soon', level: 'info' }, minVersion: '1.0.0' }));
    expect(ok.status).toBe(200);
    expect(data.saveConfig).toHaveBeenCalledWith(expect.objectContaining({ minVersion: '1.0.0' }));

    data.saveConfig.mockClear();
    const bad = await putConfig(req('PUT', { minVersion: 'soon' }));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: 'Minimum version must look like 1.2.0' });
    expect(data.saveConfig).not.toHaveBeenCalled();
  });

  it('sends and lists pushes', async () => {
    data.sendPush.mockResolvedValue({ id: 'm1', sentAt: 5 });
    data.pushHistory.mockResolvedValue([]);
    expect(await (await push(req('POST', { title: 'Hi', body: 'There' }))).json()).toEqual({ id: 'm1', sentAt: 5 });
    expect(data.sendPush).toHaveBeenCalledWith({ title: 'Hi', body: 'There' });
    expect(await (await pushes(req())).json()).toEqual({ pushes: [] });
  });

  it('lists releases with the repo', async () => {
    gh.fetchReleases.mockResolvedValue([release('1.0.0')]);
    const body = await (await releases(req())).json();
    expect(body.repo).toBe('TakudzwanasheSamuel/mybudget-releases');
    expect(body.releases).toHaveLength(1);
  });
});
