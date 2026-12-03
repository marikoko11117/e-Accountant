const MOCK_STORAGE_PREFIXES = [
  'e_accountant_entities_',
  'e_accountant_books_',
  'e_accountant_coa_rules_',
  'e_accountant_page_layouts_',
  'e_accountant_accounts_',
  'e_accountant_journal_',
  'e_accountant_receipts_',
  'e_accountant_statement_',
  'e_accountant_recurring_',
  'e_accountant_period_locks_',
];

const BOOT_CLEANED_SESSION_KEY = 'e_accountant_demo_clean_boot_v1';

/**
 * Native Local-Only Mode flag: all user profiles, PINs, books, receipts,
 * and journal entries stay strictly on-device with zero cloud syncing.
 */
export function isLocalOnlyMode(): boolean {
  return true;
}

/**
 * Checks the VITE_ENABLE_DEMO_MODE environment variable.
 * Accepts boolean-like string 'true' (case-insensitive).
 */
export function isDemoModeEnabled(): boolean {
  const raw = import.meta.env.VITE_ENABLE_DEMO_MODE;
  return String(raw).toLowerCase() === 'true';
}

/**
 * Explicitly clears Demo Tester / transient sandbox state in localStorage
 * while preserving user-created local accounts and non-ledger preferences.
 */
export function clearDemoMockDatabases(targetUid = 'demo-tester-01'): void {
  if (typeof window === 'undefined' || !window.localStorage) return;

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (
        key &&
        MOCK_STORAGE_PREFIXES.some((prefix) => key === `${prefix}${targetUid}` || key.startsWith(`${prefix}demo`))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => window.localStorage.removeItem(key));
  } catch (err) {
    console.warn('Unable to clear local demo accounting databases:', err);
  }
}

/**
 * Runs on initial application load: when VITE_ENABLE_DEMO_MODE is true,
 * purges Demo Tester sandbox keys once per browser session boot
 * without touching saved local practitioner profiles.
 */
export function ensureCleanDemoBootState(): void {
  if (!isDemoModeEnabled()) return;
  if (typeof window === 'undefined') return;

  try {
    if (window.sessionStorage.getItem(BOOT_CLEANED_SESSION_KEY) === 'true') {
      return;
    }
    clearDemoMockDatabases();
    window.sessionStorage.setItem(BOOT_CLEANED_SESSION_KEY, 'true');
  } catch (err) {
    console.warn('Clean demo boot check failed:', err);
    clearDemoMockDatabases();
  }
}

export interface WorkspaceBackupBundle {
  version: number;
  exportedAt: string;
  userId: string;
  userLabel: string;
  stores: Record<string, unknown>;
}

/**
 * Exports all local-only bookkeeping stores for the specified UID as portable JSON.
 */
export function buildLocalWorkspaceBackup(userId: string, userLabel: string): WorkspaceBackupBundle {
  const stores: Record<string, unknown> = {};
  if (typeof window !== 'undefined' && window.localStorage) {
    MOCK_STORAGE_PREFIXES.forEach((prefix) => {
      const key = `${prefix}${userId}`;
      const raw = window.localStorage.getItem(key);
      if (raw) {
        try {
          stores[prefix] = JSON.parse(raw);
        } catch {
          stores[prefix] = raw;
        }
      }
    });
  }
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    userId,
    userLabel,
    stores,
  };
}

/**
 * Restores a JSON backup bundle cleanly into the active local practitioner's device storage.
 */
export function restoreLocalWorkspaceBackup(
  userId: string,
  jsonText: string
): { restoredKeys: number } {
  const parsed = JSON.parse(jsonText) as Partial<WorkspaceBackupBundle>;
  if (!parsed || typeof parsed !== 'object' || !parsed.stores || typeof parsed.stores !== 'object') {
    throw new Error('Invalid backup file format. Expected an e-Accountant JSON backup.');
  }

  let restoredKeys = 0;
  for (const prefix of MOCK_STORAGE_PREFIXES) {
    if (prefix in parsed.stores) {
      const val = parsed.stores[prefix];
      localStorage.setItem(
        `${prefix}${userId}`,
        typeof val === 'string' ? val : JSON.stringify(val)
      );
      restoredKeys += 1;
    }
  }

  if (restoredKeys === 0) {
    throw new Error('This backup file did not contain any matching ledger stores.');
  }
  return { restoredKeys };
}
