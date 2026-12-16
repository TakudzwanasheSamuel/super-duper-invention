import React, { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AppText, Button, Card, SegmentedControl, Sheet, TextField, useToast } from '@/components/ui';
import { useCloudStore } from '@/store/useCloudStore';
import type { CloudBackupInfo } from '@/features/cloud/backups';
import { MIN_PASSPHRASE, passphraseProblem } from '@/features/cloud/crypto';
import { shortDate, timeOfDay } from '@/utils/dates';

/* eslint-disable @typescript-eslint/no-require-imports */
const auth = () => require('@/features/cloud/auth') as typeof import('@/features/cloud/auth');
/* eslint-enable @typescript-eslint/no-require-imports */

export function backupWhen(ts: number, now = Date.now()) {
  const mins = Math.floor((now - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const sameDay = new Date(ts).toDateString() === new Date(now).toDateString();
  if (sameDay) return `today ${timeOfDay(ts)}`;
  return `${shortDate(ts)} ${new Date(ts).getFullYear()}, ${timeOfDay(ts)}`;
}

export const sizeLabel = (chars: number) => {
  const kb = (chars * 3) / 4 / 1024; // base64 → bytes
  return kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(1)} MB`;
};

/** Me → Cloud backup: sign in, set a passphrase, back up and restore. */
export function CloudBackupCard() {
  const styles = useStyles();
  const t = useTheme();
  const toast = useToast();
  const s = useCloudStore();
  const [emailOpen, setEmailOpen] = useState(false);
  const [passOpen, setPassOpen] = useState(false);
  const [restoring, setRestoring] = useState<CloudBackupInfo | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    void useCloudStore.getState().init();
  }, []);

  useEffect(() => {
    if (s.error) toast.show({ message: s.error, tone: 'danger' });
  }, [s.error, toast]);

  const google = async () => {
    setGoogleBusy(true);
    try {
      const u = await auth().signInWithGoogle();
      if (u) s.setUser(u);
    } catch (e) {
      const m = auth().authMessage(e);
      if (m) toast.show({ message: m, tone: 'danger' });
    } finally {
      setGoogleBusy(false);
    }
  };

  let body: React.ReactNode;
  if (!s.user) {
    body = (
      <>
        <AppText variant="caption" tone="muted">
          Keep an encrypted copy of your data in the cloud. Lose your phone, sign in on the new one, and everything comes back.
        </AppText>
        <Button label="Continue with Google" icon="logo-google" loading={googleBusy} onPress={google} />
        <Button label="Use email instead" icon="mail-outline" variant="secondary" onPress={() => setEmailOpen(true)} />
      </>
    );
  } else if (!s.user.verified) {
    body = (
      <>
        <AppText variant="body" testID="cloud-verify">
          We sent a link to <AppText variant="bodyStrong">{s.user.email}</AppText>. Tap it, then come back here.
        </AppText>
        <Button label="I've verified my email" icon="checkmark-circle-outline" loading={s.busy === 'list'} onPress={() => void s.refreshUser()} />
        <View style={styles.row}>
          <Button
            label="Resend email"
            variant="secondary"
            size="sm"
            onPress={() =>
              void auth()
                .resendVerification()
                .then(() => toast.show({ message: 'Verification email sent' }))
                .catch(e => toast.show({ message: auth().authMessage(e), tone: 'danger' }))
            }
          />
          <Button label="Sign out" variant="ghost" size="sm" onPress={() => void s.signOut()} />
        </View>
      </>
    );
  } else if (!s.unlocked) {
    const existing = s.backups.length > 0;
    body = (
      <>
        <AppText variant="caption" tone="muted" testID="cloud-locked">
          {existing
            ? `You have ${s.backups.length} backup${s.backups.length === 1 ? '' : 's'} in the cloud. Enter your backup passphrase to use them on this phone.`
            : 'Choose a backup passphrase. Your data is locked with it before it leaves this phone, so only you can read it.'}
        </AppText>
        <Button
          label={existing ? 'Enter passphrase' : 'Set passphrase'}
          icon="key-outline"
          loading={s.busy === 'list'}
          onPress={() => setPassOpen(true)}
        />
        <SignedInAs email={s.user.email} onSignOut={() => void s.signOut()} />
      </>
    );
  } else {
    body = (
      <>
        <Button
          label="Back up now"
          icon="cloud-upload-outline"
          loading={s.busy === 'backup'}
          disabled={!!s.busy && s.busy !== 'backup'}
          onPress={async () => {
            const made = await s.backupNow();
            if (made) toast.show({ message: 'Backed up to the cloud' });
          }}
        />
        <View style={styles.autoRow}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Back up every day</AppText>
            <AppText variant="caption" tone="muted">
              When you open the app, if the last backup is a day old
            </AppText>
          </View>
          <Switch
            testID="cloud-auto"
            accessibilityLabel="Back up every day"
            value={s.auto}
            onValueChange={s.setAuto}
            trackColor={{ false: t.colors.borderStrong, true: t.colors.primary }}
          />
        </View>
        {s.backups.length ? (
          <View style={styles.list}>
            <AppText variant="caption" tone="muted">
              Backups (newest first)
            </AppText>
            {s.backups.map(b => (
              <View key={b.id} style={styles.backup} testID={`cloud-backup-${b.id}`}>
                <View style={styles.flex}>
                  <AppText variant="body">{backupWhen(b.createdAt)}</AppText>
                  <AppText variant="caption" tone="muted">
                    {b.transactions} transactions · {sizeLabel(b.bytes)}
                  </AppText>
                </View>
                <Button label="Restore" size="sm" variant="ghost" onPress={() => setRestoring(b)} />
              </View>
            ))}
          </View>
        ) : null}
        <SignedInAs email={s.user.email} onSignOut={() => void s.signOut()} />
        <Pressable accessibilityRole="button" onPress={() => setDeleting(true)} hitSlop={8}>
          <AppText variant="caption" tone="danger">
            Delete my cloud data
          </AppText>
        </Pressable>
      </>
    );
  }

  const last = s.lastBackupAt;
  return (
    <Card>
      <View style={styles.body}>
        <View style={styles.head}>
          <Ionicons name="cloud-outline" size={20} color={t.colors.primary} />
          <AppText variant="heading" style={styles.flex}>
            Cloud backup
          </AppText>
          {s.user?.verified && s.unlocked ? (
            <AppText variant="caption" tone={last ? 'success' : 'muted'} testID="cloud-status">
              {last ? `Backed up ${backupWhen(last)}` : 'No backup yet'}
            </AppText>
          ) : null}
        </View>
        {body}
      </View>

      <EmailAuthSheet visible={emailOpen} onClose={() => setEmailOpen(false)} />
      <PassphraseSheet
        visible={passOpen}
        mode={s.backups.length ? 'unlock' : 'create'}
        onClose={() => setPassOpen(false)}
        onDone={() => {
          setPassOpen(false);
          toast.show({ message: 'Passphrase saved on this phone' });
          void s.backupNow();
        }}
      />
      <Sheet
        visible={restoring != null}
        title="Restore this backup?"
        subtitle={restoring ? `From ${backupWhen(restoring.createdAt)}` : ''}
        onClose={() => setRestoring(null)}
        footer={
          <>
            <Button
              label="Replace my data"
              variant="danger"
              icon="refresh"
              fullWidth
              loading={s.busy === 'restore'}
              onPress={async () => {
                if (!restoring) return;
                const counts = await s.restore(restoring);
                setRestoring(null);
                if (counts) toast.show({ message: `Restored ${counts.transactions ?? 0} transactions` });
              }}
            />
            <Button label="Cancel" variant="ghost" fullWidth onPress={() => setRestoring(null)} />
          </>
        }
      >
        <AppText variant="body" tone="muted">
          Everything on this phone is replaced with this backup ({restoring?.transactions ?? 0} transactions). If anything
          goes wrong, your data stays as it is.
        </AppText>
      </Sheet>
      <DeleteSheet visible={deleting} onClose={() => setDeleting(false)} />
    </Card>
  );
}

function SignedInAs({ email, onSignOut }: { email: string | null; onSignOut: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <AppText variant="caption" tone="muted" style={styles.flex} numberOfLines={1}>
        Signed in as {email ?? 'your Google account'}
      </AppText>
      <Button label="Sign out" variant="ghost" size="sm" onPress={onSignOut} />
    </View>
  );
}

function EmailAuthSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const setUser = useCloudStore(s => s.setUser);
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const close = () => {
    setPassword('');
    setError(undefined);
    onClose();
  };

  const submit = async () => {
    if (!email.trim()) return setError('Enter your email');
    if (!password) return setError('Enter your password');
    setBusy(true);
    setError(undefined);
    try {
      const u = mode === 'up' ? await auth().signUpWithEmail(email, password) : await auth().signInWithEmail(email, password);
      setUser(u);
      if (mode === 'up') toast.show({ message: 'Account created. Check your email to verify it' });
      close();
    } catch (e) {
      setError(auth().authMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      title={mode === 'up' ? 'Create an account' : 'Sign in with email'}
      onClose={close}
      footer={<Button label={mode === 'up' ? 'Create account' : 'Sign in'} size="lg" fullWidth loading={busy} onPress={submit} />}
    >
      <SegmentedControl
        segments={[
          { value: 'in', label: 'Sign in' },
          { value: 'up', label: 'New account' },
        ]}
        value={mode}
        onChange={m => (setMode(m), setError(undefined))}
      />
      <TextField
        label="Email"
        placeholder="you@example.com"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <TextField
        label="Password"
        placeholder={mode === 'up' ? 'At least 6 characters' : 'Your password'}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
      />
      {mode === 'in' ? (
        <Button
          label="Forgot password?"
          variant="ghost"
          size="sm"
          onPress={async () => {
            if (!email.trim()) return setError('Enter your email first');
            try {
              await auth().sendPasswordReset(email);
              toast.show({ message: 'Password reset email sent' });
            } catch (e) {
              setError(auth().authMessage(e));
            }
          }}
        />
      ) : null}
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </Sheet>
  );
}

function PassphraseSheet({
  visible,
  mode,
  onClose,
  onDone,
}: {
  visible: boolean;
  mode: 'create' | 'unlock';
  onClose: () => void;
  onDone: () => void;
}) {
  const unlock = useCloudStore(s => s.unlock);
  const busy = useCloudStore(s => s.busy === 'unlock');
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();

  const close = () => {
    setPass('');
    setConfirm('');
    setError(undefined);
    onClose();
  };

  const submit = async () => {
    const problem = passphraseProblem(pass, mode === 'create' ? confirm : undefined);
    if (problem) return setError(problem);
    setError(undefined);
    const ok = await unlock(pass);
    if (!ok) return setError(useCloudStore.getState().error ?? 'That passphrase did not work');
    setPass('');
    setConfirm('');
    onDone();
  };

  return (
    <Sheet
      visible={visible}
      title={mode === 'create' ? 'Choose a backup passphrase' : 'Enter your backup passphrase'}
      onClose={close}
      footer={
        <Button
          label={mode === 'create' ? 'Save and back up' : 'Unlock backups'}
          size="lg"
          fullWidth
          loading={busy}
          onPress={submit}
        />
      }
    >
      <AppText variant="body" tone="muted">
        {mode === 'create'
          ? `At least ${MIN_PASSPHRASE} characters. Write it down somewhere safe: if you forget it, nobody can open your backups, not even us.`
          : 'The passphrase you chose when you first turned on cloud backup.'}
      </AppText>
      <TextField
        label="Passphrase"
        placeholder="e.g. a short sentence only you know"
        value={pass}
        onChangeText={setPass}
        secureTextEntry
        autoCapitalize="none"
      />
      {mode === 'create' ? (
        <TextField label="Type it again" value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" />
      ) : null}
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </Sheet>
  );
}

function DeleteSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const remove = useCloudStore(s => s.deleteCloudData);
  const busy = useCloudStore(s => s.busy === 'delete');
  const go = async (alsoAccount: boolean) => {
    const ok = await remove(alsoAccount);
    onClose();
    if (ok) toast.show({ message: alsoAccount ? 'Cloud data and account deleted' : 'Cloud backups deleted', tone: 'info' });
  };
  return (
    <Sheet
      visible={visible}
      title="Delete your cloud data?"
      onClose={onClose}
      footer={
        <>
          <Button label="Delete backups" variant="danger" fullWidth loading={busy} onPress={() => go(false)} />
          <Button label="Delete backups and account" variant="secondary" fullWidth disabled={busy} onPress={() => go(true)} />
          <Button label="Cancel" variant="ghost" fullWidth onPress={onClose} />
        </>
      }
    >
      <AppText variant="body" tone="muted">
        This removes every backup stored in the cloud. The data on this phone stays as it is. It can&apos;t be undone.
      </AppText>
    </Sheet>
  );
}

const useStyles = makeStyles(t => ({
  body: { gap: t.spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  list: { gap: t.spacing.sm },
  backup: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
}));
