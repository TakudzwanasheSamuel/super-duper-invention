import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { getRandomBytes } from 'expo-crypto';
import { getPref, setPref } from '@/api/prefs';
import {
  autoBackupDue,
  checkPassphrase,
  CloudBackupInfo,
  CloudRemote,
  deleteAllCloudData,
  downloadBackup,
  listCloudBackups,
  uploadBackup,
} from '@/features/cloud/backups';
import { forgetKeys, RandomBytes } from '@/features/cloud/crypto';
import type { CloudUser } from '@/features/cloud/firebase';
import { restoreBackup } from '@/features/backup/backup';
import { hydrateAllStores } from './hydrate';

export const PASSPHRASE_KEY = 'cloud.passphrase';
export const AUTO_PREF = 'cloud.auto';
export const LAST_PREF = 'cloud.lastAt';
/** Set once someone has signed in, so the app only loads Firebase for people who use it. */
export const USED_PREF = 'cloud.used';

export const cloudInUse = () => getPref(USED_PREF) === '1';

/** What the cloud store talks to. Swapped out in tests. */
export type CloudDeps = {
  remote: () => CloudRemote;
  random: RandomBytes;
  onUser: (cb: (u: CloudUser | null) => void) => () => void;
  refreshUser: () => Promise<CloudUser | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};

/* eslint-disable @typescript-eslint/no-require-imports */
let deps: CloudDeps = {
  remote: () => require('@/features/cloud/firebase').firestoreRemote(),
  random: n => getRandomBytes(n),
  onUser: cb => require('@/features/cloud/auth').onCloudUser(cb),
  refreshUser: () => require('@/features/cloud/auth').refreshUser(),
  signOut: () => require('@/features/cloud/auth').signOutCloud(),
  deleteAccount: () => require('@/features/cloud/auth').deleteCloudAccount(),
};
/* eslint-enable @typescript-eslint/no-require-imports */

export function setCloudDeps(next: Partial<CloudDeps>) {
  deps = { ...deps, ...next };
}

type Busy = 'backup' | 'restore' | 'list' | 'unlock' | 'delete' | null;

type State = {
  ready: boolean;
  user: CloudUser | null;
  /** This phone holds the backup passphrase. */
  unlocked: boolean;
  auto: boolean;
  lastBackupAt: number | null;
  backups: CloudBackupInfo[];
  busy: Busy;
  error: string | null;
};

type Actions = {
  /** Start listening for sign-in changes; loads the passphrase state. */
  init: () => Promise<() => void>;
  setUser: (u: CloudUser | null) => void;
  refreshUser: () => Promise<void>;
  /** Save a new passphrase, or check one against existing backups first. */
  unlock: (passphrase: string) => Promise<boolean>;
  forgetPassphrase: () => Promise<void>;
  setAuto: (on: boolean) => void;
  refreshBackups: () => Promise<void>;
  backupNow: () => Promise<CloudBackupInfo | null>;
  /** Run the daily backup if it's due. Quiet: never throws. */
  autoBackup: () => Promise<boolean>;
  restore: (info: CloudBackupInfo) => Promise<Record<string, number> | null>;
  deleteCloudData: (alsoAccount: boolean) => Promise<boolean>;
  signOut: () => Promise<void>;
};

const message = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.');

async function storedPassphrase() {
  try {
    return await SecureStore.getItemAsync(PASSPHRASE_KEY);
  } catch {
    return null;
  }
}

