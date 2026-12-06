import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { getAccounts } from '../services/accountService';
import { getJournalEntries } from '../services/journalService';
import { getBooks } from '../services/bookService';
import { Account } from '../types/account';
import { JournalEntry } from '../types/journal';
import { JournalBook } from '../types/book';

export const SEARCH_DATA_CHANGED_EVENT = 'E_ACCOUNTANT_DATA_CHANGED';

export function emitSearchDataChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SEARCH_DATA_CHANGED_EVENT));
  }
}

interface SearchIndexSnapshot {
  scopeKey: string;
  accounts: Account[];
  entries: JournalEntry[];
  books: JournalBook[];
  isLoading: boolean;
  hasLoaded: boolean;
}

const EMPTY_SNAPSHOT: SearchIndexSnapshot = {
  scopeKey: '',
  accounts: [],
  entries: [],
  books: [],
  isLoading: false,
  hasLoaded: false,
};

let cache: SearchIndexSnapshot = { ...EMPTY_SNAPSHOT };
let inFlightPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

async function fetchSharedSearchIndex(uid: string, isDemo: boolean, force = false): Promise<void> {
  const scopeKey = `${uid}:${isDemo ? 'demo' : 'live'}`;

  if (cache.scopeKey !== scopeKey) {
    cache = {
      scopeKey,
      accounts: [],
      entries: [],
      books: [],
      isLoading: false,
      hasLoaded: false,
    };
    inFlightPromise = null;
  }

  if (!force && cache.hasLoaded && !inFlightPromise) {
    return;
  }

  if (inFlightPromise) {
    return inFlightPromise;
  }

  cache = { ...cache, scopeKey, isLoading: true };
  notifyListeners();

  inFlightPromise = Promise.all([
    getAccounts(uid, isDemo),
    getJournalEntries(uid, isDemo),
    getBooks(uid, isDemo),
  ])
    .then(([accounts, entries, books]) => {
      // Guard against scope switch mid-request
      if (cache.scopeKey === scopeKey) {
        cache = {
          scopeKey,
          accounts,
          entries,
          books,
          isLoading: false,
          hasLoaded: true,
        };
      }
    })
    .catch((err) => {
      console.error('Failed to refresh global search index:', err);
      if (cache.scopeKey === scopeKey) {
        cache = { ...cache, isLoading: false };
      }
    })
    .finally(() => {
      inFlightPromise = null;
      notifyListeners();
    });

  return inFlightPromise;
}

let globalEventWired = false;
let activeScope: { uid: string; isDemo: boolean } | null = null;

function ensureDataChangedListener() {
  if (globalEventWired || typeof window === 'undefined') return;
  globalEventWired = true;

  const handleDataChanged = () => {
    if (activeScope) {
      void fetchSharedSearchIndex(activeScope.uid, activeScope.isDemo, true);
    }
  };

  window.addEventListener(SEARCH_DATA_CHANGED_EVENT, handleDataChanged);
}

export function useSearchIndex() {
  const { user, isDemo } = useAuth();
  const [, setTick] = useState(0);

  const scopeKey = user ? `${user.uid}:${isDemo ? 'demo' : 'live'}` : '';

  useEffect(() => {
    ensureDataChangedListener();
    const bump = () => setTick((t) => t + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      activeScope = null;
      return;
    }
    activeScope = { uid: user.uid, isDemo };
    if (cache.scopeKey !== scopeKey || !cache.hasLoaded) {
      void fetchSharedSearchIndex(user.uid, isDemo, false);
    }
  }, [user, isDemo, scopeKey]);

  const refreshSearchIndex = useCallback(async () => {
    if (!user) return;
    await fetchSharedSearchIndex(user.uid, isDemo, true);
  }, [user, isDemo]);

  const isMatchingScope = Boolean(user) && cache.scopeKey === scopeKey;

  return {
    accounts: isMatchingScope ? cache.accounts : [],
    entries: isMatchingScope ? cache.entries : [],
    books: isMatchingScope ? cache.books : [],
    isLoadingIndex: isMatchingScope ? cache.isLoading : false,
    hasLoadedIndex: isMatchingScope ? cache.hasLoaded : false,
    refreshSearchIndex,
  };
}
