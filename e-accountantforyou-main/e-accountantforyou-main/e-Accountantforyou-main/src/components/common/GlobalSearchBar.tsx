import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  X,
  BookOpen,
  FolderTree,
  Scale,
  Library,
  Command,
  ArrowRight,
} from 'lucide-react';
import { JournalLine } from '../../types/journal';
import { useSearchIndex } from '../../hooks/useSearchIndex';
import { formatMoney } from '../../utils/formatMoney';

export interface SearchResultItem {
  id: string;
  group: 'entries' | 'accounts' | 'ledger' | 'books';
  title: string;
  subtitle: string;
  meta: string;
  route: string;
}

interface GlobalSearchBarProps {
  onOpenCommandPalette?: () => void;
}

export const GlobalSearchBar: React.FC<GlobalSearchBarProps> = ({
  onOpenCommandPalette,
}) => {
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const { accounts, entries, books, isLoadingIndex, refreshSearchIndex } = useSearchIndex();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Build grouped results across Journal Entries, Accounts, Ledger Records, and Books
  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SearchResultItem[] = [];

    if (!q) {
      // Quick recent items when focused without query
      for (const entry of entries.slice(0, 3)) {
        list.push({
          id: `je-${entry.id}`,
          group: 'entries',
          title: `${entry.entryNumber} · ${entry.description}`,
          subtitle: `${entry.entryDate}${entry.payeeVendor ? ` · ${entry.payeeVendor}` : ''}${entry.entryNature && entry.entryNature !== 'operating' ? ` · ${entry.entryNature}` : ''}`,
          meta: formatMoney(entry.totalDebit, entry.currency || 'USD'),
          route: `/journal?q=${encodeURIComponent(entry.entryNumber)}&entryId=${encodeURIComponent(entry.id)}`,
        });
      }
      for (const acc of accounts.slice(0, 3)) {
        list.push({
          id: `acc-${acc.id}`,
          group: 'accounts',
          title: `${acc.code} · ${acc.name}`,
          subtitle: `${acc.type} · ${acc.normalBalance} normal`,
          meta: formatMoney(acc.currentBalance || 0, 'USD'),
          route: `/ledger?accountId=${encodeURIComponent(acc.id)}`,
        });
      }
      return list;
    }

    // 1. Journal Entries
    let entryMatches = 0;
    for (const entry of entries) {
      if (entryMatches >= 5) break;
      const hay = [
        entry.entryNumber,
        entry.description,
        entry.payeeVendor || '',
        entry.referenceNumber || '',
        entry.notes || '',
        entry.entryDate,
        entry.entryNature || 'operating',
      ]
        .join(' ')
        .toLowerCase();

      if (hay.includes(q)) {
        entryMatches++;
        list.push({
          id: `je-${entry.id}`,
          group: 'entries',
          title: `${entry.entryNumber} · ${entry.description}`,
          subtitle: `${entry.entryDate}${entry.payeeVendor ? ` · ${entry.payeeVendor}` : ''}${entry.referenceNumber ? ` · Ref ${entry.referenceNumber}` : ''}`,
          meta: formatMoney(entry.totalDebit, entry.currency || 'USD'),
          route: `/journal?q=${encodeURIComponent(entry.entryNumber)}&entryId=${encodeURIComponent(entry.id)}`,
        });
      }
    }

    // 2. Accounts
    let accMatches = 0;
    for (const acc of accounts) {
      if (accMatches >= 5) break;
      const hay = `${acc.code} ${acc.name} ${acc.type} ${acc.description || ''}`.toLowerCase();
      if (hay.includes(q)) {
        accMatches++;
        list.push({
          id: `acc-${acc.id}`,
          group: 'accounts',
          title: `${acc.code} · ${acc.name}`,
          subtitle: `${acc.type} · ${acc.status}`,
          meta: formatMoney(acc.currentBalance || 0, 'USD'),
          route: `/ledger?accountId=${encodeURIComponent(acc.id)}`,
        });
      }
    }

    // 3. Ledger Records (individual posted journal lines)
    let ledgerMatches = 0;
    for (const entry of entries) {
      if (entry.status === 'voided' || ledgerMatches >= 6) break;
      for (const line of (entry.lines || []) as JournalLine[]) {
        if (ledgerMatches >= 6) break;
        const amt = line.debit > 0 ? line.debit : line.credit;
        const amtStr = amt.toFixed(2);
        const hay = [
          line.accountCode,
          line.accountName,
          line.lineDescription || '',
          line.accountRef || '',
          entry.entryNumber,
          entry.description,
          amtStr,
        ]
          .join(' ')
          .toLowerCase();

        if (hay.includes(q)) {
          ledgerMatches++;
          const side = line.debit > 0 ? 'DR' : 'CR';
          list.push({
            id: `led-${entry.id}-${line.id}`,
            group: 'ledger',
            title: `${line.accountCode} ${line.accountName}`,
            subtitle: `${entry.entryNumber} · ${entry.entryDate}${line.lineDescription ? ` · ${line.lineDescription}` : ''}`,
            meta: `${side} ${formatMoney(amt, entry.currency || 'USD')}`,
            route: `/ledger?accountId=${encodeURIComponent(line.accountId)}`,
          });
        }
      }
    }

    // 4. Books
    let bookMatches = 0;
    for (const book of books) {
      if (bookMatches >= 3) break;
      const hay = `${book.title} ${book.periodLabel} ${book.pagePrefix} ${book.revisionStatus}`.toLowerCase();
      if (hay.includes(q)) {
        bookMatches++;
        list.push({
          id: `book-${book.id}`,
          group: 'books',
          title: book.title,
          subtitle: `${book.periodLabel} · Rev ${book.revisionNumber} - ${book.revisionStatus}`,
          meta: book.pagePrefix,
          route: `/books/${encodeURIComponent(book.id)}`,
        });
      }
    }

    return list;
  }, [query, entries, accounts, books]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, isOpen]);

  const handleSelect = (item: SearchResultItem) => {
    setIsOpen(false);
    setQuery('');
    navigate(item.route);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setIsOpen(true);
      return;
    }
    if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      handleSelect(results[activeIndex]);
    }
  };

  const groupMeta: Record<
    SearchResultItem['group'],
    { label: string; icon: React.ComponentType<{ className?: string }> }
  > = {
    entries: { label: 'Journal Entries', icon: BookOpen },
    accounts: { label: 'Accounts', icon: FolderTree },
    ledger: { label: 'Ledger Records', icon: Scale },
    books: { label: 'Books', icon: Library },
  };

  const groupedOrder: SearchResultItem['group'][] = ['entries', 'accounts', 'ledger', 'books'];

  return (
    <div ref={containerRef} data-tour="topbar-search" className="relative flex-1 max-w-md hidden sm:block">
      <div className="neo-inset flex items-center gap-2 px-3 py-1.5 rounded-xl">
        <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => {
            setIsOpen(true);
            refreshSearchIndex();
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search entries, accounts, ledger…"
          aria-label="Global search for journal entries, accounts, and ledger records"
          aria-expanded={isOpen}
          role="combobox"
          aria-autocomplete="list"
          className="w-full bg-transparent text-xs font-medium text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
        />

        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : onOpenCommandPalette ? (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="hidden lg:inline-flex items-center gap-0.5 text-[10px] font-mono text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
            title="Open Command Search (⌘K)"
          >
            <Command className="w-2.5 h-2.5" />
            <span>K</span>
          </button>
        ) : null}
      </div>

      {/* Live Dropdown Results */}
      {isOpen && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-2 neo-card p-2 z-dropdown max-h-[420px] overflow-y-auto space-y-2"
        >
          {results.length === 0 ? (
            <div className="px-3 py-6 text-center space-y-1">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isLoadingIndex
                  ? 'Indexing ledger records…'
                  : query.trim()
                  ? `No matches found for "${query.trim()}"`
                  : 'No journal entries or accounts yet'}
              </p>
              <p className="text-[11px] text-slate-400">
                {query.trim()
                  ? 'Try an entry number (JE-2026), account code (1010), payee, or memo.'
                  : 'Use Quick Actions or Open Books to record your first entry.'}
              </p>
            </div>
          ) : (
            groupedOrder.map((groupKey) => {
              const items = results.filter((r) => r.group === groupKey);
              if (items.length === 0) return null;
              const GroupIcon = groupMeta[groupKey].icon;

              return (
                <div key={groupKey} className="space-y-1">
                  <div className="px-2.5 pt-1.5 pb-0.5 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <GroupIcon className="w-3 h-3" />
                      <span>{groupMeta[groupKey].label}</span>
                    </span>
                    <span className="font-mono tabular-nums">{items.length}</span>
                  </div>

                  {items.map((item) => {
                    const globalIdx = results.findIndex((r) => r.id === item.id);
                    const isActive = globalIdx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseEnter={() => setActiveIndex(globalIdx)}
                        onClick={() => handleSelect(item)}
                        className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors ${
                          isActive
                            ? 'neo-inset text-slate-900 dark:text-white'
                            : 'hover:bg-black/5 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">{item.title}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {item.subtitle}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[11px] font-bold tabular-nums text-brand-600 dark:text-brand-400">
                            {item.meta}
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

export default GlobalSearchBar;
