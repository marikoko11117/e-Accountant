/**
 * Resolves who is performing an action for audit trails.
 * Falls back to a generic label only when the profile cannot be found.
 */
import { firebaseAuth } from '../lib/firebase';

const LOCAL_PROFILES_KEY = 'e_accountant_local_accounts_v1';

export function getActorLabel(userId: string): string {
  const current = firebaseAuth.currentUser;
  if (current && current.uid === userId) {
    return current.displayName?.trim() || current.email || userId;
  }
  try {
    const raw = localStorage.getItem(LOCAL_PROFILES_KEY);
    if (raw) {
      const list = JSON.parse(raw) as Array<{ uid?: string; displayName?: string; email?: string }>;
      const match = Array.isArray(list) ? list.find((p) => p.uid === userId) : undefined;
      if (match) return match.displayName?.trim() || match.email || userId;
    }
  } catch {
    // ignore
  }
  return userId.startsWith('demo') ? 'Demo Tester' : userId;
}
