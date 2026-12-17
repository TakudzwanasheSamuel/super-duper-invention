'use client';
import { useCallback, useEffect, useState } from 'react';
import { formatBytes, Release } from '@/lib/github';
import type { AppConfig } from '@/lib/config';
import type { UserRow } from '@/lib/stats';
import type { AdminApi, Push, PushResult, Stats } from './api';

export const when = (t: number | null | string) => {
  if (t == null) return '—';
  const d = typeof t === 'string' ? new Date(t) : new Date(t);
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    load().then(
      d => {
        if (!live) return;
        setError(undefined);
        setData(d);
      },
      e => live && setError((e as Error).message),
    );
    return () => {
      live = false;
    };
  }, [load, version]);
  const reload = useCallback(() => setVersion(v => v + 1), []);
  return { data, error, reload };
}

const Problem = ({ error }: { error?: string }) =>
  error ? (
    <div className="alert alert-error" role="alert">
      {error}
    </div>
  ) : null;

export function Overview({ api }: { api: AdminApi }) {
  const { data, error } = useLoad<Stats>(api.stats);
  if (error) return <Problem error={error} />;
  if (!data) return <p className="muted">Loading…</p>;
  const tiles: [string, string | number, string?][] = [
    ['Cloud users', data.users, `${data.verified} verified · ${data.google} via Google`],
    ['Active this month', data.activeThisMonth, `${data.newThisWeek} new this week`],
    ['Backed up this week', data.backedUpThisWeek, `${data.backups} backups stored`],
    ['Backup storage', formatBytes(data.storageBytes), 'Encrypted, Johannesburg'],
    ['Push devices', data.devices, data.lastPushAt ? `Last message ${when(data.lastPushAt)}` : 'No messages yet'],
    ['APK downloads', data.downloads, data.latestVersion ? `Latest v${data.latestVersion}` : 'Nothing released yet'],
    ['Disabled accounts', data.disabled],
  ];
  return (
    <div className="stats">
      {tiles.map(([label, n, sub]) => (
        <div key={label} className="card stat">
          <div className="small muted">{label}</div>
          <div className="n">{n}</div>
          {sub ? <div className="small faint">{sub}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function Users({ api, me }: { api: AdminApi; me: string }) {
  const { data, error, reload } = useLoad<UserRow[]>(api.users);
  const [busy, setBusy] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [query, setQuery] = useState('');

  const act = async (u: UserRow, action: 'disable' | 'enable' | 'delete') => {
    if (action === 'delete' && !window.confirm(`Delete ${u.email ?? u.uid} and all their backups? This can't be undone.`)) return;
    setBusy(u.uid);
    setActionError(undefined);
    try {
      await api.userAction(u.uid, action);
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(undefined);
    }
  };

  if (error) return <Problem error={error} />;
  if (!data) return <p className="muted">Loading…</p>;
  const shown = data.filter(u => (u.email ?? u.uid).toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="card">
      <div className="row" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 22, margin: 0 }}>Users ({data.length})</h2>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Search email" aria-label="Search users" value={query} onChange={e => setQuery(e.target.value)} />
      </div>
      <Problem error={actionError} />
      {shown.length === 0 ? (
        <p className="muted">No users{query ? ' match that search' : ' yet'}.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Status</th>
                <th>Last sign-in</th>
                <th>Last backup</th>
                <th>Backups</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {shown.map(u => {
                const self = u.email?.toLowerCase() === me.toLowerCase();
                return (
                  <tr key={u.uid}>
                    <td>
                      {u.email ?? <span className="faint">{u.uid}</span>}
                      <div className="small faint">{u.provider === 'google' ? 'Google' : u.provider === 'password' ? 'Email' : 'Other'}</div>
                    </td>
                    <td>
                      {u.disabled ? (
                        <span className="badge badge-bad">Disabled</span>
                      ) : u.verified ? (
                        <span className="badge badge-ok">Active</span>
                      ) : (
                        <span className="badge badge-warn">Unverified</span>
                      )}
                    </td>
                    <td>{when(u.lastSignInAt)}</td>
                    <td>{when(u.lastBackupAt)}</td>
                    <td>
                      {u.backups} <span className="faint small">· {formatBytes(u.bytes)}</span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {self ? (
                        <span className="small faint">You</span>
                      ) : (
                        <>
                          <button className="btn btn-secondary btn-sm" disabled={busy === u.uid} onClick={() => act(u, u.disabled ? 'enable' : 'disable')}>
                            {u.disabled ? 'Enable' : 'Disable'}
                          </button>{' '}
                          <button className="btn btn-danger btn-sm" disabled={busy === u.uid} onClick={() => act(u, 'delete')} aria-label={`Delete ${u.email ?? u.uid}`}>
                            Delete
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Plain-words result of a send, so a silent failure can't hide. */
export function pushOutcome(r: PushResult): { kind: 'ok' | 'error'; text: string } {
  if (r.devices === 0) return { kind: 'error', text: 'No phones are registered yet. A phone registers once the app has notifications allowed.' };
  const phones = (n: number) => `${n} phone${n === 1 ? '' : 's'}`;
  if (r.delivered === 0) return { kind: 'error', text: `Not delivered to any of ${phones(r.devices)}. ${r.error ?? ''}`.trim() };
  const extra = [
    r.failed - r.removed > 0 ? `${r.failed - r.removed} failed (${r.error ?? 'unknown error'})` : '',
    r.removed > 0 ? `${phones(r.removed)} no longer had the app and ${r.removed === 1 ? 'was' : 'were'} removed` : '',
  ].filter(Boolean);
  return { kind: 'ok', text: `Sent to ${phones(r.delivered)}.${extra.length ? ` ${extra.join('; ')}.` : ''}` };
}

export function PushPanel({ api }: { api: AdminApi }) {
  const { data, error, reload } = useLoad<Push[]>(api.pushes);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [state, setState] = useState<{ kind: 'ok' | 'error'; text: string }>();
  const [busy, setBusy] = useState(false);

  const send = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!title.trim() || !body.trim()) return setState({ kind: 'error', text: 'Add a title and a message.' });
    if (!window.confirm('Send this to every phone with notifications on?')) return;
    setBusy(true);
    setState(undefined);
    try {
      const r = await api.sendPush(title.trim(), body.trim());
      reload();
      setState(pushOutcome(r));
      if (r.delivered > 0) {
        setTitle('');
        setBody('');
      }
    } catch (e) {
      setState({ kind: 'error', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <form className="card" onSubmit={send} noValidate>
        <h2 style={{ fontSize: 22 }}>Send a message</h2>
        <p className="muted small">Goes to everyone who has the app with notifications on.</p>
        <div className="field">
          <label htmlFor="push-title">Title ({title.length}/65)</label>
          <input id="push-title" className="input" maxLength={65} value={title} onChange={e => setTitle(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="push-body">Message ({body.length}/240)</label>
          <textarea id="push-body" className="input" rows={3} maxLength={240} value={body} onChange={e => setBody(e.target.value)} />
        </div>
        {state ? (
          <div className={`alert ${state.kind === 'ok' ? 'alert-ok' : 'alert-error'}`} role={state.kind === 'error' ? 'alert' : 'status'}>
            {state.text}
          </div>
        ) : null}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Sending…' : 'Send to everyone'}
        </button>
      </form>
      <div className="card">
        <h2 style={{ fontSize: 22 }}>Sent</h2>
        <Problem error={error} />
        {!data ? (
          error ? null : <p className="muted">Loading…</p>
        ) : data.length === 0 ? (
          <p className="muted">Nothing sent yet.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} className="stack">
            {data.map(p => (
              <li key={p.sentAt}>
                <b>{p.title}</b> <span className="small faint">· {when(p.sentAt)}</span>
                {p.delivered != null ? (
                  <span className="small faint">
                    {' '}
                    · reached {p.delivered}
                    {p.failed ? `, ${p.failed} failed` : ''}
                  </span>
                ) : null}
                <div className="muted small">{p.body}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function NoticeForm({ api, initial, placeholder, onSaved }: {
  api: AdminApi;
  initial: AppConfig;
  placeholder: string;
  onSaved: () => void;
}) {
  const [text, setText] = useState(initial.announcement?.text ?? '');
  const [level, setLevel] = useState<string>(initial.announcement?.level ?? 'info');
  const [minVersion, setMinVersion] = useState(initial.minVersion ?? '');
  const [state, setState] = useState<{ kind: 'ok' | 'error'; text: string }>();

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setState(undefined);
    try {
      await api.saveConfig({ announcement: text.trim() ? { text, level } : null, minVersion: minVersion.trim() || null });
      setState({ kind: 'ok', text: 'Saved. Phones pick it up within a few minutes.' });
      onSaved();
    } catch (e) {
      setState({ kind: 'error', text: (e as Error).message });
    }
  };

  return (
    <form onSubmit={save} noValidate>
      <div className="field">
        <label htmlFor="ann">Announcement banner (leave empty for none)</label>
        <textarea id="ann" className="input" rows={2} maxLength={280} value={text} onChange={e => setText(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="level">Style</label>
        <select id="level" className="input" value={level} onChange={e => setLevel(e.target.value)}>
          <option value="info">Info</option>
          <option value="warning">Warning</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="minv">Minimum version (older apps must update)</label>
        <input id="minv" className="input" placeholder={placeholder} value={minVersion} onChange={e => setMinVersion(e.target.value)} />
      </div>
      {state ? (
        <div className={`alert ${state.kind === 'ok' ? 'alert-ok' : 'alert-error'}`} role={state.kind === 'error' ? 'alert' : 'status'}>
          {state.text}
        </div>
      ) : null}
      <button className="btn btn-primary" type="submit">
        Save
      </button>
    </form>
  );
}

export function AppPanel({ api }: { api: AdminApi }) {
  const config = useLoad(api.config);
  const releases = useLoad(api.releases);
  const latest = releases.data?.releases.find((r: Release) => r.apk);
  return (
    <div className="stack">
      <div className="card">
        <h2 style={{ fontSize: 22 }}>In-app notices</h2>
        <Problem error={config.error} />
        {config.data ? (
          <NoticeForm
            key={config.data.updatedAt ?? 0}
            api={api}
            initial={config.data}
            placeholder={latest ? `e.g. ${latest.version}` : 'e.g. 1.0.0'}
            onSaved={config.reload}
          />
        ) : config.error ? null : (
          <p className="muted">Loading…</p>
        )}
      </div>
      <div className="card">
        <div className="row">
          <h2 style={{ fontSize: 22, margin: 0 }}>Releases</h2>
          {releases.data ? (
            <a className="btn btn-secondary btn-sm" href={`https://github.com/${releases.data.repo}/releases/new`} target="_blank" rel="noreferrer">
              New release on GitHub
            </a>
          ) : null}
        </div>
        <Problem error={releases.error} />
        {releases.data && releases.data.releases.length === 0 ? (
          <p className="muted" style={{ marginTop: 12 }}>
            No releases yet. Create one on GitHub with the APK attached and it shows up on the download page within five
            minutes.
          </p>
        ) : null}
        {releases.data?.releases.length ? (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Published</th>
                  <th>APK</th>
                  <th>Downloads</th>
                </tr>
              </thead>
              <tbody>
                {releases.data.releases.map((r: Release) => (
                  <tr key={r.tag}>
                    <td>
                      <a href={r.htmlUrl} target="_blank" rel="noreferrer">
                        {r.version}
                      </a>
                      {r.prerelease ? <span className="badge badge-warn" style={{ marginLeft: 8 }}>Pre-release</span> : null}
                    </td>
                    <td>{when(r.publishedAt)}</td>
                    <td>{r.apk ? formatBytes(r.apk.size) : <span className="faint">No APK</span>}</td>
                    <td>{r.downloads}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  );
}
