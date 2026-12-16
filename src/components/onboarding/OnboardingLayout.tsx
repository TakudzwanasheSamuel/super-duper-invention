import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from '@/components/ui';

export const ONBOARDING_STEPS = 4;

export function OnboardingLayout({
  step,
  title,
  subtitle,
  children,
  footer,
  showLogo = true,
}: {
  step?: number;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  showLogo?: boolean;
}) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style={t.isDark ? 'light' : 'dark'} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step ? (
            <View style={styles.steps} accessibilityLabel={`Step ${step} of ${ONBOARDING_STEPS}`}>
              {Array.from({ length: ONBOARDING_STEPS }, (_, i) => (
                <View key={i} style={[styles.step, i < step && { backgroundColor: t.colors.primary }]} />
              ))}
            </View>
          ) : null}
          {showLogo ? (
            <Animated.View entering={FadeInDown.springify().damping(18)} style={styles.logoWrap}>
              <View style={styles.glow} />
              <Image source={require('../../../assets/images/logo.png')} style={styles.logo} contentFit="contain" />
            </Animated.View>
          ) : null}
          <Animated.View entering={FadeInDown.delay(80).springify().damping(18)} style={styles.text}>
            <AppText variant="display" align="center" accessibilityRole="header">
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="body" tone="muted" align="center">
                {subtitle}
              </AppText>
            ) : null}
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(160).springify().damping(18)} style={styles.body}>
            {children}
          </Animated.View>
        </ScrollView>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles(t => ({
  safe: { flex: 1, backgroundColor: t.colors.background },
  flex: { flex: 1 },
  content: { flexGrow: 1, padding: t.spacing.xxl, gap: t.spacing.xl, justifyContent: 'center' },
  steps: { flexDirection: 'row', gap: 6, alignSelf: 'center' },
  step: { width: 28, height: 4, borderRadius: 2, backgroundColor: t.colors.border },
  logoWrap: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  glow: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: t.colors.primary,
    opacity: t.isDark ? 0.18 : 0.12,
  },
  logo: { width: 112, height: 112 },
  text: { gap: t.spacing.sm },
  body: { gap: t.spacing.md },
  footer: { padding: t.spacing.xxl, paddingTop: 0 },
}));
