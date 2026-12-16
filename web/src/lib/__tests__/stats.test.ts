import { summarize, UserRow } from '../stats';

const DAY = 864e5;
const NOW = 100 * DAY;
const user = (o: Partial<UserRow>): UserRow => ({
  uid: 'u', email: 'a@b.c', provider: 'password', verified: true, disabled: false,
  createdAt: 0, lastSignInAt: 0, lastBackupAt: null, backups: 0, bytes: 0, ...o,
});

it('summarizes users, activity and storage', () => {
  const s = summarize(
    [
      user({ provider: 'google', createdAt: NOW - 2 * DAY, lastSignInAt: NOW - DAY, lastBackupAt: NOW - DAY, backups: 3, bytes: 300 }),
      user({ verified: false, lastBackupAt: NOW - 20 * DAY, backups: 1, bytes: 100 }),
      user({ disabled: true }),
    ],
    4,
    NOW,
  );
  expect(s).toEqual({
    users: 3, verified: 2, disabled: 1, google: 1, newThisWeek: 1, activeThisMonth: 2,
    backedUpThisWeek: 1, backups: 4, storageBytes: 400, devices: 4,
  });
});

it('handles nobody', () => {
  expect(summarize([], 0, NOW).users).toBe(0);
});
