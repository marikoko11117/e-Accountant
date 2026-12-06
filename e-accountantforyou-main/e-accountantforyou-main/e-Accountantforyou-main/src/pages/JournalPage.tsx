import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Camera,
  CheckCircle2,
  Hash,
  Loader2,
  Lock,
  Paperclip,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Sparkles,
  UploadCloud,
  X,
  XCircle,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { JournalDraftState, JournalEntry } from '../types/journal';
import { CreateJournalEntryInput } from '../services/journalService';
import JournalEntryModal, { EditorMode } from '../components/journal/JournalEntryModal';
import { PhysicalJournalBookModal } from '../components/journal/PhysicalJournalBookModal';
import { CsvImportModal } from '../components/journal/CsvImportModal';
import { ReceiptCameraCaptureModal } from '../components/journal/ReceiptCameraCaptureModal';
import { AccountCombobox } from '../components/journal/AccountCombobox';
import { EntryDetailDrawer } from '../components/journal/EntryDetailDrawer';
import { EmptyJournalState } from '../components/common/EmptyState';
import { JournalTemplateId, normalizeJournalTemplateId } from '../config/journalTemplates';
import { formatMoney, toCents } from '../utils/money';
import {
  formatDisplayDate,
  getCurrentMonthBounds,
  getCurrentYearBounds,
  getMonthPeriodBounds,
  todayLocalISO,
} from '../utils/dates';
import { useFiscalYearStartMonth, usePreferredDateFormat } from '../utils/userPreferences';
import { useBooksData } from '../hooks/useBooksData';

type StatusFilter = 'all' | 'posted' | 'voided';
type DatePreset = 'all' | 'this-month' | 'last-month' | 'this-year' | 'custom';

const PAGE_SIZE = 25;

