import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { Button, TextField } from '@/components/ui';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { useUserStore } from '@/store/useUserStore';
import { typed, upsertUser } from '@/features/onboarding';

const PROMPT = 'What should we call you?';

export default function WelcomeScreen() {
  const router = useRouter();
  const setUserName = useUserStore(s => s.setUserName);
  const [name, setName] = useState('');
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setProgress(p => (p >= PROMPT.length ? p : p + 1)), 55);
    return () => clearInterval(id);
  }, []);

  const next = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setUserName(trimmed);
    upsertUser({ userName: trimmed });
    router.push('/(auth)/currency');
  };

  return (
    <OnboardingLayout
      step={1}
      title="Mhoro! Welcome 👋"
      subtitle="Track every dollar and ZiG in seconds, and see where your money goes."
      footer={<Button label="Continue" size="lg" fullWidth disabled={!name.trim()} onPress={next} />}
    >
      <TextField
        label={typed(PROMPT, progress) || ' '}
        testID="name-input"
        accessibilityLabel={PROMPT}
        placeholder="Your first name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        autoComplete="name"
        returnKeyType="next"
        onSubmitEditing={next}
        maxLength={30}
      />
    </OnboardingLayout>
  );
}
