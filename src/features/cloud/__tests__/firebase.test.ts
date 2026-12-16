import { firestoreRemote, ROOT, toCloudUser } from '../firebase';
import { authMessage } from '../auth';

// Tiny in-memory Firestore: documents keyed by their full path.
const mockDocs = new Map<string, Record<string, unknown>>();
jest.mock('firebase/app', () => ({ getApps: () => [{}], initializeApp: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));
jest.mock('firebase/auth', () => ({ initializeAuth: () => ({}), getReactNativePersistence: () => ({}), getAuth: () => ({}) }));
jest.mock('firebase/firestore', () => {
  const snap = (path: string) => ({ id: path.split('/').pop(), exists: () => mockDocs.has(path), data: () => mockDocs.get(path) });
  return {
    getFirestore: () => ({}),
    doc: (_db: unknown, ...p: string[]) => p.join('/'),
    collection: (_db: unknown, ...p: string[]) => p.join('/'),
    setDoc: async (path: string, data: Record<string, unknown>) => void mockDocs.set(path, data),
    getDoc: async (path: string) => snap(path),
    deleteDoc: async (path: string) => void mockDocs.delete(path),
    getDocs: async (col: string) => ({
      docs: [...mockDocs.keys()].filter(k => k.startsWith(`${col}/`) && k.split('/').length === col.split('/').length + 1).map(snap),
    }),
  };
});

beforeEach(() => mockDocs.clear());

describe('firestoreRemote', () => {
  it('stores pieces and header under the user’s own folder and reads them back', async () => {
    const r = firestoreRemote();
    const info = { id: 'b1', createdAt: 5, chunks: 2 } as never;
    await r.putBackup('u1', info, ['abc', 'def']);
    await r.setMeta('u1', { lastBackupAt: 5, latestId: 'b1' });
    expect([...mockDocs.keys()].sort()).toEqual([
      `${ROOT}/u1`,
      `${ROOT}/u1/backups/b1`,
      `${ROOT}/u1/backups/b1/chunks/000`,
      `${ROOT}/u1/backups/b1/chunks/001`,
    ]);
    expect(mockDocs.get(`${ROOT}/u1/backups/b1`)).toEqual({ createdAt: 5, chunks: 2 }); // id is the document name
    expect(await r.listBackups('u1')).toEqual([{ id: 'b1', createdAt: 5, chunks: 2 }]);
    expect(await r.getBackup('u1', 'b1')).toEqual({ id: 'b1', createdAt: 5, chunks: 2 });
    expect(await r.getBackup('u1', 'nope')).toBeNull();
    expect(await r.getPieces('u1', info)).toEqual(['abc', 'def']);

    await r.deleteBackup('u1', info);
    await r.deleteMeta('u1');
    expect(mockDocs.size).toBe(0);
  });
});

describe('toCloudUser', () => {
  it('treats Google accounts as verified', () => {
    expect(toCloudUser(null)).toBeNull();
    expect(
      toCloudUser({ uid: 'a', email: 'x@y.z', emailVerified: false, providerData: [{ providerId: 'google.com' }] } as never),
    ).toEqual({ uid: 'a', email: 'x@y.z', provider: 'google', verified: true });
    expect(toCloudUser({ uid: 'b', email: 'e@f.g', emailVerified: false, providerData: [{ providerId: 'password' }] } as never)).toEqual({
      uid: 'b',
      email: 'e@f.g',
      provider: 'password',
      verified: false,
    });
  });
});

describe('authMessage', () => {
  it.each([
    ['auth/invalid-credential', 'Wrong email or password.'],
    ['auth/email-already-in-use', 'There is already an account with that email. Sign in instead.'],
    ['auth/network-request-failed', 'No connection. Check your data or Wi-Fi.'],
    ['SIGN_IN_CANCELLED', ''],
  ])('%s', (code, msg) => expect(authMessage({ code })).toBe(msg));
  it('falls back to the error text', () => expect(authMessage(new Error('Boom'))).toBe('Boom'));
});
