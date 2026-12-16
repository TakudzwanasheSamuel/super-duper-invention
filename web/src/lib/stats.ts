export type UserRow = {
  uid: string;
  email: string | null;
  provider: 'google' | 'password' | 'other';
  verified: boolean;
  disabled: boolean;
  createdAt: number | null;
  lastSignInAt: number | null;
  lastBackupAt: number | null;
  backups: number;
  bytes: number;
};

const DAY = 864e5;

export function summarize(users: UserRow[], devices: number, now = Date.now()) {
  const active = (t: number | null, days: number) => t != null && now - t <= days * DAY;
  return {
    users: users.length,
    verified: users.filter(u => u.verified).length,
    disabled: users.filter(u => u.disabled).length,
    google: users.filter(u => u.provider === 'google').length,
    newThisWeek: users.filter(u => active(u.createdAt, 7)).length,
    activeThisMonth: users.filter(u => active(u.lastSignInAt, 30) || active(u.lastBackupAt, 30)).length,
    backedUpThisWeek: users.filter(u => active(u.lastBackupAt, 7)).length,
    backups: users.reduce((s, u) => s + u.backups, 0),
    storageBytes: users.reduce((s, u) => s + u.bytes, 0),
    devices,
  };
}
