import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { PinPad } from '@/components/auth/PinPad';
import { PIN_KEY } from '@/constants/auth';
import { useUserStore } from '@/store/useUserStore';

/** Create a PIN, then confirm it, so a typo can't lock you out. */
export default function PinSetupScreen() {
  const router = useRouter();
  const setUnlocked = useUserStore(s => s.setUnlocked);
  const [first, setFirst] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState(0);

  const complete = async (pin: string) => {
    if (first == null) {
      setFirst(pin);
      setValue('');
      setError(null);
      return;
    }
    if (pin !== first) {
      setFirst(null);
      setValue('');
      setError("PINs didn't match. Let's try again");
      setErrorKey(k => k + 1);
      return;
    }
    await SecureStore.setItemAsync(PIN_KEY, pin);
    setUnlocked(true);
    router.replace('/(tabs)');
  };

  return (
    <OnboardingLayout
      step={4}
      showLogo={false}
      title={first == null ? 'Create a PIN' : 'Confirm your PIN'}
      subtitle={first == null ? '4 digits to open myBudget.' : 'Enter the same 4 digits again.'}
    >
      <PinPad
        value={value}
        onChange={v => {
          setValue(v);
          if (v) setError(null);
        }}
        onComplete={complete}
        error={error}
        errorKey={errorKey}
      />
    </OnboardingLayout>
  );
}