function readLast() {
  const v = Number(getPref(LAST_PREF));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export const useCloudStore = create<State & Actions>((set, get) => {
  /** Run one cloud job at a time, recording errors for the UI. */
  const job = async <T>(busy: Exclude<Busy, null>, fn: () => Promise<T>): Promise<T | null> => {
    if (get().busy) return null;
    set({ busy, error: null });
    try {
      return await fn();
    } catch (e) {
      set({ error: message(e) });
      return null;
    } finally {
      set({ busy: null });
    }
  };
  const ready = () => {
    const u = get().user;
    return !!u && u.verified && get().unlocked;
  };

  return {
    ready: false,
    user: null,
    unlocked: false,
    auto: true,
    lastBackupAt: null,
    backups: [],
    busy: null,
    error: null,

    init: async () => {
      if (get().ready) return () => {};
      set({
        auto: getPref(AUTO_PREF) !== '0',
        lastBackupAt: readLast(),
        unlocked: !!(await storedPassphrase()),
      });
      const stop = deps.onUser(u => get().setUser(u));
      set({ ready: true });
      return stop;
    },

    setUser: u => {
      const prev = get().user;
      set({ user: u });
      if (!u) {
        set({ backups: [] });
        return;
      }
      setPref(USED_PREF, '1');
      if (u.verified && prev?.uid !== u.uid) {
        void get()
          .refreshBackups()
          .then(() => get().autoBackup());
      }
    },

    refreshUser: async () => {
      await job('list', async () => {
        const u = await deps.refreshUser();
        set({ user: u });
        if (u?.verified) set({ backups: await listCloudBackups(deps.remote(), u.uid) });
      });
    },

    unlock: async passphrase => {
      const u = get().user;
      if (!u) return false;
      const ok = await job('unlock', async () => {
        await checkPassphrase(deps.remote(), u.uid, passphrase);
        await SecureStore.setItemAsync(PASSPHRASE_KEY, passphrase);
        return true;
      });
      if (ok) set({ unlocked: true });
      return !!ok;
    },

    forgetPassphrase: async () => {
      await SecureStore.deleteItemAsync(PASSPHRASE_KEY);
      forgetKeys();
      set({ unlocked: false });
    },

    setAuto: on => {
      setPref(AUTO_PREF, on ? '1' : '0');
      set({ auto: on });
    },

    refreshBackups: async () => {
      const u = get().user;
      if (!u?.verified) return;
      await job('list', async () => {
        const backups = await listCloudBackups(deps.remote(), u.uid);
        set({ backups });
      });
    },

    backupNow: async () => {
      const u = get().user;
      if (!u || !ready()) return null;
      const info = await job('backup', async () => {
        const pass = await storedPassphrase();
        if (!pass) throw new Error('Set your backup passphrase first.');
        const made = await uploadBackup(deps.remote(), u.uid, pass, deps.random);
        setPref(LAST_PREF, String(made.createdAt));
        set({ lastBackupAt: made.createdAt });
        set({ backups: await listCloudBackups(deps.remote(), u.uid) });
        return made;
      });
      return info;
    },

    autoBackup: async () => {
      if (!ready() || !autoBackupDue(get().auto, get().lastBackupAt)) return false;
      const made = await get().backupNow();
      // A failed automatic backup shouldn't nag; it will try again next time.
      if (!made) set({ error: null });
      return !!made;
    },

    restore: async info => {
      const u = get().user;
      if (!u) return null;
      return job('restore', async () => {
        const pass = await storedPassphrase();
        if (!pass) throw new Error('Enter your backup passphrase first.');
        const { backup, counts } = await downloadBackup(deps.remote(), u.uid, info, pass);
        restoreBackup(backup);
        hydrateAllStores();
        // The restored settings may differ (auto backup, last backup time).
        set({ auto: getPref(AUTO_PREF) !== '0', lastBackupAt: readLast() });
        setPref(USED_PREF, '1');
        return counts;
      });
    },

    deleteCloudData: async alsoAccount => {
      const u = get().user;
      if (!u) return false;
      const ok = await job('delete', async () => {
        await deleteAllCloudData(deps.remote(), u.uid);
        setPref(LAST_PREF, '');
        set({ backups: [], lastBackupAt: null });
        if (alsoAccount) {
          await deps.deleteAccount();
          await get().forgetPassphrase();
          set({ user: null });
        }
        return true;
      });
      return !!ok;
    },

    signOut: async () => {
      await deps.signOut();
      await get().forgetPassphrase();
      set({ user: null, backups: [], error: null });
    },
  };
});
