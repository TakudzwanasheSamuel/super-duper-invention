import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminApp, AdminAuth, AdminUser } from '../admin/AdminApp';
import type { AdminApi } from '../admin/api';

function fakeAuth(initial: AdminUser | null) {
  let cb: (u: AdminUser | null) => void = () => {};
  const auth: AdminAuth = {
    onUser: fn => {
      cb = fn;
      fn(initial);
      return () => {};
    },
    signIn: vi.fn(async () => cb(owner)),
    signOut: vi.fn(async () => cb(null)),
  };
  return auth;
}
const owner: AdminUser = { email: 'TakudzwanasheSamuel@gmail.com', getIdToken: async () => 't' };

const user = (o: Record<string, unknown>) => ({
  uid: 'u', email: 'f@x.com', provider: 'password', verified: true, disabled: false, createdAt: 0,
  lastSignInAt: 0, lastBackupAt: null, backups: 2, bytes: 2048, ...o,
});

function fakeApi(o: Partial<AdminApi> = {}): AdminApi {
  return {
    me: vi.fn(),
    stats: vi.fn().mockResolvedValue({
      users: 3, verified: 2, disabled: 0, google: 1, newThisWeek: 1, activeThisMonth: 2, backedUpThisWeek: 1,
      backups: 4, storageBytes: 4096, devices: 5, downloads: 9, latestVersion: '1.0.0', lastPushAt: null,
    }),
    users: vi.fn().mockResolvedValue([
      user({ uid: 'me', email: 'takudzwanashesamuel@gmail.com', provider: 'google' }),
      user({ uid: 'f1', email: 'friend@x.com' }),
      user({ uid: 'f2', email: 'gone@x.com', disabled: true }),
    ]),
    userAction: vi.fn().mockResolvedValue({ ok: true }),
    config: vi.fn().mockResolvedValue({ announcement: { id: '1', text: 'Old note', level: 'info' }, minVersion: null, updatedAt: 1 }),
    saveConfig: vi.fn().mockResolvedValue({}),
    pushes: vi.fn().mockResolvedValue([{ title: 'Earlier', body: 'Hello', sentAt: 1 }]),
    sendPush: vi.fn().mockResolvedValue({ id: 'm', sentAt: 2, devices: 1, delivered: 1, failed: 0, removed: 0, error: null }),
    releases: vi.fn().mockResolvedValue({ repo: 'o/r', releases: [] }),
    ...o,
  } as AdminApi;
}

it('asks to sign in, then shows the dashboard to the owner', async () => {
  const auth = fakeAuth(null);
  render(<AdminApp auth={auth} makeApi={() => fakeApi()} />);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  expect(await screen.findByText('Cloud users')).toBeInTheDocument();
  expect(screen.getByText('4 KB')).toBeInTheDocument();
  expect(screen.getByText('Latest v1.0.0')).toBeInTheDocument();
});

