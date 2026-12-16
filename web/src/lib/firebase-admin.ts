import 'server-only';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

export class NotConfiguredError extends Error {
  constructor() {
    super('The server is missing FIREBASE_SERVICE_ACCOUNT_B64.');
    this.name = 'NotConfiguredError';
  }
}

let app: App | null = null;

function adminApp(): App {
  if (app) return app;
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_B64;
  if (!b64) throw new NotConfiguredError();
  const sa = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
  app = getApps()[0] ?? initializeApp({ credential: cert(sa), projectId: sa.project_id });
  return app;
}

export const adminAuth = () => getAuth(adminApp());
export const adminDb = () => getFirestore(adminApp());
export const adminMessaging = () => getMessaging(adminApp());
export const adminConfigured = () => !!process.env.FIREBASE_SERVICE_ACCOUNT_B64;
