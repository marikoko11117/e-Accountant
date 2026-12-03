import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { isFirebaseConfigured } from '../config/firebase';
import { isLocalOnlyMode } from '../config/demoMode';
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
import { SEARCH_DATA_CHANGED_EVENT } from './useSearchIndex';

export type SyncMode = 'demo' | 'local' | 'cloud';

export interface BooksDataContextValue {
  accounts: Account[];
  entries: JournalEntry[];
  stats: JournalStatsSummary;
  loading: boolean;
  error: string | null;
  syncMode: SyncMode;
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

export const BooksDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isDemo } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const inFlightRef = useRef<Promise<void> | null>(null);
  const activeScopeRef = useRef<string>('');

  const syncMode: SyncMode = isDemo
    ? 'demo'
    : isLocalOnlyMode() || !isFirebaseConfigured
      ? 'local'
      : 'cloud';

  const loadData = useCallback(async () => {
    if (!user) {
      setAccounts([]);
      setEntries([]);
      setError(null);
      setLoading(false);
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

  useEffect(() => {
    const scope = user ? `${user.uid}:${isDemo ? 'demo' : 'live'}` : '';
    activeScopeRef.current = scope;
    inFlightRef.current = null;
    if (!user) {
      setAccounts([]);
      setEntries([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    void loadData();
  }, [user?.uid, isDemo]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleDataChanged = () => {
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
      await loadData();
      return created;
    },
    [user, isDemo, loadData]
  );

  const updateEntryMetaAction = useCallback(
    async (
      entryId: string,
      updates: { description: string; notes?: string }
    ): Promise<JournalEntry> => {
      if (!user) throw new Error('Authentication required.');
      const updated = await updateJournalEntryMeta(user.uid, entryId, updates, isDemo);
      await loadData();
      return updated;
    },
    [user, isDemo, loadData]
  );

  const correctEntry = useCallback(
    async (entryId: string, newData: CreateJournalEntryInput): Promise<JournalEntry> => {
      if (!user) throw new Error('Authentication required.');
      const replacement = await correctJournalEntry(user.uid, entryId, newData, isDemo);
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
      await loadData();
      return updated;
    },
    [user, isDemo, loadData]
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
