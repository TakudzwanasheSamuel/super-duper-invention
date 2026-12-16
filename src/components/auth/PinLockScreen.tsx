import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { PIN_KEY } from '@/constants/auth';
import { useUserStore } from '@/store/useUserStore';
import { PinPad } from './PinPad';

export default function PinLockScreen() {
  const router = useRouter();
  const setUnlocked = useUserStore(s => s.setUnlocked);
  const name = useUserStore(s => s.userName);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [canBiometric, setCanBiometric] = useState(false);

  const unlock = useCallback(() => {
    setUnlocked(true);
    router.replace('/(tabs)');
  }, [router, setUnlocked]);

  const biometric = useCallback(async () => {
    try {
      if (!(await LocalAuthentication.hasHardwareAsync())) return;
      if (!(await LocalAuthentication.isEnrolledAsync())) return;
      setCanBiometric(true);
      const result = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock myBudget' });
      if (result.success) unlock();
    } catch {
      // Biometrics are a convenience; the PIN always works.
    }
  }, [unlock]);

  useEffect(() => {
    biometric();
  }, [biometric]);

  const verify = async (pin: string) => {
    const stored = await SecureStore.getItemAsync(PIN_KEY);
    if (!stored) {
      // No PIN stored (e.g. cleared keychain): accept this as the new PIN.
      await SecureStore.setItemAsync(PIN_KEY, pin);
      return unlock();
    }
    if (pin === stored) return unlock();
    const n = attempts + 1;
    setAttempts(n);
    setValue('');
    setError(n >= 3 ? `Wrong PIN (${n} tries). Take a breath and try again` : 'Wrong PIN');
    setErrorKey(k => k + 1);
  };

  return (
    <OnboardingLayout
      title={`Welcome back${name && name !== 'Guest' ? `, ${name}` : ''}`}
      subtitle="Enter your PIN to continue"
    >
      <PinPad
        value={value}
        onChange={v => {
          setValue(v);
          if (v) setError(null);
        }}
        onComplete={verify}
        error={error}
        errorKey={errorKey}
        biometric={canBiometric ? { label: 'Use fingerprint or face', onPress: biometric } : null}
      />
    </OnboardingLayout>
  );
}
