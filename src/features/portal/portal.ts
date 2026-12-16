import { Platform } from 'react-native';
import { getPref, setPref } from '@/api/prefs';
import { loadNotifications } from '@/features/notifications/notify';

/** The web portal on Vercel: downloads, update checks and push registration. */
export const PORTAL_URL = 'https://mybudget-ten-omega.vercel.app';

export type Announcement = { id: string; text: string; level: 'info' | 'warning' };
export type LatestInfo = {
  version: string | null;
  apkUrl: string | null;
  notes: string | null;
  minVersion: string | null;
  announcement: Announcement | null;
};

export function appVersion(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Constants = require('expo-constants').default;
    return Constants?.expoConfig?.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

/** -1, 0 or 1 comparing dotted versions numerically. */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const VERSION = /^v?\d+(\.\d+){0,3}$/;

/** Accept only well-formed answers, so a broken server can't break the app. */
export function parseLatest(raw: unknown): LatestInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const version = str(r.version);
  const minVersion = str(r.minVersion);
  const apkUrl = str(r.apkUrl);
  const a = r.announcement as Record<string, unknown> | null | undefined;
  const announcement =
    a && typeof a === 'object' && str(a.id) && str(a.text)
      ? { id: str(a.id)!, text: str(a.text)!.slice(0, 280), level: a.level === 'warning' ? ('warning' as const) : ('info' as const) }
      : null;
  return {
    version: version && VERSION.test(version) ? version.replace(/^v/i, '') : null,
    apkUrl: apkUrl && /^https:\/\//.test(apkUrl) ? apkUrl : null,
    notes: str(r.notes),
    minVersion: minVersion && VERSION.test(minVersion) ? minVersion.replace(/^v/i, '') : null,
    announcement,
  };
}

export async function fetchLatest(fetchImpl: typeof fetch = fetch, base = PORTAL_URL): Promise<LatestInfo | null> {
  try {
    const res = await fetchImpl(`${base}/api/latest`, { headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    return parseLatest(await res.json());
  } catch {
    return null;
  }
}

export type UpdateState =
  | { kind: 'none' }
  | { kind: 'available'; version: string; apkUrl: string; notes: string | null }
  | { kind: 'required'; version: string; apkUrl: string | null; minVersion: string };

export function updateState(current: string, latest: LatestInfo | null): UpdateState {
  if (!latest) return { kind: 'none' };
  if (latest.minVersion && compareVersions(current, latest.minVersion) < 0) {
    return { kind: 'required', version: latest.version ?? latest.minVersion, apkUrl: latest.apkUrl, minVersion: latest.minVersion };
  }
  if (latest.version && latest.apkUrl && compareVersions(latest.version, current) > 0) {
    return { kind: 'available', version: latest.version, apkUrl: latest.apkUrl, notes: latest.notes };
  }
  return { kind: 'none' };
}

export const PUSH_TOKEN_PREF = 'push.token';
export const PUSH_SENT_PREF = 'push.sentAt';
const RESEND_MS = 7 * 864e5;

/**
 * Register this phone for messages from the portal. Never asks for permission
 * itself: it runs only once notifications are already allowed (any reminder
 * turned on does that). Re-sends weekly so the server knows the phone is live.
 */
export async function registerForPush(opts: { fetchImpl?: typeof fetch; now?: number; base?: string } = {}): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const N = await loadNotifications(false);
  if (!N) return false;
  let token: string;
  try {
    const t = await N.getDevicePushTokenAsync();
    token = typeof t.data === 'string' ? t.data : '';
  } catch {
    return false;
  }
  if (!token) return false;
  const now = opts.now ?? Date.now();
  const sentAt = Number(getPref(PUSH_SENT_PREF) ?? 0);
  if (getPref(PUSH_TOKEN_PREF) === token && now - sentAt < RESEND_MS) return true;
  try {
    const res = await (opts.fetchImpl ?? fetch)(`${opts.base ?? PORTAL_URL}/api/devices`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, appVersion: appVersion(), platform: 'android' }),
    });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  setPref(PUSH_TOKEN_PREF, token);
  setPref(PUSH_SENT_PREF, String(now));
  return true;
}

let handlerSet = false;
/** Show portal messages even while the app is open. */
export async function showMessagesInForeground() {
  if (handlerSet) return;
  const N = await loadNotifications(false);
  if (!N) return;
  handlerSet = true;
  N.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}
