import { initDB } from '@/api/db';
import { all, run } from '@/api/sql';
import { setPref } from '@/api/prefs';
import {
  autoBackupDue,
  checkPassphrase,
  deleteAllCloudData,
  downloadBackup,
  KEEP_BACKUPS,
  listCloudBackups,
  restoreFromCloud,
  uploadBackup,
} from '../backups';
import { forgetKeys, WrongPassphraseError } from '../crypto';
import { counterRandom, memoryRemote } from '../../../../test/fakeCloud';

const PASS = 'zvakanaka 2026';
const addTx = (note: string, amount = 500) =>
  run("INSERT INTO transactions (type, amount, currency, rate, note, timestamp) VALUES ('expense', ?, 'USD', 1, ?, 1)", [amount, note]);

beforeEach(() => {
  initDB();
  forgetKeys();
});

describe('cloud backups', () => {
  it('uploads an encrypted snapshot and restores it exactly', async () => {
    const remote = memoryRemote();
    addTx('Kombi');
    addTx('Bread');
    setPref('themeMode', 'light');
    const info = await uploadBackup(remote, 'u1', PASS, counterRandom(), 1000);
    expect(info).toMatchObject({ createdAt: 1000, chunks: 1, transactions: 2, format: 1, cipher: 'xchacha20poly1305' });
    expect(remote.meta.get('u1')).toEqual({ lastBackupAt: 1000, latestId: info.id });
    expect(remote.pieces.get(`u1/${info.id}`)!.join('')).not.toMatch(/Kombi/);

    run('DELETE FROM transactions');
    addTx('Something new');
    const counts = await restoreFromCloud(remote, 'u1', info, PASS);
    expect(counts.transactions).toBe(2);
    expect(all<{ note: string }>('SELECT note FROM transactions ORDER BY id').map(r => r.note)).toEqual(['Kombi', 'Bread']);
  });

  it(`keeps only the newest ${KEEP_BACKUPS}`, async () => {
    const remote = memoryRemote();
    const random = counterRandom();
    for (let i = 1; i <= KEEP_BACKUPS + 2; i++) await uploadBackup(remote, 'u1', PASS, random, i * 1000);
    const list = await listCloudBackups(remote, 'u1');
    expect(list.map(b => b.createdAt)).toEqual([7000, 6000, 5000, 4000, 3000]);
    expect(remote.pieces.size).toBe(KEEP_BACKUPS);
  });

  it('keeps each person separate', async () => {
    const remote = memoryRemote();
    await uploadBackup(remote, 'u1', PASS, counterRandom(), 1);
    expect(await listCloudBackups(remote, 'u2')).toEqual([]);
  });

  it('rejects wrong passphrases and incomplete backups', async () => {
    const remote = memoryRemote();
    const info = await uploadBackup(remote, 'u1', PASS, counterRandom(), 1);
    await expect(downloadBackup(remote, 'u1', info, 'not the passphrase')).rejects.toBeInstanceOf(WrongPassphraseError);
    await expect(checkPassphrase(remote, 'u1', PASS)).resolves.toBe(true);
    await expect(checkPassphrase(remote, 'nobody', 'anything')).resolves.toBe(true);
    remote.pieces.set(`u1/${info.id}`, []);
    await expect(downloadBackup(remote, 'u1', info, PASS)).rejects.toThrow('incomplete');
  });

  it('deletes everything for a person', async () => {
    const remote = memoryRemote();
    await uploadBackup(remote, 'u1', PASS, counterRandom(), 1);
    await deleteAllCloudData(remote, 'u1');
    expect(await listCloudBackups(remote, 'u1')).toEqual([]);
    expect(remote.meta.has('u1')).toBe(false);
  });
});

describe('autoBackupDue', () => {
  const H = 3600 * 1000;
  it.each([
    [false, null, false],
    [true, null, true],
    [true, -19 * H, false],
    [true, -21 * H, true],
  ])('enabled %s, last %s → %s', (on, ago, due) => {
    const now = 100 * H;
    expect(autoBackupDue(on as boolean, ago == null ? null : now + (ago as number), now)).toBe(due);
  });
});
