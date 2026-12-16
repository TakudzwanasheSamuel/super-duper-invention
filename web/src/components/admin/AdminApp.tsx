'use client';
import { useEffect, useMemo, useState } from 'react';
import { SITE } from '@/lib/site';
import { AdminApi, adminApi } from './api';
import { AppPanel, Overview, PushPanel, Users } from './Panels';

export type AdminUser = { email: string | null; getIdToken: () => Promise<string> };
export type AdminAuth = {
  onUser: (cb: (u: AdminUser | null) => void) => () => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

async function firebaseAdminAuth(): Promise<AdminAuth> {
  const a = await import('firebase/auth');
  const { clientAuth } = await import('@/lib/firebase-client');
  const auth = clientAuth();
  return {
    onUser: cb => a.onAuthStateChanged(auth, u => cb(u ? { email: u.email, getIdToken: () => u.getIdToken() } : null)),
    signIn: async () => {
      const provider = new a.GoogleAuthProvider();
      provider.setCustomParameters({ login_hint: SITE.adminEmail, prompt: 'select_account' });
      await a.signInWithPopup(auth, provider);
    },
    signOut: () => a.signOut(auth),
  };
}

const TABS = ['Overview', 'Users', 'Push', 'App & releases'] as const;
type Tab = (typeof TABS)[number];

type Props = { auth?: AdminAuth; makeApi?: (getToken: () => Promise<string>) => AdminApi };

/** Owner-only dashboard. The server re-checks every request; this screen only decides what to show. */
export function AdminApp({ auth: injected, makeApi = adminApi }: Props) {
  const [auth, setAuth] = useState<AdminAuth | null>(injected ?? null);
  const [user, setUser] = useState<AdminUser | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('Overview');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (auth) return;
    firebaseAdminAuth().then(setAuth, () => setError('Could not load sign-in.'));
  }, [auth]);
  useEffect(() => (auth ? auth.onUser(setUser) : undefined), [auth]);

  const api = useMemo(() => (user ? makeApi(() => user.getIdToken()) : null), [user, makeApi]);
  const allowed = !!user?.email && user.email.toLowerCase() === SITE.adminEmail;

  const signIn = async () => {
    setError(undefined);
    try {
      await auth!.signIn();
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') setError('Sign-in failed. Try again.');
    }
  };

  if (user === undefined && !error)
    return (
      <div className="center">
        <p className="muted">Loading…</p>
      </div>
    );

  if (!user || !allowed)
    return (
      <div className="center">
        <div className="card panel">
          <h1 style={{ fontSize: 28 }}>Admin</h1>
          {user && !allowed ? (
            <>
              <div className="alert alert-error" role="alert">
                {user.email ?? 'This account'} doesn&apos;t have access.
              </div>
              <button className="btn btn-secondary" onClick={() => auth!.signOut()} style={{ width: '100%' }}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <p className="muted">For the app owner only.</p>
              {error ? (
                <div className="alert alert-error" role="alert">
                  {error}
                </div>
              ) : null}
              <button className="btn btn-primary" onClick={signIn} disabled={!auth} style={{ width: '100%' }}>
                Sign in with Google
              </button>
            </>
          )}
        </div>
      </div>
    );

  return (
    <div className="admin">
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 34, margin: 0 }}>Admin</h1>
          <p className="small muted" style={{ margin: 0 }}>
            {user.email}
          </p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => auth!.signOut()}>
          Sign out
        </button>
      </div>
      <div className="tabs" role="tablist" aria-label="Admin sections">
        {TABS.map(t => (
          <button key={t} role="tab" className="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tab}>
        {tab === 'Overview' ? <Overview api={api!} /> : null}
        {tab === 'Users' ? <Users api={api!} me={user.email!} /> : null}
        {tab === 'Push' ? <PushPanel api={api!} /> : null}
        {tab === 'App & releases' ? <AppPanel api={api!} /> : null}
      </div>
    </div>
  );
}
