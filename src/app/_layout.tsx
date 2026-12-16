import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { DatabaseProvider } from '@/api/db';
import { useUserStore } from '@/store/useUserStore';
import { useAppBootstrap } from '@/hooks/useAppBootstrap';
import { useAutoLock } from '@/hooks/useAutoLock';
import { Colors } from '@/constants/theme';

export default function RootLayout() {
  const { ready, hasPin } = useAppBootstrap();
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
          backgroundColor: Colors.background,
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator size="large" color={Colors.accent.gold} />
      </View>
    );
  }

  return (
    <DatabaseProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
      </Stack>
    </DatabaseProvider>
  );
}