it('turns away anyone else', async () => {
  const auth = fakeAuth({ email: 'friend@x.com', getIdToken: async () => 't' });
  const make = vi.fn(() => fakeApi());
  render(<AdminApp auth={auth} makeApi={make} />);
  expect(screen.getByRole('alert')).toHaveTextContent("friend@x.com doesn't have access");
  expect(screen.queryByText('Cloud users')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(auth.signOut).toHaveBeenCalled();
});

it('ignores a closed sign-in popup but reports other failures', async () => {
  const auth = fakeAuth(null);
  auth.signIn = vi.fn().mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' }).mockRejectedValueOnce({ code: 'auth/internal-error' });
  render(<AdminApp auth={auth} makeApi={() => fakeApi()} />);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Sign-in failed');
});

describe('users tab', () => {
  it('disables, enables and deletes, but never touches the owner', async () => {
    const api = fakeApi();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<AdminApp auth={fakeAuth(owner)} makeApi={() => api} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Users' }));
    const ownerRow = (await screen.findByText('takudzwanashesamuel@gmail.com')).closest('tr')!;
    expect(within(ownerRow).queryByRole('button')).not.toBeInTheDocument();

    const friendRow = screen.getByText('friend@x.com').closest('tr')!;
    await userEvent.click(within(friendRow).getByRole('button', { name: 'Disable' }));
    expect(api.userAction).toHaveBeenCalledWith('f1', 'disable');

    const goneRow = screen.getByText('gone@x.com').closest('tr')!;
    expect(within(goneRow).getByText('Disabled')).toBeInTheDocument();
    await userEvent.click(within(goneRow).getByRole('button', { name: 'Enable' }));
    expect(api.userAction).toHaveBeenCalledWith('f2', 'enable');

    await userEvent.click(screen.getByRole('button', { name: 'Delete friend@x.com' }));
    expect(api.userAction).toHaveBeenCalledWith('f1', 'delete');
    await waitFor(() => expect(api.users).toHaveBeenCalledTimes(4));
  });

  it('does not delete without confirmation and filters by search', async () => {
    const api = fakeApi();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<AdminApp auth={fakeAuth(owner)} makeApi={() => api} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Users' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete friend@x.com' }));
    expect(api.userAction).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Search users'), 'gone');
    expect(screen.queryByText('friend@x.com')).not.toBeInTheDocument();
    expect(screen.getByText('gone@x.com')).toBeInTheDocument();
  });

  it('shows action errors', async () => {
    const api = fakeApi({ userAction: vi.fn().mockRejectedValue(new Error('No such user')) });
    render(<AdminApp auth={fakeAuth(owner)} makeApi={() => api} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Users' }));
    const row = (await screen.findByText('friend@x.com')).closest('tr')!;
    await userEvent.click(within(row).getByRole('button', { name: 'Disable' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No such user');
  });
});

describe('push tab', () => {
  it('sends after confirmation and lists history', async () => {
    const api = fakeApi();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<AdminApp auth={fakeAuth(owner)} makeApi={() => api} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Push' }));
    expect(await screen.findByText('Earlier')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Title/), 'New version');
    await userEvent.type(screen.getByLabelText(/Message/), 'Version 1.1 is out');
    await userEvent.click(screen.getByRole('button', { name: 'Send to everyone' }));
    expect(api.sendPush).toHaveBeenCalledWith('New version', 'Version 1.1 is out');
    expect(await screen.findByRole('status')).toHaveTextContent('Sent to 1 phone.');
    expect(screen.getByLabelText(/Title/)).toHaveValue('');
  });

  it('needs both fields', async () => {
    const api = fakeApi();
    render(<AdminApp auth={fakeAuth(owner)} makeApi={() => api} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Push' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Send to everyone' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add a title and a message.');
    expect(api.sendPush).not.toHaveBeenCalled();
  });
});

describe('app tab', () => {
  it('loads and saves notices', async () => {
    const api = fakeApi();
    render(<AdminApp auth={fakeAuth(owner)} makeApi={() => api} />);
    await userEvent.click(screen.getByRole('tab', { name: 'App & releases' }));
    const ann = await screen.findByLabelText(/Announcement banner/);
    expect(ann).toHaveValue('Old note');
    await userEvent.clear(ann);
    await userEvent.type(screen.getByLabelText(/Minimum version/), '1.0.0');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.saveConfig).toHaveBeenCalledWith({ announcement: null, minVersion: '1.0.0' });
    expect(await screen.findByText(/No releases yet/)).toBeInTheDocument();
  });

  it('shows validation errors from the server', async () => {
    const api = fakeApi({ saveConfig: vi.fn().mockRejectedValue(new Error('Minimum version must look like 1.2.0')) });
    render(<AdminApp auth={fakeAuth(owner)} makeApi={() => api} />);
    await userEvent.click(screen.getByRole('tab', { name: 'App & releases' }));
    await screen.findByLabelText(/Announcement banner/);
    await act(async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('1.2.0');
  });

  it('lists releases', async () => {
    const api = fakeApi({
      releases: vi.fn().mockResolvedValue({
        repo: 'o/r',
        releases: [{ tag: 'v1.0.0', version: '1.0.0', name: '', notes: '', publishedAt: '2026-12-01T00:00:00Z', htmlUrl: 'h', prerelease: true, apk: null, downloads: 3 }],
      }),
    });
    render(<AdminApp auth={fakeAuth(owner)} makeApi={() => api} />);
    await userEvent.click(screen.getByRole('tab', { name: 'App & releases' }));
    expect(await screen.findByText('Pre-release')).toBeInTheDocument();
    expect(screen.getByText('No APK')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New release on GitHub' })).toHaveAttribute('href', 'https://github.com/o/r/releases/new');
  });
});

it('shows overview load errors', async () => {
  render(<AdminApp auth={fakeAuth(owner)} makeApi={() => fakeApi({ stats: vi.fn().mockRejectedValue(new Error('Server missing key')) })} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Server missing key');
});
