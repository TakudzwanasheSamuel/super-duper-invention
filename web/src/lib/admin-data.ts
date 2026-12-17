import 'server-only';
import { createHash } from 'node:crypto';
import { adminAuth, adminConfigured, adminDb, adminMessaging } from './firebase-admin';
import { AppConfig, DEFAULT_CONFIG } from './config';
import { HttpError } from './http';
import { SITE } from './site';
import type { UserRow } from './stats';

const USERS = 'mybudget_users';
const CONFIG = 'mybudget_config';
const DEVICES = 'mybudget_devices';
const PUSHES = 'mybudget_push';

/** Everyone who has signed in to cloud backup, with their backup totals. */
export async function listUsers(): Promise<UserRow[]> {
  const out: UserRow[] = [];
  let pageToken: string | undefined;
  do {
    const page = await adminAuth().listUsers(1000, pageToken);
    for (const u of page.users) {
      const google = u.providerData.some(p => p.providerId === 'google.com');
      const password = u.providerData.some(p => p.providerId === 'password');
      out.push({
        uid: u.uid,
        email: u.email ?? null,
        provider: google ? 'google' : password ? 'password' : 'other',
        verified: google || u.emailVerified,
        disabled: u.disabled,
        createdAt: u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : null,
        lastSignInAt: u.metadata.lastSignInTime ? Date.parse(u.metadata.lastSignInTime) : null,
        lastBackupAt: null,
        backups: 0,
        bytes: 0,
      });
    }
    pageToken = page.pageToken;
  } while (pageToken);

  await Promise.all(
    out.map(async u => {
      const [meta, backups] = await Promise.all([
        adminDb().collection(USERS).doc(u.uid).get(),
        adminDb().collection(USERS).doc(u.uid).collection('backups').select('createdAt', 'bytes').get(),
      ]);
      u.lastBackupAt = (meta.get('lastBackupAt') as number | undefined) ?? null;
      u.backups = backups.size;
      // Stored as base64 text: about 4 characters per 3 bytes.
      u.bytes = backups.docs.reduce((s, d) => s + Math.round(((d.get('bytes') as number) ?? 0) * 0.75), 0);
    }),
  );
  return out.sort((a, b) => (b.lastSignInAt ?? 0) - (a.lastSignInAt ?? 0));
}

export async function deviceCount(): Promise<number> {
  const snap = await adminDb().collection(DEVICES).count().get();
  return snap.data().count;
}

export async function setUserState(uid: string, action: 'disable' | 'enable' | 'delete') {
  const user = await adminAuth()
    .getUser(uid)
    .catch(() => null);
  if (!user) throw new HttpError(404, 'No such user');
  if (user.email?.toLowerCase() === SITE.adminEmail) throw new HttpError(400, "You can't change your own admin account here");
  if (action === 'delete') {
    await adminDb().recursiveDelete(adminDb().collection(USERS).doc(uid));
    await adminAuth().deleteUser(uid);
  } else {
    await adminAuth().updateUser(uid, { disabled: action === 'disable' });
    if (action === 'disable') await adminAuth().revokeRefreshTokens(uid);
  }
}

export async function getConfig(): Promise<AppConfig> {
  if (!adminConfigured()) return DEFAULT_CONFIG;
  const snap = await adminDb().collection(CONFIG).doc('app').get();
  return snap.exists ? { ...DEFAULT_CONFIG, ...(snap.data() as Partial<AppConfig>) } : DEFAULT_CONFIG;
}

export async function saveConfig(config: AppConfig) {
  await adminDb().collection(CONFIG).doc('app').set(config);
}

const TOKEN = /^[\w:.\-]{20,4096}$/;

/** Remember a phone and subscribe it to messages for everyone. */
export async function registerDevice(input: { token?: unknown; appVersion?: unknown; platform?: unknown }) {
  const token = typeof input.token === 'string' ? input.token.trim() : '';
  if (!TOKEN.test(token)) throw new HttpError(400, 'Invalid device token');
  const appVersion = typeof input.appVersion === 'string' ? input.appVersion.slice(0, 20) : null;
  const platform = input.platform === 'ios' ? 'ios' : 'android';
  const id = createHash('sha256').update(token).digest('hex');
  await adminDb().collection(DEVICES).doc(id).set({ token, appVersion, platform, lastSeen: Date.now() }, { merge: true });
}

export type PushInput = { title?: unknown; body?: unknown };

/** Tokens FCM says will never work again: the app was uninstalled or its data cleared. */
const DEAD_TOKEN = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);
const BATCH = 500;

export type PushResult = { id: string; sentAt: number; devices: number; delivered: number; failed: number; removed: number; error: string | null };

/**
 * Send to every registered phone directly (not via a topic), so each phone's
 * result comes back: delivered, failed, or gone for good (and then forgotten).
 */
export async function sendPush(input: PushInput): Promise<PushResult> {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  if (!title || title.length > 65) throw new HttpError(400, 'Give the message a title (up to 65 characters)');
  if (!body || body.length > 240) throw new HttpError(400, 'Write a message (up to 240 characters)');

  const devices = (await adminDb().collection(DEVICES).get()).docs.map(d => ({ id: d.id, token: String(d.get('token') ?? '') }));
  let delivered = 0;
  let failed = 0;
  let error: string | null = null;
  const dead: string[] = [];
  for (let i = 0; i < devices.length; i += BATCH) {
    const batch = devices.slice(i, i + BATCH);
    const res = await adminMessaging().sendEachForMulticast({
      tokens: batch.map(d => d.token),
      notification: { title, body },
      android: { priority: 'high', notification: { channelId: 'default', color: '#FF6B4A' } },
      data: { kind: 'announcement' },
    });
    res.responses.forEach((r, j) => {
      if (r.success) return void delivered++;
      failed++;
      const code = r.error?.code ?? 'unknown';
      if (DEAD_TOKEN.has(code)) dead.push(batch[j].id);
      else error ??= `${code}: ${r.error?.message ?? ''}`.trim();
    });
  }
  await Promise.all(dead.map(id => adminDb().collection(DEVICES).doc(id).delete()));
  if (failed && !error) error = 'Some phones no longer have the app installed';

  const sentAt = Date.now();
  const ref = await adminDb().collection(PUSHES).add({ title, body, sentAt, delivered, failed });
  return { id: ref.id, sentAt, devices: devices.length, delivered, failed, removed: dead.length, error };
}

export async function pushHistory(limit = 20) {
  const snap = await adminDb().collection(PUSHES).orderBy('sentAt', 'desc').limit(limit).get();
  return snap.docs.map(d => d.data() as { title: string; body: string; sentAt: number; delivered?: number; failed?: number });
}
