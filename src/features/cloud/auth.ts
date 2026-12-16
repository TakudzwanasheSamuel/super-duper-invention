/** Sign-in for cloud backup: Google, or email and password. */
import { firebaseAuth, GOOGLE_WEB_CLIENT_ID, toCloudUser, CloudUser } from './firebase';

/* eslint-disable @typescript-eslint/no-require-imports */
const fa = () => require('firebase/auth');
const google = () => require('@react-native-google-signin/google-signin');
/* eslint-enable @typescript-eslint/no-require-imports */

let googleReady = false;

export function onCloudUser(cb: (u: CloudUser | null) => void): () => void {
  return fa().onAuthStateChanged(firebaseAuth(), (u: unknown) => cb(toCloudUser(u as never)));
}

/** Turn Firebase's error codes into something a person can act on. */
export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-email': "That email address doesn't look right.",
    'auth/missing-password': 'Enter your password.',
    'auth/weak-password': 'Use a password with at least 6 characters.',
    'auth/email-already-in-use': 'There is already an account with that email. Sign in instead.',
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'No account with that email. Create one instead.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/network-request-failed': 'No connection. Check your data or Wi-Fi.',
    'auth/requires-recent-login': 'For your safety, sign out and sign in again first.',
  };
  if (map[code]) return map[code];
  if (code === 'SIGN_IN_CANCELLED' || code === '-5' || code === '12501') return '';
  return e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.';
}

export async function signUpWithEmail(email: string, password: string) {
  const { user } = await fa().createUserWithEmailAndPassword(firebaseAuth(), email.trim(), password);
  await fa().sendEmailVerification(user);
  return toCloudUser(user);
}

export async function signInWithEmail(email: string, password: string) {
  const { user } = await fa().signInWithEmailAndPassword(firebaseAuth(), email.trim(), password);
  return toCloudUser(user);
}

export function sendPasswordReset(email: string) {
  return fa().sendPasswordResetEmail(firebaseAuth(), email.trim());
}

export async function resendVerification() {
  const u = firebaseAuth().currentUser;
  if (u) await fa().sendEmailVerification(u);
}

/** Re-check the account after the person taps the link in the verification email. */
export async function refreshUser(): Promise<CloudUser | null> {
  const u = firebaseAuth().currentUser;
  if (!u) return null;
  await u.reload();
  // A fresh token carries email_verified=true to the database rules.
  await u.getIdToken(true);
  return toCloudUser(firebaseAuth().currentUser);
}

/** Google sign-in on Android. Returns null if the person backs out. */
export async function signInWithGoogle(): Promise<CloudUser | null> {
  const { GoogleSignin, isSuccessResponse } = google();
  if (!googleReady) {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    googleReady = true;
  }
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const res = await GoogleSignin.signIn();
  if (!isSuccessResponse(res) || !res.data.idToken) return null;
  const credential = fa().GoogleAuthProvider.credential(res.data.idToken);
  const { user } = await fa().signInWithCredential(firebaseAuth(), credential);
  return toCloudUser(user);
}

export async function signOutCloud() {
  try {
    if (googleReady) await google().GoogleSignin.signOut();
  } catch {
    // not signed in with Google
  }
  await fa().signOut(firebaseAuth());
}

/** Remove the sign-in account itself (after its data has been deleted). */
export async function deleteCloudAccount() {
  const u = firebaseAuth().currentUser;
  if (u) await u.delete();
  await signOutCloud();
}