export const JournalPage: React.FC = () => {
  const { t } = useLanguage();
  const [fiscalYearStartMonth] = useFiscalYearStartMonth();
  const [dateFormat] = usePreferredDateFormat();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    accounts,
    entries,
    stats,
    loading,
    error,
    refresh,
    createEntry,
    updateEntryMeta,
    correctEntry,
    voidEntry,
    seedAccounts,
  } = useBooksData();

  // Filter states
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');
  const [accountFilterId, setAccountFilterId] = useState<string>('');
  const [search, setSearch] = useState<string>(() => searchParams.get('q') || '');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  // Modals & Drawer state
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(
    () => searchParams.get('entryId') || null
  );
  const [showModal, setShowModal] = useState<boolean>(false);
  const [modalInitialMode, setModalInitialMode] = useState<EditorMode>('guided');
  const [modalTemplateId, setModalTemplateId] = useState<JournalTemplateId | null>(null);
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);
  const [activeDraft, setActiveDraft] = useState<JournalDraftState | null>(null);

  const [showCsvImport, setShowCsvImport] = useState<boolean>(false);
  const [showHeaderCamera, setShowHeaderCamera] = useState<boolean>(false);
  const [isPhysicalBookOpen, setIsPhysicalBookOpen] = useState<boolean>(false);
  const [isSeedingAccounts, setIsSeedingAccounts] = useState<boolean>(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  // Sync URL query params (?q=..., ?entryId=..., ?new=1&template=money-out)
  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam) setSearch(qParam);

    const entryIdParam = searchParams.get('entryId');
    if (entryIdParam) {
      setSelectedEntryId(entryIdParam);
    }
  }, [searchParams]);

  useEffect(() => {
    if (loading) return;
    const isNewParam = searchParams.get('new') === '1';
    if (!isNewParam) return;

    const templateParam = searchParams.get('template');
    if (accounts.length > 0) {
      setEditingEntry(null);
      setActiveDraft(null);
      setModalInitialMode('guided');
      setModalTemplateId(normalizeJournalTemplateId(templateParam) || 'money-out');
      setShowModal(true);

      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('new');
      nextParams.delete('template');
      setSearchParams(nextParams, { replace: true });
    }
  }, [loading, accounts.length, searchParams, setSearchParams]);

  // Reset pagination to 25 when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [statusFilter, datePreset, customFrom, customTo, accountFilterId, search]);

  const selectedEntry = useMemo(
    () => (selectedEntryId ? entries.find((e) => e.id === selectedEntryId) || null : null),
    [selectedEntryId, entries]
  );

  // Collect all archived account IDs referenced by existing entries for the account filter combobox
  const referencedAccountIds = useMemo(() => {
    const ids = new Set<string>();
    entries.forEach((e) => {
      (e.lines || []).forEach((l) => {
        if (l.accountId) ids.add(l.accountId);
      });
    });
    return Array.from(ids);
  }, [entries]);

  const dateBounds = useMemo((): { start: string; end: string } | null => {
    if (datePreset === 'all') return null;
    if (datePreset === 'this-month') return getCurrentMonthBounds();
    if (datePreset === 'last-month') {
      const now = new Date();
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return getMonthPeriodBounds(prev.getFullYear(), prev.getMonth());
    }
    if (datePreset === 'this-year') return getCurrentYearBounds(new Date(), fiscalYearStartMonth);
    return {
      start: customFrom || '',
      end: customTo || '',
    };
  }, [datePreset, customFrom, customTo, fiscalYearStartMonth]);

  const hasActiveFilters = Boolean(
    statusFilter !== 'all' ||
      datePreset !== 'all' ||
      accountFilterId ||
      search.trim()
  );

  const handleClearFilters = () => {
    setStatusFilter('all');
    setDatePreset('all');
    setCustomFrom('');
    setCustomTo('');
    setAccountFilterId('');
    setSearch('');
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) {
        return false;
      }

      if (dateBounds) {
        if (dateBounds.start && entry.entryDate < dateBounds.start) return false;
        if (dateBounds.end && entry.entryDate > dateBounds.end) return false;
      }

      if (accountFilterId) {
        const hasAccount = (entry.lines || []).some((l) => l.accountId === accountFilterId);
        if (!hasAccount) return false;
      }

      if (q) {
        const matches =
          entry.entryNumber.toLowerCase().includes(q) ||
          entry.description.toLowerCase().includes(q) ||
          (entry.payeeVendor || '').toLowerCase().includes(q) ||
          (entry.referenceNumber || '').toLowerCase().includes(q) ||
          (entry.notes || '').toLowerCase().includes(q) ||
          (entry.lines || []).some(
            (l) =>
              l.accountName.toLowerCase().includes(q) ||
              l.accountCode.toLowerCase().includes(q) ||
              (l.accountRef || '').toLowerCase().includes(q)
          );
        if (!matches) return false;
      }

      return true;
    });
  }, [entries, statusFilter, dateBounds, accountFilterId, search]);

  const visibleEntries = useMemo(
    () => filteredEntries.slice(0, visibleCount),
    [filteredEntries, visibleCount]
  );

  const handleOpenNew = (templateId: JournalTemplateId | null = null) => {
    if (accounts.length === 0) return;
    setEditingEntry(null);
    setActiveDraft(null);
    setModalInitialMode('guided');
    setModalTemplateId(templateId);
    setShowModal(true);
  };

  const handleCorrectFromDrawer = (entry: JournalEntry) => {
    if (entry.status === 'voided' || entry.isLocked || entry.auditStatus === 'Locked') return;
    setSelectedEntryId(null);
    setEditingEntry(entry);
    setActiveDraft(null);
    setModalInitialMode('manual');
    setModalTemplateId(null);
    setShowModal(true);
  };

  const handleDuplicateFromDrawer = (entry: JournalEntry) => {
    setSelectedEntryId(null);
    setEditingEntry(null);
    setModalInitialMode('manual');
    setModalTemplateId(null);
    setActiveDraft({
      bookId: entry.bookId,
      entryNature: entry.entryNature === 'reversing' ? 'operating' : entry.entryNature || 'operating',
      entryNumber: stats.nextEntryNumber,
      referenceNumber: entry.referenceNumber || '',
      entryDate: todayLocalISO(),
      description: entry.description,
      notes: entry.notes || '',
      lines: (entry.lines || []).map((l) => ({
        accountId: l.accountId,
        accountCode: l.accountCode,
        accountName: l.accountName,
        accountType: l.accountType,
        accountRef: l.accountRef,
        lineDescription: l.lineDescription || '',
        debit: l.debit,
        credit: l.credit,
      })),
      currency: entry.currency,
    });
    setShowModal(true);
  };

  const didOnlyMetaChange = (original: JournalEntry, next: CreateJournalEntryInput): boolean => {
    if (original.entryDate !== next.entryDate) return false;
    if ((original.entryNature || 'operating') !== (next.entryNature || 'operating')) return false;
    if ((original.referenceNumber || '') !== (next.referenceNumber || '')) return false;
    const origLines = original.lines || [];
    if (origLines.length !== next.lines.length) return false;
    for (let i = 0; i < origLines.length; i++) {
      const a = origLines[i];
      const b = next.lines[i];
      if (!a || !b) return false;
      if (a.accountId !== b.accountId) return false;
      if (toCents(a.debit) !== toCents(b.debit)) return false;
      if (toCents(a.credit) !== toCents(b.credit)) return false;
      if ((a.lineDescription || '').trim() !== (b.lineDescription || '').trim()) return false;
    }
    return true;
  };

  const handleSave = async (data: CreateJournalEntryInput) => {
    if (editingEntry) {
      if (editingEntry.status === 'posted' && didOnlyMetaChange(editingEntry, data)) {
        await updateEntryMeta(editingEntry.id, {
          description: data.description,
          notes: data.notes,
        });
      } else {
        await correctEntry(editingEntry.id, data);
      }
    } else {
      await createEntry(data);
    }
    setActiveDraft(null);
  };

  const handleBatchImport = async (batchEntries: CreateJournalEntryInput[]) => {
    for (const item of batchEntries) {
      await createEntry(item);
    }
  };

  const handleSeedStarterAccounts = async (preset: 'simple' | 'standard' = 'simple') => {
    setIsSeedingAccounts(true);
    setSeedError(null);
    try {
      await seedAccounts(preset);
    } catch (err) {
      setSeedError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setIsSeedingAccounts(false);
    }
  };

  const summaryText = t('journal.summaryLine')
    .replace('{posted}', String(stats.posted))
    .replace('{voided}', String(stats.voided))
    .replace('{next}', stats.nextEntryNumber);

  const resultsText = t('journal.resultsCount')
    .replace('{shown}', String(visibleEntries.length))
    .replace('{total}', String(filteredEntries.length));

  const noAccountsYet = !loading && !error && accounts.length === 0;

  return (
    <div className="space-y-5 pb-24 relative">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-brand-600 shrink-0" />
            <span>{t('nav.journal')}</span>
          </h1>
          {/* Single Summary Line replacing 4 KPI cards */}
          <p className="text-xs sm:text-sm font-mono text-slate-600 dark:text-slate-300">
            {summaryText}
          </p>
        </div>

        {/* Secondary actions only rendered once accounts exist */}
        {accounts.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              to="/recurring"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl liquid-glass border border-white/20 dark:border-white/10 hover:border-purple-500/40 text-xs font-bold text-purple-700 dark:text-purple-300 transition-all bubble-btn shadow-sm"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>{t('nav.recurring')}</span>
            </Link>

            <button
              type="button"
              onClick={() => setShowHeaderCamera(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl liquid-glass border border-white/20 dark:border-white/10 hover:border-emerald-500/40 text-xs font-bold text-emerald-700 dark:text-emerald-300 transition-all bubble-btn shadow-sm"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{t('nav.scan')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCsvImport(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl liquid-glass border border-white/20 dark:border-white/10 hover:border-brand-500/40 text-xs font-bold text-slate-700 dark:text-slate-200 transition-all bubble-btn shadow-sm"
            >
              <UploadCloud className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <span>{t('journal.importCsv')}</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenNew()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-md shadow-brand-500/20 transition-all bubble-btn"
            >
              <Plus className="w-4 h-4" />
              <span>{t('journal.newEntry')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Create your accounts first guard (shown before any New entry button) */}
      {noAccountsYet ? (
        <div className="neo-card rounded-3xl p-6 sm:p-8 border border-brand-200/60 dark:border-brand-800/40 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {t('journal.seedFirstTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {t('journal.seedFirstBody')}
              </p>
            </div>
          </div>

          {seedError && (
            <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              {seedError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleSeedStarterAccounts('simple')}
              disabled={isSeedingAccounts}
              className="neo-btn-primary px-5 py-2.5 text-xs font-bold inline-flex items-center gap-2 min-h-[44px]"
            >
              {isSeedingAccounts ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{t('accounts.seedSimple')}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSeedStarterAccounts('standard')}
              disabled={isSeedingAccounts}
              className="neo-btn px-4 py-2.5 text-xs font-semibold inline-flex items-center min-h-[44px]"
            >
              {t('accounts.seedFullAdvanced')}
            </button>

            <Link
              to="/accounts"
              className="neo-btn px-4 py-2.5 text-xs font-semibold inline-flex items-center min-h-[44px]"
            >
              {t('journal.goToAccounts')}
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="neo-card rounded-3xl p-4 space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_auto_minmax(220px,280px)] gap-3 items-center">
              {/* Text Search */}
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  aria-label={t('journal.searchPlaceholder')}
                  placeholder={t('journal.searchPlaceholder')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-8 py-2 text-xs rounded-xl neo-inset text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label={t('journal.filterClear')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Status Filter: All / Posted / Voided */}
              <div
                role="group"
                aria-label={t('common.status')}
                className="neo-inset p-1 inline-flex items-center gap-1 rounded-xl"
              >
                {(
                  [
                    { id: 'all', label: t('journal.filterStatusAll') },
                    { id: 'posted', label: t('status.posted') },
                    { id: 'voided', label: t('status.voided') },
                  ] as Array<{ id: StatusFilter; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={statusFilter === item.id}
                    onClick={() => setStatusFilter(item.id)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                      statusFilter === item.id
                        ? 'neo-btn-primary text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Date Presets */}
              <div>
                <select
                  aria-label={t('journal.entryDate')}
                  value={datePreset}
                  onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                  className="w-full min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="all">{t('journal.filterDateAll')}</option>
                  <option value="this-month">{t('journal.filterThisMonth')}</option>
                  <option value="last-month">{t('journal.filterLastMonth')}</option>
                  <option value="this-year">{t('journal.filterThisYear')}</option>
                  <option value="custom">{t('journal.filterCustom')}</option>
                </select>
              </div>

              {/* Account Filter */}
              <div>
                <AccountCombobox
                  value={accountFilterId}
                  accounts={accounts}
                  includeAccountIds={referencedAccountIds}
                  allowClear
                  clearLabel={t('journal.filterAccountAll')}
                  placeholder={t('journal.filterAccountAll')}
                  ariaLabel={t('journal.filterAccountAll')}
                  onChange={setAccountFilterId}
                />
              </div>
            </div>

            {/* Custom Date Range Inputs */}
            {datePreset === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label
                    htmlFor="journal-filter-from"
                    className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    {t('ledger.dateFrom')}
                  </label>
                  <input
                    id="journal-filter-from"
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="journal-filter-to"
                    className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    {t('ledger.dateTo')}
                  </label>
                  <input
                    id="journal-filter-to"
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}

            {/* Results Count + Clear Filters + Color/Text Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {resultsText}
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="font-bold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    {t('journal.filterClear')}
                  </button>
                )}
              </div>

              {/* Legend pairing color + explicit text labels */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-500 dark:text-slate-400">
                  {t('journal.legendLabel')}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                  <span>{t('journal.legendDebitDesc')}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700 dark:text-blue-300">
                  <span className="w-2 h-2 rounded-full bg-blue-500" aria-hidden="true" />
                  <span>{t('journal.legendCreditDesc')}</span>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{t('status.posted')}</span>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300">
                  <XCircle className="w-3 h-3" />
                  <span>{t('status.voided')}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Entries List (25 per page + Show more) */}
          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mr-2" />
              <span className="text-sm">{t('common.loading')}</span>
            </div>
          ) : error ? (
            <div className="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error || t('journal.loadError')}</span>
              </div>
              <button
                type="button"
                onClick={() => void refresh()}
                className="neo-btn px-3 py-1.5 font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('common.retry')}</span>
              </button>
            </div>
          ) : filteredEntries.length === 0 ? (
            <EmptyJournalState
              isFiltered={hasActiveFilters}
              onAction={() => handleOpenNew()}
              secondaryActionLabel={hasActiveFilters ? t('journal.filterClear') : t('journal.importCsv')}
              onSecondaryAction={() => {
                if (hasActiveFilters) handleClearFilters();
                else setShowCsvImport(true);
              }}
            />
          ) : (
            <div className="space-y-3">
              {visibleEntries.map((entry) => {
                const isVoided = entry.status === 'voided';
                const isLocked = Boolean(entry.isLocked || entry.auditStatus === 'Locked');

                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedEntryId(entry.id)}
                    className={`w-full text-left rounded-3xl liquid-glass border shadow-sm hover:shadow-md transition-all px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 focus:outline-none focus:ring-2 focus:ring-brand-500 ${
                      isVoided
                        ? 'border-rose-300/60 dark:border-rose-800/50 opacity-75'
                        : 'border-white/20 dark:border-white/10 hover:border-brand-400/50'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950 px-2.5 py-0.5 rounded-lg shrink-0">
                          {entry.entryNumber}
                        </span>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          {formatDisplayDate(entry.entryDate, dateFormat)}
                        </span>
                        {entry.correctsEntryId && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            {t('journal.correctedBadge')}
                          </span>
                        )}
                        {entry.referenceNumber && (
                          <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                            <Hash className="w-3 h-3" />
                            <span>{entry.referenceNumber}</span>
                          </span>
                        )}
                        {entry.attachmentUrl && (
                          <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                            <Paperclip className="w-3 h-3" />
                            <span>{t('journal.drawerAttachment')}</span>
                          </span>
                        )}
                        {entry.isRecurring && (
                          <span className="text-[11px] font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                            <Repeat className="w-3 h-3" />
                            <span className="capitalize">
                              {entry.recurringFrequency || t('nav.recurring')}
                            </span>
                          </span>
                        )}
                        {isLocked && !isVoided && (
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>{entry.auditStatus || 'Locked'}</span>
                          </span>
                        )}
                      </div>

                      <p
                        className={`text-sm font-semibold truncate ${
                          isVoided
                            ? 'line-through text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {entry.description}
                      </p>

                      {isVoided && entry.voidReason && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 truncate">
                          {t('journal.voidReasonPrefix')} {entry.voidReason}
                        </p>
                      )}
                    </div>

                    {/* Totals (color paired with text label) + Status badge (color paired with text label) */}
                    <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
                      <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                          <span className="font-sans text-[11px]">
                            {t('journal.debitLabel')}:
                          </span>
                          <span>{formatMoney(entry.totalDebit, entry.currency)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-300 font-semibold">
                          <span className="font-sans text-[11px]">
                            {t('journal.creditLabel')}:
                          </span>
                          <span>{formatMoney(entry.totalCredit, entry.currency)}</span>
                        </span>
                      </div>

                      {isVoided ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{t('status.voided')}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{t('status.posted')}</span>
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {filteredEntries.length > visibleEntries.length && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="neo-btn px-6 py-2.5 min-h-[44px] text-xs font-bold"
                  >
                    {t('journal.showMore').replace(
                      '{remaining}',
                      String(filteredEntries.length - visibleEntries.length)
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Floating Action Button (only when accounts exist) */}
      {accounts.length > 0 && (
        <button
          type="button"
          onClick={() => handleOpenNew()}
          aria-label={t('journal.newEntry')}
          className="fixed bottom-24 right-4 md:bottom-8 md:right-8 z-nav inline-flex items-center gap-2 px-5 py-3.5 sm:px-6 sm:py-4 rounded-full bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs sm:text-sm shadow-2xl shadow-brand-500/40 border-2 border-brand-300/40 transition-all bubble-btn hover:scale-105 active:scale-95"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
          <span>{t('journal.newEntry')}</span>
        </button>
      )}

      {/* Read-only Entry Detail Drawer (supports posted & voided entries) */}
      <EntryDetailDrawer
        entry={selectedEntry}
        allEntries={entries}
        isOpen={Boolean(selectedEntry)}
        onClose={() => setSelectedEntryId(null)}
        onUpdateMeta={async (entryId, updates) => {
          await updateEntryMeta(entryId, updates);
        }}
        onCorrectEntry={handleCorrectFromDrawer}
        onVoidEntry={async (entryId, reason) => {
          await voidEntry(entryId, reason);
        }}
        onDuplicateEntry={handleDuplicateFromDrawer}
      />

      {/* Journal Entry Modal */}
      {showModal && (
        <JournalEntryModal
          entry={editingEntry}
          initialDraft={activeDraft}
          initialMode={modalInitialMode}
          initialTemplateId={modalTemplateId}
          accounts={accounts}
          defaultEntryNumber={stats.nextEntryNumber}
          existingEntries={entries}
          onSave={handleSave}
          onSwitchToPhysicalLedger={(draft) => {
            setActiveDraft(draft);
            setShowModal(false);
            setIsPhysicalBookOpen(true);
          }}
          onClose={() => {
            setShowModal(false);
            setEditingEntry(null);
            setActiveDraft(null);
            setModalTemplateId(null);
          }}
        />
      )}

      {/* Physical Journal Book Modal */}
      <PhysicalJournalBookModal
        isOpen={isPhysicalBookOpen}
        onClose={() => {
          setIsPhysicalBookOpen(false);
          setActiveDraft(null);
        }}
        accounts={accounts}
        initialDraft={activeDraft}
        defaultEntryNumber={stats.nextEntryNumber}
        existingEntries={entries}
        onSwitchToStandardMode={(draft) => {
          setActiveDraft(draft);
          setIsPhysicalBookOpen(false);
          setModalInitialMode('manual');
          setShowModal(true);
        }}
        onSaveEntry={async (data) => {
          await handleSave(data);
          setIsPhysicalBookOpen(false);
          setActiveDraft(null);
        }}
      />

      {/* CSV Import Modal */}
      <CsvImportModal
        isOpen={showCsvImport}
        onClose={() => setShowCsvImport(false)}
        accounts={accounts}
        onImport={handleBatchImport}
      />

      {/* Header Direct Camera Capture Modal */}
      <ReceiptCameraCaptureModal
        isOpen={showHeaderCamera}
        onClose={() => setShowHeaderCamera(false)}
        onCapture={(dataUrl, fileName) => {
          setEditingEntry(null);
          setModalInitialMode('guided');
          setModalTemplateId('money-out');
          setActiveDraft({
            entryNumber: stats.nextEntryNumber,
            referenceNumber: `INV-${Date.now().toString().slice(-4)}`,
            entryDate: todayLocalISO(),
            description: 'Scanned Receipt Transaction',
            notes: `Attached scanned document: ${fileName}`,
            lines: [],
            attachmentUrl: dataUrl,
            attachmentName: fileName,
          });
          setShowModal(true);
        }}
      />
    </div>
  );
};

export default JournalPage;
