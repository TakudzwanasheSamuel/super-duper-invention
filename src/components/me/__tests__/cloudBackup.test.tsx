import React from 'react';
import * as SecureStore from 'expo-secure-store';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '../../../../test/render';
import { initDB } from '@/api/db';
import { run } from '@/api/sql';
import { forgetKeys } from '@/features/cloud/crypto';
import type { CloudUser } from '@/features/cloud/firebase';
import { PASSPHRASE_KEY, setCloudDeps, useCloudStore } from '@/store/useCloudStore';
import { backupWhen, CloudBackupCard, sizeLabel } from '../CloudBackupCard';
import { counterRandom, memoryRemote } from '../../../../test/fakeCloud';

jest.mock('@/features/cloud/auth', () => ({
  signInWithGoogle: jest.fn(),
  signInWithEmail: jest.fn(),
  signUpWithEmail: jest.fn(),
  sendPasswordReset: jest.fn(async () => {}),
  resendVerification: jest.fn(async () => {}),
  authMessage: (e: { message?: string }) => e?.message ?? 'oops',
}));
const auth = jest.requireMock('@/features/cloud/auth');

const user: CloudUser = { uid: 'u1', email: 'taku@example.com', provider: 'password', verified: true };
let remote: ReturnType<typeof memoryRemote>;

beforeEach(async () => {
  initDB();
  forgetKeys();
  await SecureStore.deleteItemAsync(PASSPHRASE_KEY);
  remote = memoryRemote();
  setCloudDeps({
    remote: () => remote,
    random: counterRandom(),
    onUser: () => () => {},
    refreshUser: jest.fn(async () => user),
    signOut: jest.fn(async () => {}),
    deleteAccount: jest.fn(async () => {}),
  });
  useCloudStore.setState({ ready: false, user: null, unlocked: false, backups: [], busy: null, error: null, lastBackupAt: null });
});

/** Render and let the card's start-up (reading the stored passphrase) settle. */
async function renderCard() {
  renderWithProviders(<CloudBackupCard />);
  await act(async () => {});
}

describe('CloudBackupCard', () => {
  it('signs in with Google', async () => {
    auth.signInWithGoogle.mockResolvedValueOnce(user);
    await renderCard();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' })));
    await waitFor(() => expect(screen.getByTestId('cloud-locked')).toHaveTextContent(/Choose a backup passphrase/));
  });

  it('creates an email account, then waits for verification', async () => {
    auth.signUpWithEmail.mockResolvedValueOnce({ ...user, verified: false });
    await renderCard();
    fireEvent.press(screen.getByRole('button', { name: 'Use email instead' }));
    fireEvent.press(screen.getByText('New account'));
    fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your email');
    fireEvent.changeText(screen.getByLabelText('Email'), 'taku@example.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'secret123');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Create account' })));
    expect(auth.signUpWithEmail).toHaveBeenCalledWith('taku@example.com', 'secret123');
    expect(screen.getByTestId('cloud-verify')).toHaveTextContent(/taku@example\.com/);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: "I've verified my email" })));
    await waitFor(() => expect(screen.getByTestId('cloud-locked')).toBeTruthy());
  });

  it('shows sign-in errors', async () => {
    auth.signInWithEmail.mockRejectedValueOnce(new Error('Wrong email or password.'));
    await renderCard();
    fireEvent.press(screen.getByRole('button', { name: 'Use email instead' }));
    fireEvent.changeText(screen.getByLabelText('Email'), 'taku@example.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'nope');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Sign in' })));
    expect(screen.getByRole('alert')).toHaveTextContent('Wrong email or password.');
  });

  it('sets a passphrase, backs up straight away, and restores', async () => {
    run("INSERT INTO transactions (type, amount, currency, rate, note, timestamp) VALUES ('expense', 300, 'USD', 1, 'Kombi', 1)");
    useCloudStore.setState({ user });
    await renderCard();
    fireEvent.press(screen.getByRole('button', { name: 'Set passphrase' }));
    fireEvent.changeText(screen.getByLabelText('Passphrase'), 'zvakanaka 2026');
    fireEvent.changeText(screen.getByLabelText('Type it again'), 'zvakanaka');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Save and back up' })));
    expect(screen.getByRole('alert')).toHaveTextContent("The two passphrases don't match");
    fireEvent.changeText(screen.getByLabelText('Type it again'), 'zvakanaka 2026');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Save and back up' })));
    await waitFor(() => expect(useCloudStore.getState().backups).toHaveLength(1));
    expect(screen.getByTestId('cloud-status')).toHaveTextContent('Backed up just now');
    const b = useCloudStore.getState().backups[0];
    expect(screen.getByTestId(`cloud-backup-${b.id}`)).toHaveTextContent(/1 transactions/);

    run('DELETE FROM transactions');
    fireEvent.press(screen.getByRole('button', { name: 'Restore' }));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Replace my data' })));
    await waitFor(() => expect(screen.getByText('Restored 1 transactions')).toBeTruthy());
  });

  it('asks for the existing passphrase on a new phone', async () => {
    remote.listBackups = async () => [{ id: 'x', createdAt: 1 } as never];
    useCloudStore.setState({ user, backups: [{ id: 'x', createdAt: 1 } as never] });
    await renderCard();
    expect(screen.getByTestId('cloud-locked')).toHaveTextContent(/^You have 1 backup in the cloud\./);
    fireEvent.press(screen.getByRole('button', { name: 'Enter passphrase' }));
    expect(screen.queryByLabelText('Type it again')).toBeNull();
  });

  it('turns daily backup off and deletes cloud data', async () => {
    await SecureStore.setItemAsync(PASSPHRASE_KEY, 'zvakanaka 2026');
    useCloudStore.setState({ user, unlocked: true });
    await renderCard();
    fireEvent(screen.getByTestId('cloud-auto'), 'valueChange', false);
    expect(useCloudStore.getState().auto).toBe(false);
    fireEvent.press(screen.getByRole('button', { name: 'Delete my cloud data' }));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Delete backups' })));
    expect(screen.getByText('Cloud backups deleted')).toBeTruthy();
  });
});

describe('labels', () => {
  it('says when and how big', () => {
    const now = new Date(2026, 11, 16, 20).getTime();
    expect(backupWhen(now - 30_000, now)).toBe('just now');
    expect(backupWhen(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(backupWhen(new Date(2026, 11, 16, 9, 5).getTime(), now)).toBe('today 09:05');
    expect(backupWhen(new Date(2026, 11, 2, 9, 5).getTime(), now)).toBe('2 Dec 2026, 09:05');
    expect(sizeLabel(4000)).toBe('3 KB');
    expect(sizeLabel(3_000_000)).toBe('2.1 MB');
  });
});
