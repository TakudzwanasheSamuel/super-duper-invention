import React from 'react';
import { useRouter } from 'expo-router';
import { QuickAddSheet } from '@/components/quick-add/QuickAddSheet';

/** Quick Add, presented as a transparent modal over whatever tab is open. */
export default function AddScreen() {
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return <QuickAddSheet onClose={close} />;
}
