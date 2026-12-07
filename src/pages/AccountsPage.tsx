import React, { useState, useMemo } from 'react';
import {
  FolderTree,
  Plus,
  Search,
  CheckCircle2,
  Archive,
  RotateCcw,
  Sparkles,
  Loader2,
  Edit2,
  Trash2,
  CornerDownRight,
  ListTree,
  Table as TableIcon,
  Download,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useBooksData } from '../hooks/useBooksData';
import { Account, AccountType, ACCOUNT_TYPE_CONFIG } from '../types/account';
import {
  CONTRA_ACCOUNT_CODES,
  createAccount,
  updateAccount,
  archiveAccount,
  unarchiveAccount,
  checkAccountTransactions,
  deleteAccount,
  seedSimpleAccounts,
  seedStandardAccounts,
} from '../services/accountService';
import { AccountFormModal } from '../components/accounts/AccountFormModal';
import { AccountActionModal } from '../components/accounts/AccountActionModal';
import { SubfolderShelfView } from '../components/accounts/SubfolderShelfView';
import { exportAccountsToCSV } from '../utils/csvExport';
import { EmptyAccountsState } from '../components/common/EmptyState';
import { formatMoney, usePreferredCurrency } from '../utils/formatMoney';


// Account-type pills for the chart of accounts (tints follow the app's semantic colors)
const ACCOUNT_TYPE_BADGE: Record<keyof typeof ACCOUNT_TYPE_CONFIG, string> = {
  asset: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  liability: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  equity: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  income: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
  expense: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
};

