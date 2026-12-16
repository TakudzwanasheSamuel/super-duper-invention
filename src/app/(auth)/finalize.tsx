import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from '@/components/ui';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { useFirstLaunch } from '@/hooks/useFirstLaunch';
import { useUserStore } from '@/store/useUserStore';

export const FINALIZE_DELAY_MS = 1600;

export default function FinalizeScreen() {
  const t = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { finalizeOnboarding } = useFirstLaunch();
  const name = useUserStore(s => s.userName);

  useEffect(() => {
    finalizeOnboarding();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const id = setTimeout(() => router.replace('/(auth)/pin-setup'), FINALIZE_DELAY_MS);
    return () => clearTimeout(id);
    // Run once on entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <OnboardingLayout step={3} showLogo={false} title={`You're all set${name && name !== 'Guest' ? `, ${name}` : ''}!`} subtitle="One last thing: a PIN to keep your money private.">
      <Animated.View entering={ZoomIn.springify().damping(12)} style={styles.badge}>
        <View style={[styles.circle, { backgroundColor: t.colors.successSoft }]}>
          <Ionicons name="checkmark" size={56} color={t.colors.success} />
        </View>
      </Animated.View>
      <AppText variant="caption" tone="faint" align="center">
        Setting things up…
      </AppText>
    </OnboardingLayout>
  );
}

const useStyles = makeStyles(() => ({
  badge: { alignSelf: 'center' },
  circle: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
}));
