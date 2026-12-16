import type { CloudBackupInfo, CloudMeta, CloudRemote } from '@/features/cloud/backups';

/** In-memory stand-in for Firestore, shaped like the real paths. */
export function memoryRemote() {
  const backups = new Map<string, Map<string, CloudBackupInfo>>();
  const pieces = new Map<string, string[]>();
  const meta = new Map<string, CloudMeta>();
  const of = (uid: string) => {
    if (!backups.has(uid)) backups.set(uid, new Map());
    return backups.get(uid)!;
  };
  const remote: CloudRemote & { meta: typeof meta; pieces: typeof pieces; failNextPut?: boolean } = {
    meta,
    pieces,
    async listBackups(uid) {
      return [...of(uid).values()].map(b => ({ ...b }));
    },
    async getBackup(uid, id) {
      return of(uid).get(id) ?? null;
    },
    async putBackup(uid, info, p) {
      if (remote.failNextPut) {
        remote.failNextPut = false;
        throw new Error('No connection. Check your data or Wi-Fi.');
      }
      pieces.set(`${uid}/${info.id}`, [...p]);
      of(uid).set(info.id, { ...info });
    },
    async getPieces(uid, info) {
      return pieces.get(`${uid}/${info.id}`) ?? [];
    },
    async deleteBackup(uid, info) {
      pieces.delete(`${uid}/${info.id}`);
      of(uid).delete(info.id);
    },
    async setMeta(uid, m) {
      meta.set(uid, m);
    },
    async deleteMeta(uid) {
      meta.delete(uid);
    },
  };
  return remote;
}

/** Deterministic "random" bytes for tests. */
export function counterRandom() {
  let n = 1;
  return (len: number) => Uint8Array.from({ length: len }, () => (n++ * 37) & 255);
}
