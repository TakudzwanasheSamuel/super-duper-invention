import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthAction, AuthActionApi, friendlyError } from '../AuthAction';

const api = (o: Partial<AuthActionApi> = {}): AuthActionApi => ({
  verifyResetCode: vi.fn().mockResolvedValue('me@x.com'),
  confirmReset: vi.fn().mockResolvedValue(undefined),
  applyCode: vi.fn().mockResolvedValue(undefined),
  checkCode: vi.fn().mockResolvedValue({ email: 'old@x.com' }),
  ...o,
});

it('explains an incomplete link', async () => {
  render(<AuthAction api={api()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent(/incomplete/);
});

it('rejects unknown modes', async () => {
  render(<AuthAction api={api()} mode="signIn" oobCode="c" />);
  expect(await screen.findByRole('alert')).toHaveTextContent(/not one we recognise/);
});

describe('password reset', () => {
  it('sets a new password', async () => {
    const a = api();
    render(<AuthAction api={a} mode="resetPassword" oobCode="code1" />);
    expect(await screen.findByText('For me@x.com')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('New password'), 'secret12');
    await userEvent.type(screen.getByLabelText('Type it again'), 'secret12');
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
    expect(a.confirmReset).toHaveBeenCalledWith('code1', 'secret12');
  });

  it('checks length and matching before sending', async () => {
    const a = api();
    render(<AuthAction api={a} mode="resetPassword" oobCode="c" />);
    await screen.findByText('For me@x.com');
    await userEvent.type(screen.getByLabelText('New password'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(screen.getByRole('alert')).toHaveTextContent('at least 6');
    await userEvent.type(screen.getByLabelText('New password'), 'defgh');
    await userEvent.type(screen.getByLabelText('Type it again'), 'other1');
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(screen.getByRole('alert')).toHaveTextContent("don't match");
    expect(a.confirmReset).not.toHaveBeenCalled();
  });

  it('shows an expired link', async () => {
    render(<AuthAction api={api({ verifyResetCode: vi.fn().mockRejectedValue({ code: 'auth/expired-action-code' }) })} mode="resetPassword" oobCode="c" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/expired/);
  });

  it('shows a server refusal on save', async () => {
    render(<AuthAction api={api({ confirmReset: vi.fn().mockRejectedValue({ code: 'auth/weak-password' }) })} mode="resetPassword" oobCode="c" />);
    await screen.findByText('For me@x.com');
    await userEvent.type(screen.getByLabelText('New password'), 'secret12');
    await userEvent.type(screen.getByLabelText('Type it again'), 'secret12');
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/stronger/);
  });
});

it('verifies an email', async () => {
  const a = api();
  render(<AuthAction api={a} mode="verifyEmail" oobCode="v1" />);
  expect(await screen.findByText(/Email verified/)).toBeInTheDocument();
  expect(a.applyCode).toHaveBeenCalledWith('v1');
});

it('restores an email', async () => {
  const a = api();
  render(<AuthAction api={a} mode="recoverEmail" oobCode="r1" />);
  await waitFor(() => expect(screen.getByText(/back to old@x.com/)).toBeInTheDocument());
});

it('friendlyError has a fallback', () => {
  expect(friendlyError(new Error('x'))).toMatch(/Something went wrong/);
  expect(friendlyError({ code: 'auth/invalid-action-code' })).toMatch(/already been used/);
  expect(friendlyError({ code: 'auth/network-request-failed' })).toMatch(/No connection/);
});
