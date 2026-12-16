import React from 'react';
import { Linking, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Button, IconButton } from '@/components/ui';
import { usePortalStore } from '@/store/usePortalStore';
import { makeStyles, useTheme } from '@/theme';

/** Home-screen notices from the portal: an announcement and/or a new version. */
export function PortalNotices() {
  const styles = useStyles();
  const { colors } = useTheme();
  const announcement = usePortalStore(s => s.announcement);
  const update = usePortalStore(s => s.update);
  const dismissAnnouncement = usePortalStore(s => s.dismissAnnouncement);
  const dismissUpdate = usePortalStore(s => s.dismissUpdate);

  if (!announcement && update.kind !== 'available') return null;
  const warn = announcement?.level === 'warning';

  return (
    <View style={styles.stack}>
      {announcement ? (
        <View testID="portal-announcement" style={[styles.card, warn ? styles.warn : styles.info]}>
          <Ionicons name={warn ? 'warning-outline' : 'megaphone-outline'} size={20} color={warn ? colors.warning : colors.info} />
          <AppText variant="body" style={styles.flex}>
            {announcement.text}
          </AppText>
          <IconButton icon="close" label="Dismiss notice" size={32} tone="ghost" onPress={dismissAnnouncement} />
        </View>
      ) : null}
      {update.kind === 'available' ? (
        <View testID="portal-update" style={[styles.card, styles.update]}>
          <Ionicons name="arrow-down-circle-outline" size={22} color={colors.primary} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Version {update.version} is out</AppText>
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {update.notes ?? 'Install it over this one. Your data stays.'}
            </AppText>
            <Button label="Download" size="sm" icon="download-outline" style={styles.btn} onPress={() => Linking.openURL(update.apkUrl)} />
          </View>
          <IconButton icon="close" label="Not now" size={32} tone="ghost" onPress={dismissUpdate} />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(t => ({
  stack: { gap: t.spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: t.spacing.md,
    padding: t.spacing.lg,
    borderRadius: t.radius.xl,
    borderWidth: 1,
  },
  info: { backgroundColor: t.colors.infoSoft, borderColor: t.colors.border },
  warn: { backgroundColor: t.colors.dangerSoft, borderColor: t.colors.border },
  update: { backgroundColor: t.colors.primarySoft, borderColor: t.colors.border },
  flex: { flex: 1, gap: 4 },
  btn: { alignSelf: 'flex-start', marginTop: t.spacing.sm },
}));
