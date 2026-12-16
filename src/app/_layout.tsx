import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DatabaseProvider } from '@/api/db';
import { useUserStore } from '@/store/useUserStore';
import { useAppBootstrap } from '@/hooks/useAppBootstrap';
import { useAutoLock } from '@/hooks/useAutoLock';
import { useAppFonts } from '@/hooks/useAppFonts';
import { ThemeProvider, useTheme } from '@/theme';
import { ToastProvider } from '@/components/ui';
import { RequiredUpdate } from '@/components/portal/RequiredUpdate';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <ToastProvider>
            <AppNavigator />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppNavigator() {
  const { ready: dataReady, hasPin } = useAppBootstrap();
  const fontsReady = useAppFonts();
  const ready = dataReady && fontsReady;
  const { colors } = useTheme();
  const isFirstLaunch = useUserStore(s => s.isFirstLaunch);
  const isUnlocked = useUserStore(s => s.isUnlocked);
  const router = useRouter();
  const segments = useSegments();

  const inAuthGroup = segments[0] === '(auth)';
  const needsPinUnlock = ready && !isFirstLaunch && hasPin && !isUnlocked;

  // Re-lock the app after PIN_LOCK_TIMEOUT_MS of background time. Only enabled
  // once the user has a PIN AND has finished onboarding; otherwise there's
  // nothing to lock against.
  useAutoLock(ready && !isFirstLaunch && hasPin);

  // Imperatively gate the initial route.
  //
  // Expo Router resolves the launch URL ("/") to (tabs)/index regardless of
  // which <Stack.Screen> children we register, so conditionally rendering the
  // groups is NOT enough to force onboarding — we have to redirect.
  //
  // - First launch  -> /(auth)/welcome
  // - Has PIN, locked -> /(auth)/pin-lock
  // The `inAuthGroup` guard prevents fighting navigation while the user is
  // already moving through the auth flow.
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  useEffect(() => {
    if (!ready) return;

    if (isFirstLaunch) {
      if (!inAuthGroup) router.replace('/(auth)/welcome');
      return;
    }

    if (needsPinUnlock && !inAuthGroup) {
      router.replace('/(auth)/pin-lock');
    }
  }, [ready, isFirstLaunch, needsPinUnlock, inAuthGroup, router]);

  // While we're deciding/redirecting, show the spinner instead of letting the
  // home screen flash for a frame.
  const redirecting =
    ready && !inAuthGroup && (isFirstLaunch || needsPinUnlock);

  if (!ready || redirecting) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.background,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <DatabaseProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen
          name="add"
          options={{
            presentation: 'transparentModal',
            animation: 'none',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
      </Stack>
      <RequiredUpdate />
    </DatabaseProvider>
  );
}
