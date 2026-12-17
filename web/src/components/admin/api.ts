'use client';
import type { AppConfig } from '@/lib/config';
import type { Release } from '@/lib/github';
import type { UserRow } from '@/lib/stats';

export type Stats = {
  users: number; verified: number; disabled: number; google: number; newThisWeek: number;
  activeThisMonth: number; backedUpThisWeek: number; backups: number; storageBytes: number;
  devices: number; downloads: number; latestVersion: string | null; lastPushAt: number | null;
};
export type Push = { title: string; body: string; sentAt: number; delivered?: number; failed?: number };
export type PushResult = { id: string; sentAt: number; devices: number; delivered: number; failed: number; removed: number; error: string | null };

/** Everything the admin screen needs from the server, given a way to get a fresh ID token. */
export function adminApi(getToken: () => Promise<string>) {
  const call = async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    const res = await fetch(path, {
      ...init,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${await getToken()}`, ...init.headers },
    });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new Error((data as { error?: string } | null)?.error ?? `Request failed (${res.status})`);
    return data as T;
  };
  return {
    me: () => call<{ email: string }>('/api/admin/me'),
    stats: () => call<Stats>('/api/admin/stats'),
    users: () => call<{ users: UserRow[] }>('/api/admin/users').then(r => r.users),
    userAction: (uid: string, action: 'disable' | 'enable' | 'delete') =>
      call(`/api/admin/users/${encodeURIComponent(uid)}`, { method: 'POST', body: JSON.stringify({ action }) }),
    config: () => call<AppConfig>('/api/admin/config'),
    saveConfig: (c: { announcement: { text: string; level: string } | null; minVersion: string | null }) =>
      call<AppConfig>('/api/admin/config', { method: 'PUT', body: JSON.stringify(c) }),
    pushes: () => call<{ pushes: Push[] }>('/api/admin/push').then(r => r.pushes),
    sendPush: (title: string, body: string) =>
      call<PushResult>('/api/admin/push', { method: 'POST', body: JSON.stringify({ title, body }) }),
    releases: () => call<{ repo: string; releases: Release[] }>('/api/admin/releases'),
  };
}
export type AdminApi = ReturnType<typeof adminApi>;
