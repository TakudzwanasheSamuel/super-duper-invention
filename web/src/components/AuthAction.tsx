'use client';
import { useEffect, useState } from 'react';

export type AuthActionApi = {
  verifyResetCode: (code: string) => Promise<string>;
  confirmReset: (code: string, password: string) => Promise<void>;
  applyCode: (code: string) => Promise<void>;
  checkCode: (code: string) => Promise<{ email: string | null }>;
};

async function firebaseApi(): Promise<AuthActionApi> {
  const a = await import('firebase/auth');
  const { clientAuth } = await import('@/lib/firebase-client');
  const auth = clientAuth();
  return {
    verifyResetCode: code => a.verifyPasswordResetCode(auth, code),
    confirmReset: (code, password) => a.confirmPasswordReset(auth, code, password),
    applyCode: code => a.applyActionCode(auth, code),
    checkCode: async code => {
      const info = await a.checkActionCode(auth, code);
      return { email: info.data.email ?? null };
    },
  };
}

export function friendlyError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code === 'auth/expired-action-code') return 'This link has expired. Ask for a new one from the app.';
  if (code === 'auth/invalid-action-code') return 'This link has already been used or is not valid. Ask for a new one from the app.';
  if (code === 'auth/user-disabled') return 'This account has been disabled.';
  if (code === 'auth/weak-password') return 'Choose a stronger password (at least 6 characters).';
  if (code === 'auth/network-request-failed') return 'No connection. Check your data or Wi-Fi and try again.';
  return 'Something went wrong. Try the link again.';
}

type State =
  | { step: 'loading' }
  | { step: 'reset'; email: string }
  | { step: 'done'; title: string; message: string }
  | { step: 'error'; message: string };

/** Handles the links in Firebase emails: reset password, verify email, undo an email change. */
export function AuthAction({ mode, oobCode, api }: { mode?: string; oobCode?: string; api?: AuthActionApi }) {
  const [state, setState] = useState<State>({ step: 'loading' });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [formError, setFormError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [client, setClient] = useState<AuthActionApi | null>(api ?? null);

  useEffect(() => {
    let live = true;
    (async () => {
      if (!mode || !oobCode) return setState({ step: 'error', message: 'This link is incomplete. Open it straight from the email.' });
      const c = api ?? (await firebaseApi());
      if (!live) return;
      setClient(c);
      try {
        if (mode === 'resetPassword') {
          const email = await c.verifyResetCode(oobCode);
          if (live) setState({ step: 'reset', email });
        } else if (mode === 'verifyEmail') {
          await c.applyCode(oobCode);
          if (live)
            setState({
              step: 'done',
              title: 'Email verified',
              message: "Go back to myBudget and tap \"I've verified my email\" to turn on cloud backup.",
            });
        } else if (mode === 'recoverEmail') {
          const { email } = await c.checkCode(oobCode);
          await c.applyCode(oobCode);
          if (live)
            setState({
              step: 'done',
              title: 'Email restored',
              message: `Your sign-in email is back to ${email ?? 'what it was'}. If you didn't ask for the change, reset your password now.`,
            });
        } else setState({ step: 'error', message: 'This link is not one we recognise.' });
      } catch (e) {
        if (live) setState({ step: 'error', message: friendlyError(e) });
      }
    })();
    return () => {
      live = false;
    };
  }, [mode, oobCode, api]);

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (password.length < 6) return setFormError('Use at least 6 characters.');
    if (password !== confirm) return setFormError("The two passwords don't match.");
    setFormError(undefined);
    setBusy(true);
    try {
      await client!.confirmReset(oobCode!, password);
      setState({ step: 'done', title: 'Password changed', message: 'Go back to myBudget and sign in with your new password.' });
    } catch (e) {
      setFormError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="center">
      <div className="card panel">
        {state.step === 'loading' ? <p className="muted">Checking your link…</p> : null}
        {state.step === 'error' ? (
          <>
            <h1 style={{ fontSize: 28 }}>Link problem</h1>
            <div className="alert alert-error" role="alert">
              {state.message}
            </div>
          </>
        ) : null}
        {state.step === 'done' ? (
          <>
            <h1 style={{ fontSize: 28 }}>{state.title} ✓</h1>
            <p className="muted">{state.message}</p>
          </>
        ) : null}
        {state.step === 'reset' ? (
          <form onSubmit={submit} noValidate>
            <h1 style={{ fontSize: 28 }}>New password</h1>
            <p className="muted small">For {state.email}</p>
            <div className="field">
              <label htmlFor="pw">New password</label>
              <input id="pw" className="input" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="pw2">Type it again</label>
              <input id="pw2" className="input" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
            </div>
            {formError ? (
              <div className="alert alert-error" role="alert">
                {formError}
              </div>
            ) : null}
            <button className="btn btn-primary" type="submit" disabled={busy} style={{ width: '100%' }}>
              {busy ? 'Saving…' : 'Save new password'}
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
