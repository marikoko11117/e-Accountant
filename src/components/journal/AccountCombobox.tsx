import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Clock, Search, X } from 'lucide-react';
import { Account, ACCOUNT_TYPE_CONFIG, AccountType } from '../../types/account';
import { useLanguage } from '../../context/LanguageContext';

const RECENT_ACCOUNTS_KEY = 'e_accountant_recent_accounts';
const MAX_RECENT_ACCOUNTS = 5;

const TYPE_GROUP_ORDER: AccountType[] = ['asset', 'liability', 'equity', 'income', 'expense'];

export function getRecentAccountIds(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(RECENT_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX_RECENT_ACCOUNTS)
      : [];
  } catch {
    return [];
  }
}

export function recordRecentAccount(accountId: string): void {
  if (!accountId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const existing = getRecentAccountIds().filter((id) => id !== accountId);
    const next = [accountId, ...existing].slice(0, MAX_RECENT_ACCOUNTS);
    window.localStorage.setItem(RECENT_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export interface AccountComboboxProps {
  id?: string;
  value: string;
  accounts: Account[];
  onChange: (accountId: string) => void;
  allowedTypes?: AccountType[];
  includeAccountIds?: string[];
  allowClear?: boolean;
  clearLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  hasError?: boolean;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  triggerRef?: React.Ref<HTMLButtonElement>;
}

interface ComboboxOption {
  kind: 'clear' | 'account';
  key: string;
  accountId: string;
  account?: Account;
  section: 'clear' | 'recent' | AccountType;
}

export const AccountCombobox: React.FC<AccountComboboxProps> = ({
  id,
  value,
  accounts,
  onChange,
  allowedTypes,
  includeAccountIds = [],
  allowClear = false,
  clearLabel,
  placeholder,
  disabled = false,
  hasError = false,
  ariaLabel,
  ariaDescribedBy,
  triggerRef,
}) => {
  const { t } = useLanguage();
  const generatedId = useId();
  const listboxId = `${id || generatedId}-listbox`;

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentAccountIds());

  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const localTriggerRef = useRef<HTMLButtonElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const setMergedTriggerRef = (node: HTMLButtonElement | null) => {
    localTriggerRef.current = node;
    if (typeof triggerRef === 'function') {
      triggerRef(node);
    } else if (triggerRef && 'current' in triggerRef) {
      (triggerRef as React.MutableRefObject<HTMLButtonElement | null>).current = node;
    }
  };

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === value) || null,
    [accounts, value]
  );

  // Visible pool: active accounts matching allowedTypes (if set), PLUS selected/referenced archived accounts
  const eligibleAccounts = useMemo(() => {
    const referencedSet = new Set<string>(includeAccountIds.filter(Boolean));
    if (value) referencedSet.add(value);

    return accounts
      .filter((acc) => {
        const isReferenced = referencedSet.has(acc.id);
        if (acc.status !== 'active' && !isReferenced) return false;
        if (allowedTypes && allowedTypes.length > 0) {
          return allowedTypes.includes(acc.type) || acc.id === value;
        }
        return true;
      })
      .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }, [accounts, allowedTypes, includeAccountIds, value]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return eligibleAccounts;
    return eligibleAccounts.filter(
      (a) =>
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        (a.description || '').toLowerCase().includes(q)
    );
  }, [eligibleAccounts, search]);

  const { flatOptions, recentAccounts, groupedByType } = useMemo(() => {
    const byId = new Map(filteredAccounts.map((a) => [a.id, a]));
    const recents: Account[] = [];
    for (const rId of recentIds) {
      const found = byId.get(rId);
      if (found) recents.push(found);
      if (recents.length >= MAX_RECENT_ACCOUNTS) break;
    }

    const groups: Array<{ type: AccountType; items: Account[] }> = [];
    for (const type of TYPE_GROUP_ORDER) {
      const items = filteredAccounts.filter((a) => a.type === type);
      if (items.length > 0) {
        groups.push({ type, items });
      }
    }

    const options: ComboboxOption[] = [];
    if (allowClear && !search.trim()) {
      options.push({
        kind: 'clear',
        key: 'clear-all',
        accountId: '',
        section: 'clear',
      });
    }
    for (const acc of recents) {
      options.push({
        kind: 'account',
        key: `recent-${acc.id}`,
        accountId: acc.id,
        account: acc,
        section: 'recent',
      });
    }
    for (const grp of groups) {
      for (const acc of grp.items) {
        options.push({
          kind: 'account',
          key: `group-${grp.type}-${acc.id}`,
          accountId: acc.id,
          account: acc,
          section: grp.type,
        });
      }
    }

    return {
      flatOptions: options,
      recentAccounts: recents,
      groupedByType: groups,
    };
  }, [filteredAccounts, recentIds, allowClear, search]);

  // Reset highlighted index when options change
  useEffect(() => {
    if (!isOpen) return;
    const selectedIdx = flatOptions.findIndex((opt) => opt.accountId === value);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [isOpen, search, flatOptions.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus search input when opening
  useEffect(() => {
    if (!isOpen) return;
    setRecentIds(getRecentAccountIds());
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  // Outside click and Escape handling
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearch('');
      }
    };
    const handleKeyDownCapture = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
        setSearch('');
        localTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDownCapture, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDownCapture, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const el = optionRefs.current[highlightedIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex, isOpen]);

  const handleSelectOption = (accountId: string) => {
    if (accountId) {
      recordRecentAccount(accountId);
      setRecentIds(getRecentAccountIds());
    }
    onChange(accountId);
    setIsOpen(false);
    setSearch('');
    localTriggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (flatOptions.length === 0 ? 0 : (prev + 1) % flatOptions.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        flatOptions.length === 0 ? 0 : (prev - 1 + flatOptions.length) % flatOptions.length
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatOptions[highlightedIndex];
      if (target) {
        handleSelectOption(target.accountId);
      }
    } else if (e.key === 'Tab') {
      setIsOpen(false);
      setSearch('');
    }
  };

  // Precompute flat option index lookup for rendering grouped sections seamlessly
  const optionIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    flatOptions.forEach((opt, idx) => map.set(opt.key, idx));
    return map;
  }, [flatOptions]);

  const renderAccountRow = (acc: Account, key: string) => {
    const flatIdx = optionIndexByKey.get(key) ?? -1;
    const isHighlighted = flatIdx === highlightedIndex;
    const isSelected = acc.id === value;
    const isArchived = acc.status === 'archived';

    return (
      <button
        key={key}
        ref={(el) => {
          if (flatIdx >= 0) optionRefs.current[flatIdx] = el;
        }}
        type="button"
        role="option"
        aria-selected={isSelected}
        onMouseEnter={() => {
          if (flatIdx >= 0) setHighlightedIndex(flatIdx);
        }}
        onClick={() => handleSelectOption(acc.id)}
        className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors ${
          isHighlighted
            ? 'bg-brand-600/15 dark:bg-brand-500/20 text-slate-900 dark:text-white'
            : isSelected
            ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-white'
            : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs font-bold text-brand-700 dark:text-brand-400 shrink-0">
            {acc.code}
          </span>
          <span className="text-xs font-semibold truncate">
            {acc.name}
            {isArchived && (
              <span className="ml-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                {t('journal.archivedLabel')}
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono uppercase text-slate-500 dark:text-slate-400">
            {acc.normalBalance === 'debit' ? t('journal.debitLabel') : t('journal.creditLabel')}
          </span>
          {isSelected && <Check className="w-4 h-4 text-brand-600 dark:text-brand-400" />}
        </div>
      </button>
    );
  };

  return (
    <div ref={containerRef} className="relative w-full" onKeyDown={handleKeyDown}>
      <button
        id={id}
        ref={setMergedTriggerRef}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={hasError || undefined}
        disabled={disabled}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
        className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 border transition-colors ${
          disabled
            ? 'opacity-60 cursor-not-allowed bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-800 text-slate-500'
            : hasError
            ? 'border-rose-500 ring-2 ring-rose-500/20 bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
            : isOpen
            ? 'border-brand-500 ring-2 ring-brand-500/25 bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-brand-500 text-slate-900 dark:text-white'
        }`}
      >
        {selectedAccount ? (
          <span className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-bold text-brand-700 dark:text-brand-400 shrink-0">
              {selectedAccount.code}
            </span>
            <span className="font-semibold truncate">
              {selectedAccount.name}
              {selectedAccount.status === 'archived' && (
                <span className="ml-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  {t('journal.archivedLabel')}
                </span>
              )}
            </span>
          </span>
        ) : (
          <span className="text-slate-500 dark:text-slate-400 font-medium truncate">
            {placeholder || t('journal.comboboxPlaceholder')}
          </span>
        )}
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-popover min-w-[260px] rounded-2xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 shadow-2xl overflow-hidden"
        >
          {/* Search header */}
          <div className="p-2 border-b border-slate-200 dark:border-slate-800">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('journal.comboboxSearchPlaceholder')}
                className="w-full min-h-[40px] pl-9 pr-8 py-1.5 text-xs font-medium rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label={t('journal.filterClear')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Options scroll body */}
          <div className="max-h-72 overflow-y-auto p-1.5 space-y-2">
            {allowClear && !search.trim() && (
              <div>
                {(() => {
                  const clearIdx = optionIndexByKey.get('clear-all') ?? -1;
                  const isHighlighted = clearIdx === highlightedIndex;
                  const isSelected = value === '';
                  return (
                    <button
                      ref={(el) => {
                        if (clearIdx >= 0) optionRefs.current[clearIdx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => {
                        if (clearIdx >= 0) setHighlightedIndex(clearIdx);
                      }}
                      onClick={() => handleSelectOption('')}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition-colors ${
                        isHighlighted
                          ? 'bg-brand-600/15 dark:bg-brand-500/20 text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span>{clearLabel || t('journal.filterAccountAll')}</span>
                      {isSelected && <Check className="w-4 h-4 text-brand-600 dark:text-brand-400" />}
                    </button>
                  );
                })()}
              </div>
            )}

            {flatOptions.length === 0 || (allowClear && flatOptions.length === 1 && search.trim()) ? (
              <div className="py-6 px-3 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('journal.comboboxEmpty')}
              </div>
            ) : (
              <>
                {recentAccounts.length > 0 && (
                  <div>
                    <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      <span>{t('journal.comboboxRecent')}</span>
                    </div>
                    <div className="space-y-0.5">
                      {recentAccounts.map((acc) => renderAccountRow(acc, `recent-${acc.id}`))}
                    </div>
                  </div>
                )}

                {groupedByType.map((grp) => (
                  <div key={grp.type}>
                    <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {t(ACCOUNT_TYPE_CONFIG[grp.type].labelKey as Parameters<typeof t>[0])}
                    </div>
                    <div className="space-y-0.5">
                      {grp.items.map((acc) => renderAccountRow(acc, `group-${grp.type}-${acc.id}`))}
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AccountCombobox;
