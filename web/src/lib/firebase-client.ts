'use client';
import { getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

// Identifies the Firebase project; not secret. Access is controlled by sign-in and rules.
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? 'AIzaSyCdEhr2-AQL5_364N4DT2TBOYdFVWspzq8',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? 'zimsave.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? 'zimsave',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '1:944895779513:web:48b1ffe0268a3ebf4f7168',
};

export function clientAuth() {
  const app = getApps()[0] ?? initializeApp(config);
  return getAuth(app);
}
