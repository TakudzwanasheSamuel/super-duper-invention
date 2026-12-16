/**
 * Firebase wiring for cloud backup: sign-in (Google or email) and Firestore
 * storage. Loaded lazily so the rest of the app never pays for it unless
 * cloud backup is used. These config values identify the project; they are
 * not secrets. Access is controlled by sign-in and the Firestore rules.
 */
import type { FirebaseApp } from 'firebase/app';
import type { Auth, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { CloudBackupInfo, CloudMeta, CloudRemote } from './backups';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCdEhr2-AQL5_364N4DT2TBOYdFVWspzq8',
  authDomain: 'zimsave.firebaseapp.com',
  projectId: 'zimsave',
  storageBucket: 'zimsave.firebasestorage.app',
  messagingSenderId: '944895779513',
  appId: '1:944895779513:web:48b1ffe0268a3ebf4f7168',
};

/** OAuth web client used to turn a Google sign-in into a Firebase sign-in. */
export const GOOGLE_WEB_CLIENT_ID = '944895779513-qrbkdhafk51477tiqul6c39rtvk60frc.apps.googleusercontent.com';

/** Top-level collection for this app's data in the shared project. */
export const ROOT = 'mybudget_users';

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

/* eslint-disable @typescript-eslint/no-require-imports */
/** Hermes has no crypto.getRandomValues; some Firebase internals expect it. */
function ensureRandomValues() {
  const g = globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } };
  g.crypto ??= {};
  if (!g.crypto.getRandomValues) {
    const { getRandomValues } = require('expo-crypto');
    g.crypto.getRandomValues = (a: Uint8Array) => getRandomValues(a);
  }
}

export function firebaseAuth(): Auth {
  if (auth) return auth;
  ensureRandomValues();
  const { initializeApp, getApps } = require('firebase/app');
  app = getApps()[0] ?? initializeApp(FIREBASE_CONFIG);
  const a = require('firebase/auth');
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  try {
    // Keeps people signed in between app launches.
    auth = a.initializeAuth(app, { persistence: a.getReactNativePersistence(AsyncStorage) }) as Auth;
  } catch {
    auth = a.getAuth(app) as Auth;
  }
  return auth;
}

function firestore(): Firestore {
  if (db) return db;
  firebaseAuth();
  const { getFirestore } = require('firebase/firestore');
  db = getFirestore(app!) as Firestore;
  return db;
}
/* eslint-enable @typescript-eslint/no-require-imports */

export type CloudUser = { uid: string; email: string | null; provider: 'google' | 'password'; verified: boolean };

export function toCloudUser(u: User | null): CloudUser | null {
  if (!u) return null;
  const google = u.providerData.some(p => p.providerId === 'google.com');
  return { uid: u.uid, email: u.email, provider: google ? 'google' : 'password', verified: google || u.emailVerified };
}

/** Firestore storage: mybudget_users/{uid}/backups/{id}/chunks/{n}. */
export function firestoreRemote(): CloudRemote {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('firebase/firestore');
  const userDoc = (uid: string) => fs.doc(firestore(), ROOT, uid);
  const backups = (uid: string) => fs.collection(firestore(), ROOT, uid, 'backups');
  const backupDoc = (uid: string, id: string) => fs.doc(firestore(), ROOT, uid, 'backups', id);
  const pieceDoc = (uid: string, id: string, n: number) =>
    fs.doc(firestore(), ROOT, uid, 'backups', id, 'chunks', String(n).padStart(3, '0'));

  return {
    async listBackups(uid) {
      const snap = await fs.getDocs(backups(uid));
      return snap.docs.map((d: { id: string; data: () => object }) => ({ ...d.data(), id: d.id }) as CloudBackupInfo);
    },
    async getBackup(uid, id) {
      const d = await fs.getDoc(backupDoc(uid, id));
      return d.exists() ? ({ ...d.data(), id: d.id } as CloudBackupInfo) : null;
    },
    async putBackup(uid, info, pieces) {
      for (let i = 0; i < pieces.length; i++) await fs.setDoc(pieceDoc(uid, info.id, i), { data: pieces[i] });
      const { id, ...header } = info;
      await fs.setDoc(backupDoc(uid, id), header);
    },
    async getPieces(uid, info) {
      const out: string[] = [];
      for (let i = 0; i < info.chunks; i++) {
        const d = await fs.getDoc(pieceDoc(uid, info.id, i));
        if (!d.exists()) break;
        out.push((d.data() as { data: string }).data);
      }
      return out;
    },
    async deleteBackup(uid, info) {
      for (let i = 0; i < Math.max(info.chunks, 1); i++) await fs.deleteDoc(pieceDoc(uid, info.id, i));
      await fs.deleteDoc(backupDoc(uid, info.id));
    },
    async setMeta(uid, meta: CloudMeta) {
      await fs.setDoc(userDoc(uid), meta);
    },
    async deleteMeta(uid) {
      await fs.deleteDoc(userDoc(uid));
    },
  };
}
