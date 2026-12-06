import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Account } from '../types/account';
import { AuditStampStatus, JournalEntry } from '../types/journal';
import {
  BalanceRepairChange,
  getAccounts,
  repairBalances as repairBalancesService,
  seedSimpleAccounts,
  seedStandardAccounts,
} from '../services/accountService';
import {
  CreateJournalEntryInput,
  JournalStatsSummary,
  computeJournalStats,
  correctJournalEntry,
  createJournalEntry,
  getJournalEntries,
  updateEntryAuditStatus,
  updateJournalEntryMeta,
  voidJournalEntry,
} from '../services/journalService';
import { subscribeToCollection } from '../services/firestoreService';
import { hydratePeriodLocksFromCloud } from '../services/closingService';
import { SEARCH_DATA_CHANGED_EVENT } from './useSearchIndex';

export type SyncMode = 'demo' | 'local' | 'cloud';
/** Fine-grained status for the sync indicator UI */
export type SyncStatus = 'demo' | 'offline' | 'syncing' | 'synced' | 'local';

export interface BooksDataContextValue {
  accounts: Account[];
  entries: JournalEntry[];
  stats: JournalStatsSummary;
  loading: boolean;
  error: string | null;
  syncMode: SyncMode;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  refresh: () => Promise<void>;
  createEntry: (data: CreateJournalEntryInput) => Promise<JournalEntry>;
  updateEntryMeta: (
    entryId: string,
    updates: { description: string; notes?: string }
  ) => Promise<JournalEntry>;
  correctEntry: (entryId: string, newData: CreateJournalEntryInput) => Promise<JournalEntry>;
  voidEntry: (entryId: string, reason: string) => Promise<void>;
  updateAuditStatus: (entryId: string, auditStatus: AuditStampStatus) => Promise<JournalEntry | null>;
  seedAccounts: (preset?: 'simple' | 'standard') => Promise<Account[]>;
  repairAccountBalances: () => Promise<BalanceRepairChange[]>;
}

const BooksDataContext = createContext<BooksDataContextValue | undefined>(undefined);

function parseReadableError(err: unknown): string {
  if (!(err instanceof Error)) return 'Failed to load bookkeeping data.';
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return err.message || 'Failed to load bookkeeping data.';
}

function writeLocalJournal(userId: string, entries: JournalEntry[]) {
  try {
    localStorage.setItem(`e_accountant_journal_${userId}`, JSON.stringify(entries));
  } catch {
    // ignore quota / private mode
  }
}

function writeLocalAccounts(userId: string, accounts: Account[]) {
  try {
    localStorage.setItem(`e_accountant_accounts_${userId}`, JSON.stringify(accounts));
  } catch {
    // ignore
  }
}

