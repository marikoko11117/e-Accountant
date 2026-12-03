import { IS_MOBILE_ONLY } from './mobileMode';

export const USER_STORAGE_PREFIXES = [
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
  'e_accountant_journal_meta_',
  'e_accountant_currency_',
  'e_accountant_fiscal_month_',
  'e_accountant_date_format_',
];

const BOOT_CLEANED_SESSION_KEY = 'e_accountant_demo_clean_boot_v1';

/**
 * Local-Only Mode applies strictly to offline mobile-only builds (Android APK).
 * Standard web sessions use Firebase Cloud Auth & Firestore unless in Demo Mode.
 */
export function isLocalOnlyMode(): boolean {
  return IS_MOBILE_ONLY;
}

/**
 * Checks the VITE_ENABLE_DEMO_MODE environment variable.
 * Demo mode is enabled strictly when VITE_ENABLE_DEMO_MODE === 'true'.
 */
export function isDemoModeEnabled(): boolean {
  return Boolean(import.meta.env && import.meta.env.VITE_ENABLE_DEMO_MODE === 'true');
}

/**
 * Explicitly clears Demo Tester sandbox keys in localStorage
 * while preserving user accounts and unrelated preferences.
 */
export function clearDemoMockDatabases(targetUid = 'demo-tester-01'): void {
  if (typeof window === 'undefined' || !window.localStorage) return;

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (
        key &&
        USER_STORAGE_PREFIXES.some(
          (prefix) => key === `${prefix}${targetUid}` || key.startsWith(`${prefix}demo`)
        )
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
 * Removes all localStorage keys belonging to a user (accounts, journal, books, meta,
 * preferences, demo user, and onboarding wizard state).
 */
export function clearAllUserLocalData(
  uid: string,
  options: { includeDemoAndWizard?: boolean } = { includeDemoAndWizard: true }
): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;

  let removed = 0;
  try {
    const keysToRemove = new Set<string>();
    for (const prefix of USER_STORAGE_PREFIXES) {
      keysToRemove.add(`${prefix}${uid}`);
    }
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (
        USER_STORAGE_PREFIXES.some((prefix) => key === `${prefix}${uid}`) ||
        key.startsWith(`e_accountant_panel_${uid}_`) ||
        key.startsWith(`e_accountant_notes_${uid}_`)
      ) {
        keysToRemove.add(key);
      }
    }

    keysToRemove.forEach((key) => {
      if (window.localStorage.getItem(key) !== null) {
        window.localStorage.removeItem(key);
        removed += 1;
      }
    });

    if (options.includeDemoAndWizard !== false) {
      const extraKeys = [
        'e_accountant_demo_user',
        'e_accountant_wizard_done',
        'e_accountant_tour_done_v1',
        'e_accountant_currency',
      ];
      for (const k of extraKeys) {
        if (window.localStorage.getItem(k) !== null) {
          window.localStorage.removeItem(k);
          removed += 1;
        }
      }
    }
  } catch (err) {
    console.warn('Unable to clear user localStorage keys:', err);
  }
  return removed;
}

/**
 * Runs on initial application load: when VITE_ENABLE_DEMO_MODE is 'true',
 * purges Demo Tester sandbox keys once per browser session boot.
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

export function buildLocalWorkspaceBackup(userId: string, userLabel: string): WorkspaceBackupBundle {
  const stores: Record<string, unknown> = {};
  if (typeof window !== 'undefined' && window.localStorage) {
    USER_STORAGE_PREFIXES.forEach((prefix) => {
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

export function restoreLocalWorkspaceBackup(
  userId: string,
  jsonText: string
): { restoredKeys: number } {
  const parsed = JSON.parse(jsonText) as Partial<WorkspaceBackupBundle>;
  if (!parsed || typeof parsed !== 'object' || !parsed.stores || typeof parsed.stores !== 'object') {
    throw new Error('Invalid backup file format. Expected an e-Accountant JSON backup.');
  }

  let restoredKeys = 0;
  for (const prefix of USER_STORAGE_PREFIXES) {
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
