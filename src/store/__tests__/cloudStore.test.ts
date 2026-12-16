import * as SecureStore from 'expo-secure-store';
import { initDB } from '@/api/db';
import { getPref } from '@/api/prefs';
import { all, run } from '@/api/sql';
import { forgetKeys } from '@/features/cloud/crypto';
import type { CloudUser } from '@/features/cloud/firebase';
import { AUTO_PREF, LAST_PREF, PASSPHRASE_KEY, setCloudDeps, useCloudStore, USED_PREF } from '../useCloudStore';
import { counterRandom, memoryRemote } from '../../../test/fakeCloud';

const verified: CloudUser = { uid: 'u1', email: 'taku@example.com', provider: 'password', verified: true };
let remote: ReturnType<typeof memoryRemote>;
let emit: (u: CloudUser | null) => void;
const fake = { refreshUser: jest.fn(), signOut: jest.fn(async () => {}), deleteAccount: jest.fn(async () => {}) };

const flush = () => new Promise(r => setTimeout(r, 0));

beforeEach(async () => {
  initDB();
  forgetKeys();
  await SecureStore.deleteItemAsync(PASSPHRASE_KEY);
  remote = memoryRemote();
  setCloudDeps({
    remote: () => remote,
    random: counterRandom(),
    onUser: cb => {
      emit = cb;
      return () => {};
    },
    ...fake,
  });
  useCloudStore.setState({ ready: false, user: null, unlocked: false, backups: [], busy: null, error: null, lastBackupAt: null });
  await useCloudStore.getState().init();
});

describe('cloud store', () => {
  it('starts signed out with daily backup on, and remembers sign-in use', () => {
    expect(useCloudStore.getState()).toMatchObject({ ready: true, user: null, auto: true, unlocked: false });
    emit({ ...verified, verified: false });
    expect(getPref(USED_PREF)).toBe('1');
    expect(useCloudStore.getState().user?.verified).toBe(false);
  });

  it('checks email verification again on request', async () => {
    emit({ ...verified, verified: false });
    fake.refreshUser.mockResolvedValueOnce(verified);
    await useCloudStore.getState().refreshUser();
    expect(useCloudStore.getState().user?.verified).toBe(true);
  });

  it('sets a passphrase, backs up, and backs up daily only when due', async () => {
    emit(verified);
    await flush();
    run("INSERT INTO transactions (type, amount, currency, rate, note, timestamp) VALUES ('expense', 300, 'USD', 1, 'Kombi', 1)");
    expect(await useCloudStore.getState().unlock('zvakanaka 2026')).toBe(true);
    expect(await SecureStore.getItemAsync(PASSPHRASE_KEY)).toBe('zvakanaka 2026');

    const made = await useCloudStore.getState().backupNow();
    expect(made?.transactions).toBe(1);
    expect(useCloudStore.getState().backups).toHaveLength(1);
    expect(Number(getPref(LAST_PREF))).toBe(made!.createdAt);

    expect(await useCloudStore.getState().autoBackup()).toBe(false); // just backed up
    useCloudStore.setState({ lastBackupAt: Date.now() - 25 * 3600 * 1000 });
    expect(await useCloudStore.getState().autoBackup()).toBe(true);
    useCloudStore.getState().setAuto(false);
    expect(getPref(AUTO_PREF)).toBe('0');
    useCloudStore.setState({ lastBackupAt: 1 });
    expect(await useCloudStore.getState().autoBackup()).toBe(false);
  });

  it('runs the daily backup by itself once a ready person signs in', async () => {
    await SecureStore.setItemAsync(PASSPHRASE_KEY, 'zvakanaka 2026');
    useCloudStore.setState({ unlocked: true });
    emit(verified);
    for (let i = 0; i < 20 && !useCloudStore.getState().lastBackupAt; i++) await new Promise(r => setTimeout(r, 50));
    expect(useCloudStore.getState().backups).toHaveLength(1);
  });

  it('needs the right passphrase on a new phone, then restores', async () => {
    emit(verified);
    await flush();
    run("INSERT INTO transactions (type, amount, currency, rate, note, timestamp) VALUES ('expense', 300, 'USD', 1, 'Kombi', 1)");
    await useCloudStore.getState().unlock('zvakanaka 2026');
    await useCloudStore.getState().backupNow();

    // "New phone": empty data, passphrase not stored.
    run('DELETE FROM transactions');
    await useCloudStore.getState().forgetPassphrase();
    expect(await useCloudStore.getState().unlock('wrong passphrase')).toBe(false);
    expect(useCloudStore.getState().error).toBe("That passphrase doesn't open this backup.");
    expect(useCloudStore.getState().unlocked).toBe(false);

    expect(await useCloudStore.getState().unlock('zvakanaka 2026')).toBe(true);
    const counts = await useCloudStore.getState().restore(useCloudStore.getState().backups[0]);
    expect(counts?.transactions).toBe(1);
    expect(all<{ note: string }>('SELECT note FROM transactions')).toEqual([{ note: 'Kombi' }]);
  });

  it('reports a failed upload without losing state', async () => {
    emit(verified);
    await flush();
    await useCloudStore.getState().unlock('zvakanaka 2026');
    remote.failNextPut = true;
    expect(await useCloudStore.getState().backupNow()).toBeNull();
    expect(useCloudStore.getState()).toMatchObject({ busy: null, error: 'No connection. Check your data or Wi-Fi.' });
  });

  it('signs out (forgetting the passphrase) and deletes cloud data and account', async () => {
    emit(verified);
    await flush();
    await useCloudStore.getState().unlock('zvakanaka 2026');
    await useCloudStore.getState().backupNow();
    expect(await useCloudStore.getState().deleteCloudData(true)).toBe(true);
    expect(fake.deleteAccount).toHaveBeenCalled();
    expect(await remote.listBackups('u1')).toEqual([]);
    expect(useCloudStore.getState()).toMatchObject({ user: null, unlocked: false, lastBackupAt: null });

    emit(verified);
    await useCloudStore.getState().unlock('zvakanaka 2026');
    await useCloudStore.getState().signOut();
    expect(fake.signOut).toHaveBeenCalled();
    expect(await SecureStore.getItemAsync(PASSPHRASE_KEY)).toBeNull();
    expect(useCloudStore.getState().user).toBeNull();
  });
});