export const AccountsPage: React.FC = () => {
  const { user, isDemo } = useAuth();
  const { t } = useLanguage();
  const [currency] = usePreferredCurrency();
  const {
    accounts,
    loading,
    error,
    refresh: refreshBooksData,
  } = useBooksData();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<AccountType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [viewMode, setViewMode] = useState<'shelves' | 'sheet'>('sheet');

  // Modal states
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [presetType, setPresetType] = useState<AccountType>('asset');

  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [actionTargetAccount, setActionTargetAccount] = useState<Account | null>(null);
  const [actionType, setActionType] = useState<'archive' | 'unarchive' | 'delete'>('archive');
  const [targetHasTransactions, setTargetHasTransactions] = useState(false);
  const [targetTransactionCount, setTargetTransactionCount] = useState(0);

  const [isSeeding, setIsSeeding] = useState(false);
  const [seedSuccessBanner, setSeedSuccessBanner] = useState(false);
  const [showAdvancedAccounts, setShowAdvancedAccounts] = useState(false);

  const handleSeedPreset = async (preset: 'simple' | 'standard') => {
    if (!user) return;
    try {
      setIsSeeding(true);
      if (preset === 'standard') {
        await seedStandardAccounts(user.uid, isDemo);
      } else {
        await seedSimpleAccounts(user.uid, isDemo);
      }
      await refreshBooksData();
      setSeedSuccessBanner(true);
      setTimeout(() => setSeedSuccessBanner(false), 5000);
    } catch (err) {
      console.error('Failed to seed accounts:', err);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleSaveAccount = async (
    data: Omit<Account, 'id' | 'currentBalance' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!user) return;
    if (editingAccount) {
      await updateAccount(user.uid, editingAccount.id, data, isDemo);
    } else {
      await createAccount(user.uid, data, isDemo);
    }
    await refreshBooksData();
  };

  const openEditModal = (acc: Account) => {
    setEditingAccount(acc);
    setPresetType(acc.type);
    setIsFormModalOpen(true);
  };

  const openNewModal = (_initialDigit?: string, accountType?: AccountType) => {
    setEditingAccount(null);
    setPresetType(accountType || 'asset');
    setIsFormModalOpen(true);
  };

  const openActionModal = async (acc: Account, type: 'archive' | 'unarchive' | 'delete') => {
    if (!user) return;
    setActionTargetAccount(acc);
    setActionType(type);

    if (type === 'delete') {
      const check = await checkAccountTransactions(user.uid, acc.id, isDemo);
      setTargetHasTransactions(check.hasTransactions);
      setTargetTransactionCount(check.transactionCount);
    } else {
      setTargetHasTransactions(false);
      setTargetTransactionCount(0);
    }

    setActionModalOpen(true);
  };

  const handleConfirmAction = async () => {
    if (!user || !actionTargetAccount) return;
    if (actionType === 'archive') {
      await archiveAccount(user.uid, actionTargetAccount.id, isDemo);
    } else if (actionType === 'unarchive') {
      await unarchiveAccount(user.uid, actionTargetAccount.id, isDemo);
    } else if (actionType === 'delete') {
      await deleteAccount(user.uid, actionTargetAccount.id, isDemo);
    }
    await refreshBooksData();
  };

  const { filteredAccounts, hiddenContraCount } = useMemo(() => {
    let hiddenCount = 0;
    const list = accounts.filter((acc) => {
      if (selectedType !== 'all' && acc.type !== selectedType) return false;
      if (statusFilter === 'active' && acc.status !== 'active') return false;
      if (statusFilter === 'archived' && acc.status !== 'archived') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesCode = acc.code.toLowerCase().includes(q);
        const matchesName = acc.name.toLowerCase().includes(q);
        const matchesDesc = (acc.description || '').toLowerCase().includes(q);
        if (!matchesCode && !matchesName && !matchesDesc) return false;
      }
      if (!showAdvancedAccounts && CONTRA_ACCOUNT_CODES.has(acc.code)) {
        hiddenCount += 1;
        return false;
      }
      return true;
    });
    return { filteredAccounts: list, hiddenContraCount: hiddenCount };
  }, [accounts, selectedType, statusFilter, searchQuery, showAdvancedAccounts]);

  // Hierarchical flat sheet order: root accounts followed cleanly by indented child accounts
  const sheetRows = useMemo(() => {
    const childMap = new Map<string, Account[]>();
    const roots: Account[] = [];

    for (const acc of filteredAccounts) {
      if (acc.parentAccountId && filteredAccounts.some((p) => p.id === acc.parentAccountId)) {
        const list = childMap.get(acc.parentAccountId) || [];
        list.push(acc);
        childMap.set(acc.parentAccountId, list);
      } else {
        roots.push(acc);
      }
    }

    const ordered: Array<{ account: Account; isChild: boolean }> = [];
    for (const root of roots) {
      ordered.push({ account: root, isChild: false });
      for (const child of childMap.get(root.id) || []) {
        ordered.push({ account: child, isChild: true });
      }
    }
    return ordered;
  }, [filteredAccounts]);

  const registerTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const acc of filteredAccounts) {
      if (acc.normalBalance === 'debit') debit += acc.currentBalance || 0;
      else credit += acc.currentBalance || 0;
    }
    return { debit, credit };
  }, [filteredAccounts]);

  const stats = useMemo(() => {
    const total = accounts.length;
    const active = accounts.filter((a) => a.status === 'active').length;
    const assets = accounts.filter((a) => a.type === 'asset').length;
    const liabilities = accounts.filter((a) => a.type === 'liability').length;
    const equity = accounts.filter((a) => a.type === 'equity').length;
    const income = accounts.filter((a) => a.type === 'income').length;
    const expenses = accounts.filter((a) => a.type === 'expense').length;
    return { total, active, assets, liabilities, equity, income, expenses };
  }, [accounts]);

  const typeTabs: { key: AccountType | 'all'; labelKey: string }[] = [
    { key: 'all', labelKey: 'common.all' },
    { key: 'asset', labelKey: 'accountType.asset' },
    { key: 'liability', labelKey: 'accountType.liability' },
    { key: 'equity', labelKey: 'accountType.equity' },
    { key: 'income', labelKey: 'accountType.income' },
    { key: 'expense', labelKey: 'accountType.expense' },
  ];

  return (
    <div className="space-y-6 pb-16">
      {error && (
        <div className="neo-inset p-3.5 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void refreshBooksData()}
            className="neo-btn px-3 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-200 shrink-0"
          >
            {t('common.retry')}
          </button>
        </div>
      )}

      {seedSuccessBanner && (
        <div className="neo-inset p-4 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-semibold">{t('accounts.seedSuccess')}</span>
          </div>
          <button
            type="button"
            onClick={() => setSeedSuccessBanner(false)}
            aria-label={t('accounts.dismissAria')}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg"
          >
            ✕
          </button>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200/70 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white flex items-center space-x-2.5">
            <FolderTree className="w-6 h-6 text-brand-600" />
            <span>{t('accounts.title')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('accounts.summaryLine')
              .replace('{total}', String(stats.total))
              .replace('{active}', String(stats.active))
              .replace('{assets}', String(stats.assets))
              .replace('{liabilities}', String(stats.liabilities))
              .replace('{equity}', String(stats.equity))
              .replace('{income}', String(stats.income))
              .replace('{expenses}', String(stats.expenses))}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {accounts.length === 0 && (
            <>
              <button
                type="button"
                onClick={() => void handleSeedPreset('simple')}
                disabled={isSeeding}
                className="neo-btn min-h-[40px] inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-semibold text-brand-600 dark:text-brand-400 disabled:opacity-60"
              >
                {isSeeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{t('accounts.seedSimple')}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSeedPreset('standard')}
                disabled={isSeeding}
                className="neo-btn min-h-[40px] inline-flex items-center space-x-2 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-60"
              >
                <span>{t('accounts.seedFullAdvanced')}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => exportAccountsToCSV(filteredAccounts, currency)}
            disabled={filteredAccounts.length === 0}
            title={t('accounts.exportCsv')}
            className="neo-btn min-h-[40px] inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{t('accounts.exportCsv')}</span>
          </button>

          <button
            type="button"
            onClick={() => openNewModal()}
            className="neo-btn-primary inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-bold"
          >
            <Plus className="w-4 h-4" />
            <span>{t('accounts.newAccount')}</span>
          </button>
        </div>
      </div>

      {/* Slim Neomorphic Filter & View Toolbar */}
      <div className="neo-card p-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="neo-inset p-1 flex flex-wrap items-center gap-1 w-fit">
          {typeTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSelectedType(tab.key)}
              className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                selectedType === tab.key
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t(tab.labelKey as Parameters<typeof t>[0])}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('accounts.searchPlaceholder')}
              className="w-full neo-inset pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            aria-label={t('accounts.filterStatusAria')}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'archived')}
            className="neo-inset min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
          >
            <option value="active">{t('accounts.filterActive')}</option>
            <option value="archived">{t('accounts.filterArchived')}</option>
            <option value="all">{t('accounts.filterAll')}</option>
          </select>

          <div className="neo-inset p-1 inline-flex items-center space-x-1">
            <button
              type="button"
              onClick={() => setViewMode('sheet')}
              title={t('accounts.sheetView')}
              className={`inline-flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-semibold ${
                viewMode === 'sheet'
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('accounts.sheetView')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('shelves')}
              title={t('accounts.seriesView')}
              className={`inline-flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-semibold ${
                viewMode === 'shelves'
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <ListTree className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('accounts.seriesView')}</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 px-2.5 py-1.5 min-h-[40px] rounded-xl neo-inset text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showAdvancedAccounts}
              onChange={(e) => setShowAdvancedAccounts(e.target.checked)}
              className="w-3.5 h-3.5 rounded text-brand-600 focus:ring-brand-500"
            />
            <span>{t('accounts.showAdvanced')}</span>
          </label>
        </div>
      </div>

      {!showAdvancedAccounts && hiddenContraCount > 0 && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl neo-inset text-xs text-slate-500 dark:text-slate-400">
          <span>
            {t('accounts.hiddenAdvancedHint').replace('{count}', String(hiddenContraCount))}
          </span>
          <button
            type="button"
            onClick={() => setShowAdvancedAccounts(true)}
            className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
          >
            {t('accounts.showAdvanced')}
          </button>
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <div className="neo-card p-12 text-center">
          <Loader2 className="w-6 h-6 text-brand-500 animate-spin mx-auto mb-2" />
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('common.loading')}</p>
        </div>
      ) : filteredAccounts.length === 0 ? (
        <EmptyAccountsState
          description={t('accounts.seedSimpleDesc')}
          onAction={() => openNewModal()}
          secondaryActionLabel={isSeeding ? t('common.loading') : t('accounts.seedSimple')}
          onSecondaryAction={() => void handleSeedPreset('simple')}
          secondaryDisabled={isSeeding}
          extraActionLabel={isSeeding ? undefined : t('accounts.seedFullAdvanced')}
          onExtraAction={() => void handleSeedPreset('standard')}
          extraDisabled={isSeeding}
        />
      ) : viewMode === 'shelves' ? (
        <SubfolderShelfView
          accounts={filteredAccounts}
          currency={currency}
          onEdit={openEditModal}
          onAction={openActionModal}
          onNewSubAccount={openNewModal}
        />
      ) : (
        /* Chart of accounts register */
        <div className="neo-card p-3 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-3">
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white tracking-tight">
                {t('accounts.title')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('accounts.sheetView')}</p>
            </div>
            <span className="neo-pill-inset px-3 py-1 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              {filteredAccounts.length} · 1000–5999
            </span>
          </div>

          <div className="neo-inset overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] border-collapse text-xs">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-300/50 dark:border-slate-600/40">
                    <th className="py-3 px-4 text-left font-semibold w-32">{t('accounts.type')}</th>
                    <th className="py-3 px-3 text-left font-semibold">{t('common.account')}</th>
                    <th className="py-3 px-3 text-center font-semibold w-20">{t('accounts.code')}</th>
                    <th className="py-3 px-3 text-right font-semibold w-32">{t('journal.debitLabel')}</th>
                    <th className="py-3 px-3 text-right font-semibold w-32">{t('journal.creditLabel')}</th>
                    <th className="py-3 px-3 text-center font-semibold w-28">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sheetRows.map(({ account: acc, isChild }) => {
                    const isDebitNormal = acc.normalBalance === 'debit';
                    const isArchived = acc.status === 'archived';
                    const balance = acc.currentBalance || 0;
                    const formattedBal = formatMoney(balance, currency);
                    const amountTone = (colored: string) =>
                      balance === 0 ? 'text-slate-400 dark:text-slate-500' : colored;

                    return (
                      <tr
                        key={acc.id}
                        className={`border-t border-slate-200/60 dark:border-slate-700/40 first:border-t-0 hover:bg-white/60 dark:hover:bg-white/5 transition-colors ${
                          isArchived ? 'opacity-55' : ''
                        }`}
                      >
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              ACCOUNT_TYPE_BADGE[acc.type]
                            }`}
                          >
                            {t(ACCOUNT_TYPE_CONFIG[acc.type].labelKey as Parameters<typeof t>[0])}
                          </span>
                        </td>

                        <td className={`py-3 px-3 ${isChild ? 'pl-8' : ''}`}>
                          <div className="flex items-center gap-1.5">
                            {isChild && <CornerDownRight className="w-3 h-3 text-slate-400 shrink-0" />}
                            <span className="font-semibold text-[13px] text-slate-900 dark:text-white">
                              {acc.name}
                            </span>
                            {isArchived && (
                              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 ml-1">
                                {t('common.archive')}
                              </span>
                            )}
                          </div>
                          {acc.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                              {acc.description}
                            </p>
                          )}
                        </td>

                        <td className="py-3 px-3 text-center font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {acc.code}
                        </td>

                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${amountTone(
                            'text-emerald-700 dark:text-emerald-400'
                          )}`}
                        >
                          {isDebitNormal ? formattedBal : ''}
                        </td>

                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${amountTone(
                            'text-sky-600 dark:text-sky-400'
                          )}`}
                        >
                          {!isDebitNormal ? formattedBal : ''}
                        </td>

                        <td className="py-3 px-2 text-center">
                          <div className="inline-flex items-center justify-center space-x-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(acc)}
                              title={t('common.edit')}
                              aria-label={t('accounts.editAria').replace('{name}', acc.name)}
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {acc.status === 'active' ? (
                              <button
                                type="button"
                                onClick={() => openActionModal(acc, 'archive')}
                                title={t('common.archive')}
                                aria-label={t('accounts.archiveAria').replace('{name}', acc.name)}
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-amber-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openActionModal(acc, 'unarchive')}
                                title={t('common.unarchive')}
                                aria-label={t('accounts.unarchiveAria').replace('{name}', acc.name)}
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-emerald-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openActionModal(acc, 'delete')}
                              title={t('common.delete')}
                              aria-label={t('accounts.deleteAria').replace('{name}', acc.name)}
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-3 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">{t('common.total')}</span>
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums font-semibold">
              <span className="neo-pill-inset px-3 py-1 text-emerald-700 dark:text-emerald-400">
                {t('journal.debitLabel')} {formatMoney(registerTotals.debit, currency)}
              </span>
              <span className="neo-pill-inset px-3 py-1 text-sky-600 dark:text-sky-400">
                {t('journal.creditLabel')} {formatMoney(registerTotals.credit, currency)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Account Create/Edit Form Modal */}
      <AccountFormModal
        isOpen={isFormModalOpen}
        onClose={() => {
          setIsFormModalOpen(false);
          setEditingAccount(null);
        }}
        onSave={handleSaveAccount}
        editingAccount={editingAccount}
        existingAccounts={accounts}
        defaultType={presetType}
      />

      {/* Account Action (Archive / Unarchive / Delete) Modal */}
      <AccountActionModal
        isOpen={actionModalOpen}
        onClose={() => {
          setActionModalOpen(false);
          setActionTargetAccount(null);
        }}
        account={actionTargetAccount}
        actionType={actionType}
        hasTransactions={targetHasTransactions}
        transactionCount={targetTransactionCount}
        onConfirm={handleConfirmAction}
        onSwitchToArchive={() => {
          setActionType('archive');
          setTargetHasTransactions(false);
        }}
      />
    </div>
  );
};
