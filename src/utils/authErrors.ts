import type { TranslationKey } from '../locales/translations';

export function extractFirebaseAuthCode(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const maybeCode = (error as { code?: unknown }).code;
  if (typeof maybeCode === 'string' && maybeCode.startsWith('auth/')) {
    return maybeCode;
  }
  const message = (error as { message?: unknown }).message;
  if (typeof message === 'string') {
    const match = /\((auth\/[a-z0-9-]+)\)/i.exec(message);
    if (match?.[1]) return match[1].toLowerCase();
  }
  return null;
}

export function mapAuthErrorToTranslationKey(error: unknown): TranslationKey | null {
  const code = extractFirebaseAuthCode(error);
  if (!code) return null;

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'auth.errInvalidCredential';
    case 'auth/invalid-email':
      return 'auth.errInvalidEmail';
    case 'auth/email-already-in-use':
      return 'auth.errEmailInUse';
    case 'auth/weak-password':
      return 'auth.errWeakPassword';
    case 'auth/too-many-requests':
      return 'auth.errTooManyRequests';
    case 'auth/network-request-failed':
      return 'auth.errNetwork';
    case 'auth/requires-recent-login':
      return 'auth.errRequiresRecentLogin';
    case 'auth/user-disabled':
      return 'auth.errUserDisabled';
    case 'auth/popup-closed-by-user':
      return 'auth.errPopupClosed';
    default:
      return 'auth.errGeneric';
  }
}

export function formatAuthError(
  error: unknown,
  t: (key: TranslationKey) => string
): string {
  const key = mapAuthErrorToTranslationKey(error);
  if (key) return t(key);
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return t('auth.errGeneric');
}