export const BooksDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isDemo } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [cloudActive, setCloudActive] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncing, setSyncing] = useState(false);

  const inFlightRef = useRef<Promise<void> | null>(null);
  const activeScopeRef = useRef<string>('');
  const applyingRemoteRef = useRef(false);

  const syncMode: SyncMode = isDemo ? 'demo' : cloudActive ? 'cloud' : 'local';

  const syncStatus: SyncStatus = isDemo
    ? 'demo'
    : !isOnline
      ? 'offline'
      : syncing
        ? 'syncing'
        : cloudActive
          ? 'synced'
          : 'local';

  const loadData = useCallback(async () => {
    if (!user) {
      setAccounts([]);
      setEntries([]);
      setError(null);
      setLoading(false);
      setCloudActive(false);
      return;
    }

    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    const requestScope = `${user.uid}:${isDemo ? 'demo' : 'live'}`;
    setLoading((prev) => (accounts.length === 0 && entries.length === 0 ? true : prev));
    setError(null);

    const run = (async () => {
      try {
        const [accList, entryList] = await Promise.all([
          getAccounts(user.uid, isDemo),
          getJournalEntries(user.uid, isDemo),
        ]);
        if (activeScopeRef.current === requestScope) {
          setAccounts(accList);
          setEntries(entryList);
          setError(null);
        }
      } catch (err) {
        if (activeScopeRef.current === requestScope) {
          setError(parseReadableError(err));
        }
      } finally {
        if (activeScopeRef.current === requestScope) {
          setLoading(false);
        }
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = run;
    return run;
  }, [user, isDemo, accounts.length, entries.length]);

  // Initial load on user / demo change
  useEffect(() => {
    const scope = user ? `${user.uid}:${isDemo ? 'demo' : 'live'}` : '';
    activeScopeRef.current = scope;
    inFlightRef.current = null;
    if (!user) {
      setAccounts([]);
      setEntries([]);
      setError(null);
      setLoading(false);
      setCloudActive(false);
      return;
    }
    setLoading(true);
    void loadData();
  }, [user?.uid, isDemo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Browser online / offline
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // Live Firestore listeners when signed in (non-demo)
  useEffect(() => {
    if (!user || isDemo) {
      setCloudActive(false);
      setLastSyncedAt(null);
      return;
    }

    // Seed period locks from cloud once per login
    void hydratePeriodLocksFromCloud(user.uid);

    const unsubs: Array<() => void> = [];
    let entriesReady = false;
    let accountsReady = false;

    const markCloud = () => {
      if (entriesReady || accountsReady) setCloudActive(true);
    };

    const entriesUnsub = subscribeToCollection<JournalEntry>(user.uid, 'entries', (payload) => {
      if (payload.hasPendingWrites) return;
      applyingRemoteRef.current = true;
      entriesReady = true;
      markCloud();

      // Prefer full snapshot for consistency across devices
      const next = [...payload.docs].sort((a, b) => {
        const dateA = typeof a.entryDate === 'string' ? a.entryDate : '';
        const dateB = typeof b.entryDate === 'string' ? b.entryDate : '';
        return dateB.localeCompare(dateA);
      });
      setEntries(next);
      writeLocalJournal(user.uid, next);
      setCloudActive(true);
      setLastSyncedAt(new Date().toISOString());
      setSyncing(false);
      applyingRemoteRef.current = false;
    });
    if (entriesUnsub) unsubs.push(entriesUnsub);

    const accountsUnsub = subscribeToCollection<Account>(user.uid, 'accounts', (payload) => {
      if (payload.hasPendingWrites) return;
      applyingRemoteRef.current = true;
      accountsReady = true;
      markCloud();

      const next = [...payload.docs].sort((a, b) =>
        String(a.code || '').localeCompare(String(b.code || ''), undefined, { numeric: true })
      );
      setAccounts(next);
      writeLocalAccounts(user.uid, next);
      setCloudActive(true);
      setLastSyncedAt(new Date().toISOString());
      setSyncing(false);
      applyingRemoteRef.current = false;
    });
    if (accountsUnsub) unsubs.push(accountsUnsub);

    const touchSync = () => {
      setCloudActive(true);
      setLastSyncedAt(new Date().toISOString());
      setSyncing(false);
    };

    const wireLocalCollection = (
      collectionName: string,
      storageKey: string,
      eventName?: string
    ) => {
      const unsub = subscribeToCollection<{ id?: string }>(user.uid, collectionName, (payload) => {
        if (payload.hasPendingWrites) {
          setSyncing(true);
          return;
        }
        try {
          localStorage.setItem(storageKey, JSON.stringify(payload.docs));
        } catch { /* ignore */ }
        touchSync();
        if (eventName && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(eventName));
        }
      });
      if (unsub) unsubs.push(unsub);
    };

    wireLocalCollection('books', `e_accountant_books_${user.uid}`, 'e_accountant_books_changed');
    wireLocalCollection('entities', `e_accountant_entities_${user.uid}`, 'e_accountant_books_changed');
    wireLocalCollection('receipts', `e_accountant_receipts_${user.uid}`, 'e_accountant_receipts_changed');
    wireLocalCollection('recurring', `e_accountant_recurring_${user.uid}`, 'e_accountant_recurring_changed');
    wireLocalCollection('periodLocks', `e_accountant_period_locks_${user.uid}`, 'e_accountant_locks_changed');
    wireLocalCollection('coaRules', `e_accountant_coa_rules_${user.uid}`);
    wireLocalCollection('pageLayouts', `e_accountant_page_layouts_${user.uid}`);

    // If listeners couldn't attach (e.g. auth race), stay in local mode
    if (unsubs.length === 0) {
      setCloudActive(false);
    }

    return () => {
      unsubs.forEach((u) => u());
      setCloudActive(false);
    };
  }, [user?.uid, isDemo]);

  // Search-index / other modules can still force a refresh
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleDataChanged = () => {
      // Skip if we just applied a remote snapshot to avoid feedback loops
      if (applyingRemoteRef.current) return;
      if (user) {
        void loadData();
      }
    };
    window.addEventListener(SEARCH_DATA_CHANGED_EVENT, handleDataChanged);
    return () => window.removeEventListener(SEARCH_DATA_CHANGED_EVENT, handleDataChanged);
  }, [user, loadData]);

  const createEntry = useCallback(
    async (data: CreateJournalEntryInput): Promise<JournalEntry> => {
      if (!user) throw new Error('Authentication required.');
      const created = await createJournalEntry(user.uid, data, isDemo);
      // Optimistic local update; live listener will reconcile when cloud confirms
      setEntries((prev) => {
        const next = [created, ...prev.filter((e) => e.id !== created.id)];
        writeLocalJournal(user.uid, next);
        return next;
      });
      return created;
    },
    [user, isDemo]
  );

  const updateEntryMetaAction = useCallback(
    async (
      entryId: string,
      updates: { description: string; notes?: string }
    ): Promise<JournalEntry> => {
      if (!user) throw new Error('Authentication required.');
      const updated = await updateJournalEntryMeta(user.uid, entryId, updates, isDemo);
      setEntries((prev) => {
        const next = prev.map((e) => (e.id === entryId ? updated : e));
        writeLocalJournal(user.uid, next);
        return next;
      });
      return updated;
    },
    [user, isDemo]
  );

  const correctEntry = useCallback(
    async (entryId: string, newData: CreateJournalEntryInput): Promise<JournalEntry> => {
      if (!user) throw new Error('Authentication required.');
      const replacement = await correctJournalEntry(user.uid, entryId, newData, isDemo);
      // Reload accounts + entries so balances stay consistent
      await loadData();
      return replacement;
    },
    [user, isDemo, loadData]
  );

  const voidEntry = useCallback(
    async (entryId: string, reason: string): Promise<void> => {
      if (!user) throw new Error('Authentication required.');
      await voidJournalEntry(user.uid, entryId, reason, isDemo);
      await loadData();
    },
    [user, isDemo, loadData]
  );

  const updateAuditStatusAction = useCallback(
    async (entryId: string, auditStatus: AuditStampStatus): Promise<JournalEntry | null> => {
      if (!user) throw new Error('Authentication required.');
      const performer = user.displayName || user.email || 'User';
      const updated = await updateEntryAuditStatus(user.uid, entryId, auditStatus, performer, isDemo);
      if (updated) {
        setEntries((prev) => {
          const next = prev.map((e) => (e.id === entryId ? updated : e));
          writeLocalJournal(user.uid, next);
          return next;
        });
      }
      return updated;
    },
    [user, isDemo]
  );

  const seedAccounts = useCallback(
    async (preset: 'simple' | 'standard' = 'simple'): Promise<Account[]> => {
      if (!user) throw new Error('Authentication required.');
      const seeded =
        preset === 'standard'
          ? await seedStandardAccounts(user.uid, isDemo)
          : await seedSimpleAccounts(user.uid, isDemo);
      await loadData();
      return seeded;
    },
    [user, isDemo, loadData]
  );

  const repairAccountBalances = useCallback(async (): Promise<BalanceRepairChange[]> => {
    if (!user) throw new Error('Authentication required.');
    const changes = await repairBalancesService(user.uid, isDemo);
    await loadData();
    return changes;
  }, [user, isDemo, loadData]);

  const stats = useMemo(() => computeJournalStats(entries), [entries]);

  const value = useMemo<BooksDataContextValue>(
    () => ({
      accounts,
      entries,
      stats,
      loading,
      error,
      syncMode,
      syncStatus,
      lastSyncedAt,
      refresh: loadData,
      createEntry,
      updateEntryMeta: updateEntryMetaAction,
      correctEntry,
      voidEntry,
      updateAuditStatus: updateAuditStatusAction,
      seedAccounts,
      repairAccountBalances,
    }),
    [
      accounts,
      entries,
      stats,
      loading,
      error,
      syncMode,
      syncStatus,
      lastSyncedAt,
      loadData,
      createEntry,
      updateEntryMetaAction,
      correctEntry,
      voidEntry,
      updateAuditStatusAction,
      seedAccounts,
      repairAccountBalances,
    ]
  );

  return React.createElement(BooksDataContext.Provider, { value }, children);
};

export function useBooksData(): BooksDataContextValue {
  const ctx = useContext(BooksDataContext);
  if (!ctx) {
    throw new Error('useBooksData must be used within a BooksDataProvider');
  }
  return ctx;
}
