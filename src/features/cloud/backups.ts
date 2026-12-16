/**
 * Cloud backups: an encrypted snapshot of the whole database, stored in
 * pieces under the signed-in user's own folder. The storage itself is behind
 * the CloudRemote interface so the logic can be tested without Firebase.
 */
import { SCHEMA_VERSION } from '@/api/db';
import { Backup, createBackup, restoreBackup, validateBackup } from '@/features/backup/backup';
import { chunk, RandomBytes, seal, SealedHeader, unseal } from './crypto';

/** Characters per stored piece (Firestore documents max out at 1 MiB). */
export const CHUNK_SIZE = 700_000;
/** How many backups to keep per person. */
export const KEEP_BACKUPS = 5;

export type CloudBackupInfo = SealedHeader & {
  id: string;
  createdAt: number;
  schemaVersion: number;
  format: 1;
  chunks: number;
  bytes: number;
  transactions: number;
};

export type CloudMeta = { lastBackupAt: number; latestId: string };

export interface CloudRemote {
  listBackups(uid: string): Promise<CloudBackupInfo[]>;
  getBackup(uid: string, id: string): Promise<CloudBackupInfo | null>;
  /** Store pieces first, then the header, so a listed backup is always complete. */
  putBackup(uid: string, info: CloudBackupInfo, pieces: string[]): Promise<void>;
  getPieces(uid: string, info: CloudBackupInfo): Promise<string[]>;
  deleteBackup(uid: string, info: CloudBackupInfo): Promise<void>;
  setMeta(uid: string, meta: CloudMeta): Promise<void>;
  deleteMeta(uid: string): Promise<void>;
}

const newest = (a: CloudBackupInfo, b: CloudBackupInfo) => b.createdAt - a.createdAt;

export function backupId(now: number) {
  // Sorts by time and stays unique enough for one person's backups.
  return `${now.toString(36).padStart(9, '0')}-${Math.floor(Math.random() * 36 ** 4).toString(36)}`;
}

/** Encrypt today's data and upload it, then drop backups beyond the newest KEEP_BACKUPS. */
export async function uploadBackup(
  remote: CloudRemote,
  uid: string,
  passphrase: string,
  random: RandomBytes,
  now = Date.now(),
): Promise<CloudBackupInfo> {
  const snapshot = createBackup(now);
  const { header, payload } = await seal(JSON.stringify(snapshot), passphrase, random);
  const pieces = chunk(payload, CHUNK_SIZE);
  const info: CloudBackupInfo = {
    ...header,
    id: backupId(now),
    createdAt: now,
    schemaVersion: SCHEMA_VERSION,
    format: 1,
    chunks: pieces.length,
    bytes: payload.length,
    transactions: snapshot.tables.transactions?.length ?? 0,
  };
  await remote.putBackup(uid, info, pieces);
  await remote.setMeta(uid, { lastBackupAt: now, latestId: info.id });

  const old = (await remote.listBackups(uid)).sort(newest).slice(KEEP_BACKUPS);
  for (const b of old) await remote.deleteBackup(uid, b);
  return info;
}

export async function listCloudBackups(remote: CloudRemote, uid: string) {
  return (await remote.listBackups(uid)).sort(newest);
}

/** Download and decrypt a backup, checking it's one this app can restore. */
export async function downloadBackup(
  remote: CloudRemote,
  uid: string,
  info: CloudBackupInfo,
  passphrase: string,
): Promise<{ backup: Backup; counts: Record<string, number> }> {
  const pieces = await remote.getPieces(uid, info);
  if (pieces.length !== info.chunks) throw new Error('This backup is incomplete. Try another one.');
  const text = await unseal(info, pieces.join(''), passphrase);
  const checked = validateBackup(JSON.parse(text));
  if (!checked.ok) throw new Error(checked.error);
  return { backup: checked.backup, counts: checked.counts };
}

/** Replace everything on this phone with a cloud backup (all or nothing). */
export async function restoreFromCloud(remote: CloudRemote, uid: string, info: CloudBackupInfo, passphrase: string) {
  const { backup, counts } = await downloadBackup(remote, uid, info, passphrase);
  restoreBackup(backup);
  return counts;
}

/** Check a passphrase against the newest backup without changing anything. */
export async function checkPassphrase(remote: CloudRemote, uid: string, passphrase: string): Promise<boolean> {
  const [latest] = await listCloudBackups(remote, uid);
  if (!latest) return true;
  await downloadBackup(remote, uid, latest, passphrase);
  return true;
}

export async function deleteAllCloudData(remote: CloudRemote, uid: string) {
  for (const b of await remote.listBackups(uid)) await remote.deleteBackup(uid, b);
  await remote.deleteMeta(uid);
}

/** Daily automatic backup: due when it's on and the last one is 20+ hours old. */
export function autoBackupDue(enabled: boolean, lastBackupAt: number | null, now = Date.now()) {
  if (!enabled) return false;
  return lastBackupAt == null || now - lastBackupAt >= 20 * 3600 * 1000;
}
