import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  BookOpen,
  FolderTree,
  Scale,
  FileSpreadsheet,
  Settings,
  ShieldCheck,
  Plus,
  X,
  Sun,
  Moon,
  ArrowRight,
  Library,
  Repeat,
  LayoutDashboard,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { JournalLine } from '../../types/journal';
import { useSearchIndex } from '../../hooks/useSearchIndex';
import { formatMoney, usePreferredCurrency } from '../../utils/money';
import { Modal } from './Modal';

interface AccountingCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onRunBooksCheck?: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  subtitle: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  meta?: string;
  run: () => void;
}

export const AccountingCommandPalette: React.FC<AccountingCommandPaletteProps> = ({
  isOpen,
  onClose,
  onRunBooksCheck,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const { accounts, entries, books, refreshSearchIndex } = useSearchIndex();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const [activeCurrency] = usePreferredCurrency();

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setActiveIndex(0);
    }
  }, [isOpen]);

  const filtered = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const staticActions: PaletteItem[] = [
      {
        id: 'action-new-entry',
        label: t('palette.newEntry'),
        subtitle: t('palette.newEntrySub'),
        icon: Plus,
        category: t('nav.groupRecord'),
        run: () => navigate('/journal?new=1'),
      },
      {
        id: 'action-books-check',
        label: t('palette.runBooksCheck'),
        subtitle: t('palette.runBooksCheckSub'),
        icon: ShieldCheck,
        category: t('nav.groupReview'),
        run: () => {
          if (onRunBooksCheck) {
            onRunBooksCheck();
          } else {
            navigate('/reports?tab=books-check');
          }
        },
      },
      {
        id: 'nav-dashboard',
        label: t('nav.dashboard'),
        subtitle: t('dashboard.subtitle'),
        icon: LayoutDashboard,
        category: t('nav.groupReview'),
        run: () => navigate('/dashboard'),
      },
      {
        id: 'nav-journal',
        label: t('nav.journal'),
        subtitle: t('journal.subtitle'),
        icon: BookOpen,
        category: t('nav.groupRecord'),
        run: () => navigate('/journal'),
      },
      {
        id: 'nav-accounts',
        label: t('nav.accounts'),
        subtitle: t('accounts.subtitle'),
        icon: FolderTree,
        category: t('nav.groupSetup'),
        run: () => navigate('/accounts'),
      },
      {
        id: 'nav-ledger',
        label: t('nav.ledger'),
        subtitle: t('ledger.subtitle'),
        icon: Scale,
        category: t('nav.groupReview'),
        run: () => navigate('/ledger'),
      },
      {
        id: 'nav-reports',
        label: t('nav.reports'),
        subtitle: t('reports.subtitle'),
        icon: FileSpreadsheet,
        category: t('nav.groupReview'),
        run: () => navigate('/reports'),
      },
      {
        id: 'nav-settings',
        label: t('nav.settings'),
        subtitle: t('settings.subtitle'),
        icon: Settings,
        category: t('nav.groupSetup'),
        run: () => navigate('/settings'),
      },
      {
        id: 'nav-shelf',
        label: t('palette.openShelf'),
        subtitle: t('palette.openShelfSub'),
        icon: Library,
        category: t('nav.secondaryLinks'),
        run: () => navigate('/shelf'),
      },
      {
        id: 'nav-recurring',
        label: t('palette.navRecurring'),
        subtitle: t('palette.navRecurringSub'),
        icon: Repeat,
        category: t('nav.secondaryLinks'),
        run: () => navigate('/recurring'),
      },
      {
        id: 'action-theme',
        label: t('palette.toggleTheme'),
        subtitle: t('palette.toggleThemeSub'),
        icon: isDark ? Sun : Moon,
        category: t('settings.theme'),
        run: toggleTheme,
      },
    ];

    if (!q) return staticActions;

    const matchedEntries: PaletteItem[] = [];
    for (const e of entries) {
      if (matchedEntries.length >= 6) break;
      const hay =
        `${e.entryNumber} ${e.description} ${e.payeeVendor || ''} ${e.referenceNumber || ''} ${e.entryDate} ${e.entryNature || ''}`.toLowerCase();
      if (hay.includes(q)) {
        matchedEntries.push({
          id: `je-${e.id}`,
          label: `${e.entryNumber} · ${e.description}`,
          subtitle: `${e.entryDate}${e.payeeVendor ? ` · ${e.payeeVendor}` : ''}`,
          category: t('nav.journal'),
          meta: formatMoney(e.totalDebit, e.currency || activeCurrency),
          icon: BookOpen,
          run: () =>
            navigate(
              `/journal?q=${encodeURIComponent(e.entryNumber)}&entryId=${encodeURIComponent(e.id)}`
            ),
        });
      }
    }

    const matchedAccounts: PaletteItem[] = [];
    for (const acc of accounts) {
      if (matchedAccounts.length >= 6) break;
      const hay = `${acc.code} ${acc.name} ${acc.type} ${acc.description || ''}`.toLowerCase();
      if (hay.includes(q)) {
        matchedAccounts.push({
          id: `acc-${acc.id}`,
          label: `${acc.code} · ${acc.name}`,
          subtitle: `${t(`accountType.${acc.type}`)} · ${t(`normalBalance.${acc.normalBalance}`)}`,
          category: t('common.account'),
          meta: formatMoney(acc.currentBalance || 0, activeCurrency),
          icon: FolderTree,
          run: () => navigate(`/ledger?accountId=${encodeURIComponent(acc.id)}`),
        });
      }
    }

    const matchedLedger: PaletteItem[] = [];
    for (const e of entries) {
      if (e.status === 'voided' || matchedLedger.length >= 6) break;
      for (const l of (e.lines || []) as JournalLine[]) {
        if (matchedLedger.length >= 6) break;
        const amt = l.debit > 0 ? l.debit : l.credit;
        const amtStr = amt.toFixed(2);
        const hay =
          `${l.accountCode} ${l.accountName} ${l.lineDescription || ''} ${e.entryNumber} ${amtStr}`.toLowerCase();
        if (hay.includes(q)) {
          matchedLedger.push({
            id: `led-${e.id}-${l.id}`,
            label: `${l.accountCode} ${l.accountName}`,
            subtitle: `${e.entryNumber} · ${e.entryDate}${l.lineDescription ? ` · ${l.lineDescription}` : ''}`,
            category: t('nav.ledger'),
            meta: `${l.debit > 0 ? 'DR' : 'CR'} ${formatMoney(amt, e.currency || activeCurrency)}`,
            icon: Scale,
            run: () => navigate(`/ledger?accountId=${encodeURIComponent(l.accountId)}`),
          });
        }
      }
    }

    const matchedBooks: PaletteItem[] = [];
    for (const b of books) {
      if (matchedBooks.length >= 4) break;
      const hay = `${b.title} ${b.periodLabel} ${b.pagePrefix}`.toLowerCase();
      if (hay.includes(q)) {
        matchedBooks.push({
          id: `book-${b.id}`,
          label: b.title,
          subtitle: `${b.periodLabel} · Rev ${b.revisionNumber} - ${b.revisionStatus}`,
          category: t('nav.shelf'),
          icon: Library,
          run: () => navigate(`/books/${encodeURIComponent(b.id)}`),
        });
      }
    }

    const matchedStatic = staticActions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );

    return [
      ...matchedEntries,
      ...matchedAccounts,
      ...matchedLedger,
      ...matchedBooks,
      ...matchedStatic,
    ];
  }, [query, entries, accounts, books, navigate, onRunBooksCheck, isDark, toggleTheme, activeCurrency, t]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].run();
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={t('palette.ariaLabel')}
      alignClassName="items-start justify-center pt-16 sm:pt-20"
      panelClassName="w-full max-w-2xl"
    >
      <div className="relative w-full neo-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center px-3.5 py-2.5 neo-inset rounded-xl gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => refreshSearchIndex()}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('palette.placeholder')}
            aria-label={t('palette.ariaLabel')}
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              aria-label={t('common.close')}
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <span className="text-xs font-mono text-slate-400 px-2 py-0.5 neo-btn">ESC</span>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto space-y-1 pr-1">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">{t('palette.empty')}</div>
          ) : (
            filtered.map((action, idx) => {
              const Icon = action.icon;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={action.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    action.run();
                    onClose();
                  }}
                  className={`w-full min-h-[44px] p-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors ${
                    isActive
                      ? 'neo-inset text-slate-900 dark:text-white'
                      : 'hover:bg-black/5 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl neo-inset text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white block truncate">
                        {action.label}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 block truncate">
                        {action.subtitle}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-xs">
                    {action.meta && (
                      <span className="font-mono font-bold tabular-nums text-brand-600 dark:text-brand-400">
                        {action.meta}
                      </span>
                    )}
                    <span className="font-mono text-slate-400 hidden sm:inline">
                      {action.category}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
};
