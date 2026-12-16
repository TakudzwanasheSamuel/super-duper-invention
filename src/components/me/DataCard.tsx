import React, { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, useTheme } from '@/theme';
import { AppText, Button, Card, Sheet, useToast } from '@/components/ui';
import { Backup, restoreBackup } from '@/features/backup/backup';
import { lastBackupAt, pickBackup, shareBackup, shareCsv } from '@/features/backup/files';
import { hydrateAllStores } from '@/store/hydrate';
import { shortDate } from '@/utils/dates';

/** Me → Your data: back up, restore, export. */
export function DataCard() {
  const t = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const [last, setLast] = useState(lastBackupAt());
  const [busy, setBusy] = useState<'backup' | 'csv' | 'restore' | null>(null);
  const [pending, setPending] = useState<{ backup: Backup; counts: Record<string, number> } | null>(null);
  const stale = !last || Date.now() - last > 30 * 864e5;

  const run = async (kind: 'backup' | 'csv' | 'restore', fn: () => Promise<void>) => {
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      toast.show({ message: e instanceof Error ? e.message : 'Something went wrong', tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <View style={styles.body}>
        <View style={styles.head}>
          <AppText variant="heading" style={styles.flex}>
            Your data
          </AppText>
          <View style={[styles.badge, { backgroundColor: stale ? t.colors.dangerSoft : t.colors.successSoft }]}>
            <Ionicons name={stale ? 'warning-outline' : 'shield-checkmark-outline'} size={14} color={stale ? t.colors.danger : t.colors.success} />
            <AppText variant="caption" style={{ color: stale ? t.colors.danger : t.colors.success }} testID="backup-status">
              {last ? `Backed up ${shortDate(last)}` : 'Never backed up'}
            </AppText>
          </View>
        </View>
        <AppText variant="caption" tone="muted">
          Everything lives on this phone. Save a backup to Google Drive, email or WhatsApp so a lost phone doesn&apos;t mean lost history.
        </AppText>
        <Button
          label="Back up now"
          icon="cloud-upload-outline"
          loading={busy === 'backup'}
          onPress={() =>
            run('backup', async () => {
              await shareBackup();
              setLast(lastBackupAt());
              toast.show({ message: 'Backup ready. Save it somewhere safe' });
            })
          }
        />
        <View style={styles.row}>
          <Button
            label="Restore"
            icon="cloud-download-outline"
            variant="secondary"
            size="sm"
            loading={busy === 'restore'}
            onPress={() =>
              run('restore', async () => {
                const res = await pickBackup();
                if (!res) return;
                if (!res.ok) throw new Error(res.error);
                setPending({ backup: res.backup, counts: res.counts });
              })
            }
          />
          <Button
            label="Export CSV"
            icon="document-text-outline"
            variant="secondary"
            size="sm"
            loading={busy === 'csv'}
            onPress={() => run('csv', () => shareCsv())}
          />
        </View>
      </View>

      <Sheet
        visible={pending != null}
        title="Restore this backup?"
        subtitle={pending ? `Made ${shortDate(pending.backup.exportedAt)} ${new Date(pending.backup.exportedAt).getFullYear()}` : ''}
        onClose={() => setPending(null)}
        footer={
          <>
            <Button
              label="Replace my data"
              variant="danger"
              icon="refresh"
              fullWidth
              onPress={() => {
                if (!pending) return;
                try {
                  restoreBackup(pending.backup);
                  hydrateAllStores();
                  toast.show({ message: 'Backup restored' });
                } catch {
                  toast.show({ message: "Restore failed. Your data wasn't changed", tone: 'danger' });
                }
                setPending(null);
              }}
            />
            <Button label="Cancel" variant="ghost" fullWidth onPress={() => setPending(null)} />
          </>
        }
      >
        <AppText variant="body" tone="muted">
          This replaces everything on this phone with the backup: {pending?.counts.transactions ?? 0} transactions,{' '}
          {pending?.counts.wallets ?? 0} wallets, {pending?.counts.goals ?? 0} goals. Your PIN stays the same.
        </AppText>
      </Sheet>
    </Card>
  );
}

const useStyles = makeStyles(t => ({
  body: { gap: t.spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  flex: { flex: 1 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: t.radius.pill },
  row: { flexDirection: 'row', gap: t.spacing.sm },
}));
