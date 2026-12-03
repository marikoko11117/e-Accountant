import type { TranslationKey } from '../locales/translations';

export function formatAuthError(
  error: unknown,
  t: (key: TranslationKey) => string
): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return t('auth.errGeneric');
}
