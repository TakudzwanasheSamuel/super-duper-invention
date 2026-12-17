const store = vi.hoisted(() => ({
  devices: new Map<string, { token: string }>(),
  pushes: [] as Record<string, unknown>[],
  deleted: [] as string[],
  multicast: vi.fn(),
}));

vi.mock('../firebase-admin', () => {
  const collection = (name: string) => ({
    get: async () => ({ docs: [...store.devices].map(([id, d]) => ({ id, get: (k: string) => (d as Record<string, unknown>)[k] })) }),
    doc: (id: string) => ({
      delete: async () => {
        store.deleted.push(id);
        store.devices.delete(id);
      },
      set: async (v: { token: string }) => void store.devices.set(id, v),
    }),
    add: async (v: Record<string, unknown>) => {
      store.pushes.push({ collection: name, ...v });
      return { id: `push${store.pushes.length}` };
    },
  });
  return {
    adminDb: () => ({ collection }),
    adminMessaging: () => ({ sendEachForMulticast: store.multicast }),
    adminAuth: () => ({}),
    adminConfigured: () => true,
  };
});

import { registerDevice, sendPush } from '../admin-data';

const ok = { success: true };
const fail = (code: string, message = 'nope') => ({ success: false, error: { code, message } });

beforeEach(() => {
  store.devices.clear();
  store.pushes.length = 0;
  store.deleted.length = 0;
  store.multicast.mockReset();
});

it('registers a device without any topic step', async () => {
  await registerDevice({ token: 'tok-aaaaaaaaaaaaaaaaaaaaaaaa' });
  expect([...store.devices.values()][0].token).toBe('tok-aaaaaaaaaaaaaaaaaaaaaaaa');
  await expect(registerDevice({ token: 'bad token' })).rejects.toMatchObject({ status: 400 });
});

it('sends to every phone and reports what happened', async () => {
  store.devices.set('a', { token: 't1' });
  store.devices.set('b', { token: 't2' });
  store.devices.set('c', { token: 't3' });
  store.multicast.mockResolvedValue({
    responses: [ok, fail('messaging/registration-token-not-registered'), fail('messaging/internal-error', 'try later')],
  });
  const r = await sendPush({ title: 'Hi', body: 'There' });
  expect(store.multicast).toHaveBeenCalledWith(
    expect.objectContaining({ tokens: ['t1', 't2', 't3'], notification: { title: 'Hi', body: 'There' } }),
  );
  expect(r).toMatchObject({ devices: 3, delivered: 1, failed: 2, removed: 1, error: 'messaging/internal-error: try later' });
  expect(store.deleted).toEqual(['b']);
  expect(store.pushes[0]).toMatchObject({ title: 'Hi', delivered: 1, failed: 2 });
});

it('sends in batches of 500', async () => {
  for (let i = 0; i < 501; i++) store.devices.set(`d${i}`, { token: `t${i}` });
  store.multicast.mockImplementation(async ({ tokens }: { tokens: string[] }) => ({ responses: tokens.map(() => ok) }));
  const r = await sendPush({ title: 'Hi', body: 'There' });
  expect(store.multicast).toHaveBeenCalledTimes(2);
  expect(r.delivered).toBe(501);
});

it('handles no phones and bad input', async () => {
  expect(await sendPush({ title: 'Hi', body: 'There' })).toMatchObject({ devices: 0, delivered: 0, error: null });
  expect(store.multicast).not.toHaveBeenCalled();
  await expect(sendPush({ title: '', body: 'x' })).rejects.toMatchObject({ status: 400 });
  await expect(sendPush({ title: 'x', body: 'y'.repeat(241) })).rejects.toMatchObject({ status: 400 });
});
