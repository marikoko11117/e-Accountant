import React, { useState, useRef, useEffect, useMemo, useLayoutEffect } from 'react';
import {
  Search,
  ChevronDown,
  X,
  Check,
} from 'lucide-react';
import { FixedSizeList as List, ListChildComponentProps } from 'react-window';
import { Account, AccountType } from '../../types/account';
import { useMediaQuery } from '../layout/ResponsiveLayoutEngine';
import { MobileBottomSheet } from '../mobile/MobileBottomSheet';

interface CleanAccountPickerProps {
  value: string; // accountId
  accounts: Account[];
  onChange: (accountId: string) => void;
  disabled?: boolean;
}

const SERIES_NAMES: Record<string, { label: string; type: AccountType; color: string }> = {
  '1': { label: '1000s Assets', type: 'asset', color: 'bg-emerald-600' },
  '2': { label: '2000s Liabilities', type: 'liability', color: 'bg-amber-600' },
  '3': { label: '3000s Equity', type: 'equity', color: 'bg-indigo-600' },
  '4': { label: '4000s Revenue', type: 'income', color: 'bg-sky-600' },
  '5': { label: '5000s Expenses', type: 'expense', color: 'bg-rose-600' },
};

export const CleanAccountPicker: React.FC<CleanAccountPickerProps> = ({
  value,
  accounts,
  onChange,
  disabled = false,
}) => {
  const isMobile = useMediaQuery('(max-width: 767px)');
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedSeries, setSelectedSeries] = useState<string | 'all'>('all');
  const [openUpward, setOpenUpward] = useState(false);
  const [maxHeight, setMaxHeight] = useState(380);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedAccount = useMemo(() => {
    return accounts.find((a) => a.id === value);
  }, [accounts, value]);

  // Dynamic collision detection: Calculate space above vs below on desktop
  const updatePosition = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 16;
      const spaceAbove = rect.top - 16;
      const shouldFlipUp = spaceBelow < 340 && spaceAbove > spaceBelow;
      setOpenUpward(shouldFlipUp);
      const available = shouldFlipUp ? spaceAbove : spaceBelow;
      setMaxHeight(Math.max(220, Math.min(380, Math.floor(available))));
    }
  };

  useLayoutEffect(() => {
    if (isOpen && !isMobile) {
      updatePosition();
    }
  }, [isOpen, isMobile]);

  // Close on outside click & reposition on window resize (desktop popover)
  useEffect(() => {
    if (!isOpen || isMobile) return;
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleResize() {
      updatePosition();
    }
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleResize, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleResize, true);
    };
  }, [isOpen, isMobile]);

  // Filtered & sorted account list
  const filteredAccounts = useMemo(() => {
    const active = accounts.filter((a) => a.status === 'active');
    return active
      .filter((a) => {
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            a.code.toLowerCase().includes(q) ||
            a.name.toLowerCase().includes(q) ||
            (a.description || '').toLowerCase().includes(q)
          );
        }
        if (selectedSeries !== 'all') {
          return a.code.startsWith(selectedSeries);
        }
        return true;
      })
      .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }, [accounts, search, selectedSeries]);

  const handleSelect = (accId: string) => {
    onChange(accId);
    setIsOpen(false);
    setSearch('');
  };

  const handleToggle = () => {
    if (!disabled) {
      if (!isMobile) updatePosition();
      setIsOpen(!isOpen);
    }
  };

  // Virtualized row renderer
  const Row = ({ index, style }: ListChildComponentProps) => {
    const acc = filteredAccounts[index];
    const isSelected = acc.id === value;
    const seriesDigit = acc.code.charAt(0);
    const color = SERIES_NAMES[seriesDigit]?.color || 'bg-brand-600';

    return (
      <div style={style} className="px-1 py-0.5">
        <div
          onClick={() => handleSelect(acc.id)}
          className={`px-3 py-2 rounded-xl cursor-pointer transition-colors flex items-center justify-between group h-[48px] ${
            isSelected
              ? 'bg-brand-50 dark:bg-brand-950/70 border border-brand-500 text-brand-900 dark:text-brand-100'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
          }`}
        >
          <div className="flex items-center space-x-3 truncate">
            <div className={`w-7 h-7 flex items-center justify-center text-[10px] font-mono font-bold text-white ${color} rounded-lg shrink-0 shadow-sm`}>
              {acc.code.slice(0, 2)}
            </div>
            <span className="font-mono font-bold text-xs text-brand-700 dark:text-brand-400">
              {acc.code}
            </span>
            <div className="truncate">
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate block">
                {acc.name}
              </span>
              {acc.description && (
                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate block">
                  {acc.description}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0 ml-2">
            <span
              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded uppercase ${
                acc.normalBalance === 'debit'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
              }`}
            >
              {acc.normalBalance.toUpperCase()}
            </span>
            {isSelected && <Check className="w-4 h-4 text-brand-600 dark:text-brand-400" />}
          </div>
        </div>
      </div>
    );
  };

  const virtualListHeight = isMobile
    ? Math.min(340, Math.max(140, filteredAccounts.length * 52))
    : Math.min(260, Math.max(100, filteredAccounts.length * 52));

  const pickerBody = (
    <div className="space-y-3 flex flex-col">
      {/* Search Box */}
      <div className="relative shrink-0">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          autoFocus={!isMobile}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by code or account name…"
          className="w-full min-h-[42px] pl-9 pr-8 py-2 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Series Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => setSelectedSeries('all')}
          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
            selectedSeries === 'all'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          All ({accounts.length})
        </button>
        {['1', '2', '3', '4', '5'].map((digit) => {
          const meta = SERIES_NAMES[digit];
          return (
            <button
              key={digit}
              type="button"
              onClick={() => setSelectedSeries(digit)}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                selectedSeries === digit
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {meta?.label || `${digit}000s`}
            </button>
          );
        })}
      </div>

      {/* Virtualized Accounts List (react-window) */}
      <div className="flex-1 min-h-[120px] overflow-hidden">
        {filteredAccounts.length === 0 ? (
          <div className="p-6 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
            No matching accounts found for &ldquo;{search}&rdquo;
          </div>
        ) : (
          <List
            height={virtualListHeight}
            itemCount={filteredAccounts.length}
            itemSize={52}
            width="100%"
            className="overflow-y-auto"
          >
            {Row}
          </List>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative w-full" ref={containerRef}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        className={`w-full min-h-[44px] flex items-center justify-between text-left px-3.5 py-2.5 rounded-xl text-xs transition-all border shadow-sm ${
          disabled
            ? 'opacity-60 cursor-not-allowed bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-800'
            : isOpen
            ? 'border-brand-500 ring-2 ring-brand-500/30 bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-brand-500 text-slate-900 dark:text-slate-100'
        }`}
      >
        {selectedAccount ? (
          <div className="flex items-center space-x-2.5 truncate">
            <div className={`w-6 h-6 flex items-center justify-center text-[10px] font-mono font-bold text-white ${SERIES_NAMES[selectedAccount.code.charAt(0)]?.color || 'bg-brand-600'} rounded-lg shrink-0 shadow-sm`}>
              {selectedAccount.code.slice(0, 2)}
            </div>
            <span className="font-mono font-bold text-brand-600 dark:text-brand-400">
              {selectedAccount.code}
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {selectedAccount.name}
            </span>
          </div>
        ) : (
          <span className="text-slate-500 font-medium">— Select Account —</span>
        )}

        <ChevronDown
          className={`w-4 h-4 text-slate-500 transition-transform duration-200 shrink-0 ml-1.5 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Mobile Bottom Sheet Picker (<768px) */}
      {isMobile ? (
        <MobileBottomSheet
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          title="Select Account"
          subtitle="Search by code, name, or account series"
        >
          {pickerBody}
        </MobileBottomSheet>
      ) : (
        /* Desktop Smart-Flip Dropdown Popover */
        isOpen && (
          <div
            style={{ maxHeight: `${maxHeight}px` }}
            className={`absolute left-0 z-popover w-full min-w-[340px] sm:min-w-[460px] bg-white dark:bg-slate-950 border-2 border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl p-4 flex flex-col animate-in fade-in zoom-in-95 duration-150 ${
              openUpward ? 'bottom-full mb-2' : 'top-full mt-2'
            }`}
          >
            {pickerBody}
          </div>
        )
      )}
    </div>
  );
};
export default CleanAccountPicker;
