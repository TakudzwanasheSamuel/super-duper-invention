import React from 'react';
import { Linking, Modal, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText, Button } from '@/components/ui';
import { PORTAL_URL } from '@/features/portal/portal';
import { usePortalStore } from '@/store/usePortalStore';
import { makeStyles, useTheme } from '@/theme';

/** Blocks the app when the owner has marked this version as too old. */
export function RequiredUpdate() {
  const styles = useStyles();
  const { colors } = useTheme();
  const update = usePortalStore(s => s.update);
  if (update.kind !== 'required') return null;
  const url = update.apkUrl ?? PORTAL_URL;

  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
      <View testID="required-update" style={styles.screen}>
        <Ionicons name="rocket-outline" size={56} color={colors.primary} />
        <AppText variant="title" align="center">
          Time to update
        </AppText>
        <AppText tone="muted" align="center">
          This version of myBudget is no longer supported. Install version {update.version} to carry on. Your data stays
          on your phone.
        </AppText>
        <Button label="Download update" icon="download-outline" fullWidth onPress={() => Linking.openURL(url)} />
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(t => ({
  screen: {
    flex: 1,
    backgroundColor: t.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: t.spacing.xl,
    gap: t.spacing.lg,
  },
}));
