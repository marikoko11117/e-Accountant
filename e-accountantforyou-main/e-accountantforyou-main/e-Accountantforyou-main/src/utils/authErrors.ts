import type { TranslationKey } from '../locales/translations';

const FIREBASE_ERROR_MESSAGES: Record<string, string> = {
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/missing-email': 'Enter your email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/user-not-found': 'Email or password is incorrect',
  'auth/wrong-password': 'Email or password is incorrect',
  'auth/invalid-credential': 'Email or password is incorrect',
  'auth/invalid-login-credentials': 'Email or password is incorrect',
  'auth/email-already-in-use': 'User already exists. Please sign in',
  'auth/weak-password': 'Password is too weak. Use at least 10 characters.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/network-request-failed': 'Network error. Check your internet connection and try again.',
  'auth/operation-not-allowed':
    'Email/password sign-in is not enabled for this project yet. Enable it in the Firebase console.',
  'auth/unauthorized-domain':
    'This website address is not authorized in Firebase yet. Add it under Authentication → Settings → Authorized domains.',
  'auth/popup-blocked': 'The sign-in window was blocked. Allow pop-ups for this site and try again.',
  'auth/account-exists-with-different-credential':
    'An account already exists with this email. Sign in with your email and password instead.',
  'auth/requires-recent-login': 'Please sign in again to continue.',
};

export function formatAuthError(
  error: unknown,
  t: (key: TranslationKey) => string
): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  if (code && FIREBASE_ERROR_MESSAGES[code]) {
    return FIREBASE_ERROR_MESSAGES[code];
  }
  if (error instanceof Error && error.message.trim() && !error.message.startsWith('Firebase:')) {
    return error.message;
  }
  return t('auth.errGeneric');
}
