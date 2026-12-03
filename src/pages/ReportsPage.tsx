import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileSpreadsheet,
  Scale,
  TrendingUp,
  Landmark,
  Lock,
  Unlock,
  Percent,
  Loader2,
  Maximize2,
  Minimize2,
  X,
  Download,
  Paperclip,
  AlertCircle,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  Printer,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  getPeriodLocks,
  createPeriodLock,
  toggleLockPeriod,
  PeriodLock,
} from '../services/closingService';
import {
  computeTrialBalance,
  computeIncomeStatementFromEntries,
  computeBalanceSheetAsOf,
  computeComparativePeriodsFromEntries,
  TrialBalanceStage,
  buildClosingEntryPlan,
  isPermanentAccount,
} from '../utils/financialCalculations';
import { HealthPeriod, getHealthPeriodBounds } from '../utils/financialHealth';
import { AccountDrillDownRow } from '../components/reports/AccountDrillDownRow';
import { EmptyReportsState } from '../components/common/EmptyState';
import { BooksCheckPanel } from '../components/common/BooksCheckPanel';
import { Modal } from '../components/common/Modal';
import {
  formatAccountingCredit,
  formatMoney,
  getCurrencySymbol,
  usePreferredCurrency,
} from '../utils/money';
import {
  todayLocalISO,
  currentMonthLocalISO,
  formatDisplayDate,
  formatLocalDateISO,
  getFiscalYearBoundsForDate,
  getMonthPeriodBounds,
  getYearPeriodBounds,
} from '../utils/dates';
import { useFiscalYearStartMonth, usePreferredDateFormat } from '../utils/userPreferences';
import { useBooksData } from '../hooks/useBooksData';
import { TranslationKey } from '../locales/translations';

type ReportTab =
  | 'trial-balance'
  | 'income-statement'
  | 'balance-sheet'
  | 'comparative'
  | 'closing'
  | 'books-check';

const VALID_TABS: ReportTab[] = [
  'trial-balance',
  'income-statement',
  'balance-sheet',
  'comparative',
  'closing',
  'books-check',
];

const PERIOD_OPTIONS: Array<{ id: HealthPeriod; labelKey: TranslationKey }> = [
  { id: 'this-month', labelKey: 'health.periodThisMonth' },
  { id: 'last-3-months', labelKey: 'health.periodLast3Months' },
  { id: 'this-year', labelKey: 'health.periodThisYear' },
  { id: 'all-time', labelKey: 'health.periodAllTime' },
];

function escapeCsvCell(value: string | number | null | undefined): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function getComparativeWindows(
  period: HealthPeriod,
  refDate: Date = new Date(),
  fiscalStartMonth = 1
): {
  currentStart: string;
  currentEnd: string;
  priorStart: string;
  priorEnd: string;
} {
  const y = refDate.getFullYear();
  const m = refDate.getMonth();

  if (period === 'this-month') {
    const curr = getMonthPeriodBounds(y, m);
    const prev = getMonthPeriodBounds(y, m - 1);
    return {
      currentStart: curr.start,
      currentEnd: curr.end,
      priorStart: prev.start,
      priorEnd: prev.end,
    };
  }

  if (period === 'last-3-months') {
    const currentStart = formatLocalDateISO(new Date(y, m - 2, 1));
    const currentEnd = getMonthPeriodBounds(y, m).end;
    const priorStart = formatLocalDateISO(new Date(y, m - 5, 1));
    const priorEnd = formatLocalDateISO(new Date(y, m - 2, 0));
    return { currentStart, currentEnd, priorStart, priorEnd };
  }

  // 'this-year' or 'all-time' -> current fiscal year vs prior fiscal year
  const currYear = getFiscalYearBoundsForDate(refDate, fiscalStartMonth);
  const prevYear = getYearPeriodBounds(currYear.startYear - 1, fiscalStartMonth);
  return {
    currentStart: currYear.start,
    currentEnd: currYear.end,
    priorStart: prevYear.start,
    priorEnd: prevYear.end,
  };
}

export const ReportsPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [activeCurrency] = usePreferredCurrency();
  const [fiscalYearStartMonth] = useFiscalYearStartMonth();
  const [dateFormat] = usePreferredDateFormat();
  const currencySymbol = getCurrencySymbol(activeCurrency);
  const { accounts, entries, loading, error, refresh, createEntry } = useBooksData();

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab') as ReportTab | null;

  const [activeTab, setActiveTab] = useState<ReportTab>(() =>
    requestedTab && VALID_TABS.includes(requestedTab) ? requestedTab : 'trial-balance'
  );

  useEffect(() => {
    if (requestedTab && VALID_TABS.includes(requestedTab) && requestedTab !== activeTab) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab, activeTab]);

  // Mark report viewed for Dashboard's 3-step first-run checklist
  useEffect(() => {
    try {
      window.localStorage?.setItem('e_accountant_viewed_report', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSelectTab = (tab: ReportTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const [period, setPeriod] = useState<HealthPeriod>('this-month');
  const [asOfDate, setAsOfDate] = useState<string>(() => todayLocalISO());

  const [periodLocks, setPeriodLocks] = useState<PeriodLock[]>([]);
  const [expandedAccountIds, setExpandedAccountIds] = useState<Set<string>>(new Set());
  const [previewAttachment, setPreviewAttachment] = useState<{ url: string; name: string } | null>(
    null
  );

  const [newLockName, setNewLockName] = useState(() => `Month-End Close: ${currentMonthLocalISO()}`);
  const [newLockDate, setNewLockDate] = useState(() => todayLocalISO());
  const [newLockNotes, setNewLockNotes] = useState('');

  const [comparativeVarianceMode, setComparativeVarianceMode] = useState<'amount' | 'percent'>(
    'percent'
  );
  const [trialBalanceStage, setTrialBalanceStage] = useState<TrialBalanceStage>('all');
  const [closingLabel, setClosingLabel] = useState(() => `Period Close ${currentMonthLocalISO()}`);
  const [closingDate, setClosingDate] = useState(() => todayLocalISO());
  const [isPostingClosing, setIsPostingClosing] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setPeriodLocks(getPeriodLocks(user.uid));
    }
  }, [user]);

  const periodBounds = useMemo(
    () => getHealthPeriodBounds(period, undefined, fiscalYearStartMonth),
    [period, fiscalYearStartMonth]
  );
  const comparativeWindows = useMemo(
    () => getComparativeWindows(period, new Date(), fiscalYearStartMonth),
    [period, fiscalYearStartMonth]
  );

  const trialBalance = useMemo(
    () => computeTrialBalance(accounts, entries, trialBalanceStage),
    [accounts, entries, trialBalanceStage]
  );

  const closingPlan = useMemo(
    () => buildClosingEntryPlan(accounts, entries, closingLabel),
    [accounts, entries, closingLabel]
  );

  const incomeStatement = useMemo(
    () =>
      computeIncomeStatementFromEntries(
        accounts,
        entries,
        periodBounds?.start,
        periodBounds?.end
      ),
    [accounts, entries, periodBounds]
  );

  const balanceSheet = useMemo(
    () => computeBalanceSheetAsOf(accounts, entries, asOfDate || undefined),
    [accounts, entries, asOfDate]
  );

  const comparativeData = useMemo(
    () =>
      computeComparativePeriodsFromEntries(
        accounts,
        entries,
        comparativeWindows.currentStart,
        comparativeWindows.currentEnd,
        comparativeWindows.priorStart,
        comparativeWindows.priorEnd
      ),
    [accounts, entries, comparativeWindows]
  );

  const toggleAccountExpand = (accId: string) => {
    setExpandedAccountIds((prev) => {
      const next = new Set(prev);
      if (next.has(accId)) next.delete(accId);
      else next.add(accId);
      return next;
    });
  };

  const isAllIncomeExpanded = useMemo(() => {
    const ids = [
      ...incomeStatement.revenues.map((r) => r.account.id),
      ...incomeStatement.costOfSales.map((c) => c.account.id),
      ...incomeStatement.expenses.map((e) => e.account.id),
    ];
    return ids.length > 0 && ids.every((id) => expandedAccountIds.has(id));
  }, [incomeStatement, expandedAccountIds]);

  const toggleExpandAllIncome = () => {
    const ids = [
      ...incomeStatement.revenues.map((r) => r.account.id),
      ...incomeStatement.costOfSales.map((c) => c.account.id),
      ...incomeStatement.expenses.map((e) => e.account.id),
    ];
    setExpandedAccountIds((prev) => {
      const next = new Set(prev);
      if (isAllIncomeExpanded) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const isAllBSExpanded = useMemo(() => {
    const ids = [
      ...balanceSheet.assets.map((a) => a.account.id),
      ...balanceSheet.liabilities.map((l) => l.account.id),
      ...balanceSheet.equity.map((eq) => eq.account.id),
    ];
    return ids.length > 0 && ids.every((id) => expandedAccountIds.has(id));
  }, [balanceSheet, expandedAccountIds]);

  const toggleExpandAllBalanceSheet = () => {
    const ids = [
      ...balanceSheet.assets.map((a) => a.account.id),
      ...balanceSheet.liabilities.map((l) => l.account.id),
      ...balanceSheet.equity.map((eq) => eq.account.id),
    ];
    setExpandedAccountIds((prev) => {
      const next = new Set(prev);
      if (isAllBSExpanded) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handlePostClosingEntry = async () => {
    if (!user || !closingPlan.canClose) return;
    setIsPostingClosing(true);
    setActionFeedback(null);
    try {
      await createEntry({
        entryDate: closingDate,
        referenceNumber: `CLOSE-${closingDate}`,
        description: closingPlan.description,
        notes: `Closed ${closingPlan.temporaryAccountCount} temporary account(s) into ${closingPlan.targetEquityAccount?.name || 'Retained Earnings'}.`,
        entryNature: 'closing',
        lines: closingPlan.lines,
        currency: activeCurrency,
      });
      setActionFeedback({
        type: 'success',
        message: `${closingPlan.description} — ${closingPlan.temporaryAccountCount} -> ${closingPlan.targetEquityAccount?.name || ''}`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('common.error');
      setActionFeedback({ type: 'error', message: msg });
    } finally {
      setIsPostingClosing(false);
    }
  };

  const handleCreateLock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const updated = createPeriodLock(user.uid, newLockName, newLockDate, newLockNotes);
    setPeriodLocks(updated);
    setNewLockName('');
    setActionFeedback({
      type: 'success',
      message: t('reports.lockedThrough').replace('{date}', newLockDate),
    });
  };

  const handleToggleLock = (lockId: string, currentStatus: boolean) => {
    if (!user) return;
    const updated = toggleLockPeriod(user.uid, lockId, !currentStatus);
    setPeriodLocks(updated);
  };

  const handleExportCsv = () => {
    const rows: string[][] = [];
    const dateStamp = todayLocalISO();

    if (activeTab === 'trial-balance') {
      rows.push(['Code', 'Account Name', 'Type', 'Class', `Debit (${activeCurrency})`, `Credit (${activeCurrency})`]);
      for (const item of trialBalance.items) {
        rows.push([
          item.account.code,
          item.account.name,
          item.account.type,
          isPermanentAccount(item.account) ? 'Permanent' : 'Temporary',
          item.debit.toFixed(2),
          item.credit.toFixed(2),
        ]);
      }
      rows.push(['', 'TOTAL', '', '', trialBalance.totalDebit.toFixed(2), trialBalance.totalCredit.toFixed(2)]);
    } else if (activeTab === 'income-statement') {
      rows.push(['Section', 'Code', 'Account Name', `Amount (${activeCurrency})`]);
      for (const r of incomeStatement.revenues) {
        rows.push(['Revenue', r.account.code, r.account.name, r.amount.toFixed(2)]);
      }
      rows.push(['Total Revenue', '', '', incomeStatement.totalRevenue.toFixed(2)]);
      for (const c of incomeStatement.costOfSales) {
        rows.push(['COGS', c.account.code, c.account.name, c.amount.toFixed(2)]);
      }
      if (incomeStatement.costOfSales.length > 0) {
        rows.push(['Gross Profit', '', '', incomeStatement.grossProfit.toFixed(2)]);
      }
      for (const e of incomeStatement.expenses) {
        rows.push(['Expense', e.account.code, e.account.name, e.amount.toFixed(2)]);
      }
      rows.push(['Total Expenses', '', '', incomeStatement.totalExpenses.toFixed(2)]);
      rows.push(['Net Income', '', '', incomeStatement.netIncome.toFixed(2)]);
    } else if (activeTab === 'balance-sheet') {
      rows.push(['Section', 'Code', 'Account Name', `Amount (${activeCurrency})`]);
      for (const a of balanceSheet.assets) {
        rows.push(['Asset', a.account.code, a.account.name, a.amount.toFixed(2)]);
      }
      rows.push(['Total Assets', '', '', balanceSheet.totalAssets.toFixed(2)]);
      for (const l of balanceSheet.liabilities) {
        rows.push(['Liability', l.account.code, l.account.name, l.amount.toFixed(2)]);
      }
      rows.push(['Total Liabilities', '', '', balanceSheet.totalLiabilities.toFixed(2)]);
      for (const eq of balanceSheet.equity) {
        rows.push(['Equity', eq.account.code, eq.account.name, eq.amount.toFixed(2)]);
      }
      rows.push(['Cumulative Net Income', '', '', balanceSheet.currentPeriodNetIncome.toFixed(2)]);
      rows.push(['Total Equity', '', '', balanceSheet.totalEquity.toFixed(2)]);
      rows.push(['Total Liabilities + Equity', '', '', balanceSheet.totalLiabilitiesAndEquity.toFixed(2)]);
    } else if (activeTab === 'comparative') {
      rows.push([
        'Code',
        'Account Name',
        `Prior (${comparativeWindows.priorStart}..${comparativeWindows.priorEnd})`,
        `Current (${comparativeWindows.currentStart}..${comparativeWindows.currentEnd})`,
        `Change (${activeCurrency})`,
        'Change (%)',
      ]);
      for (const row of comparativeData) {
        rows.push([
          row.account.code,
          row.account.name,
          row.prior.toFixed(2),
          row.current.toFixed(2),
          row.variance.toFixed(2),
          row.pct === null ? '' : `${row.pct.toFixed(1)}%`,
        ]);
      }
    } else {
      rows.push(['Entry #', 'Date', 'Status', 'Description', `Debit (${activeCurrency})`, `Credit (${activeCurrency})`]);
      for (const e of entries) {
        rows.push([
          e.entryNumber,
          e.entryDate,
          e.status,
          e.description,
          e.totalDebit.toFixed(2),
          e.totalCredit.toFixed(2),
        ]);
      }
    }

    const csvText = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Report_${activeTab}_${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: ReportTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'trial-balance', label: t('reports.tabTrialBalance'), icon: Scale },
    { id: 'income-statement', label: t('reports.tabIncomeStatement'), icon: TrendingUp },
    { id: 'balance-sheet', label: t('reports.tabBalanceSheet'), icon: Landmark },
    { id: 'comparative', label: t('reports.tabComparative'), icon: Percent },
    { id: 'closing', label: t('reports.tabClosing'), icon: Lock },
    { id: 'books-check', label: t('reports.tabBooksCheck'), icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6 pb-20 sm:pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white flex items-center space-x-2">
            <FileSpreadsheet className="w-6 h-6 text-brand-600" />
            <span>{t('reports.title')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('reports.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading}
            className="neo-btn min-h-[44px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-bold disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('reports.exportCsv')}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={loading}
            className="neo-btn-primary min-h-[44px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-bold disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t('reports.print')}</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl neo-inset overflow-x-auto no-print"
        role="tablist"
        aria-label={t('reports.title')}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelectTab(tab.id)}
              className={`min-h-[40px] inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                isActive
                  ? 'neo-btn-primary'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Contextual Date / Period Bar */}
      {(activeTab === 'income-statement' || activeTab === 'comparative') && (
        <div className="neo-inset p-1 flex flex-wrap items-center gap-1 w-fit no-print">
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'neo-btn-primary'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t(opt.labelKey)}
              </button>
            );
          })}
        </div>
      )}

      {activeTab === 'balance-sheet' && (
        <div className="flex flex-wrap items-center gap-3 no-print">
          <label
            htmlFor="reports-as-of-date"
            className="text-xs font-bold text-slate-600 dark:text-slate-300"
          >
            {t('reports.asOfDate')}
          </label>
          <input
            id="reports-as-of-date"
            type="date"
            value={asOfDate}
            onChange={(e) => setAsOfDate(e.target.value)}
            className="min-h-[40px] px-3 py-1.5 text-xs rounded-xl neo-inset text-slate-900 dark:text-slate-100"
          />
        </div>
      )}

      {actionFeedback && (
        <div
          className={`flex items-center justify-between px-4 py-3 rounded-xl text-xs font-semibold neo-inset border no-print ${
            actionFeedback.type === 'success'
              ? 'text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
              : 'text-rose-600 dark:text-rose-400 border-rose-500/30'
          }`}
        >
          <span>{actionFeedback.message}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="min-h-[36px] min-w-[36px] p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center"
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Report Card */}
      <div className="p-5 sm:p-6 rounded-3xl neo-card space-y-6">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin mr-2" />
            <span className="text-sm font-semibold">{t('common.loading')}</span>
          </div>
        ) : error ? (
          <div className="p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error || t('reports.loadError')}</span>
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              className="neo-btn min-h-[40px] px-3 py-1.5 font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('common.retry')}</span>
            </button>
          </div>
        ) : accounts.length === 0 &&
          entries.length === 0 &&
          activeTab !== 'books-check' ? (
          <EmptyReportsState
            actionLabel={t('dashboard.quickNewEntry')}
            actionTo="/journal?new=1"
            secondaryActionLabel={t('nav.accounts')}
            secondaryActionTo="/accounts"
          />
        ) : (
          <>
            {/* 1. Trial Balance */}
            {activeTab === 'trial-balance' && (
              <div className="space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {t('reports.tabTrialBalance')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('reports.trialBalanceDesc')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 no-print">
                    <div className="flex items-center p-1 rounded-xl neo-inset">
                      {(
                        [
                          { id: 'all', label: t('reports.stageAll') },
                          { id: 'unadjusted', label: t('reports.stageUnadjusted') },
                          { id: 'adjusted', label: t('reports.stageAdjusted') },
                          { id: 'post-closing', label: t('reports.stagePostClosing') },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setTrialBalanceStage(st.id)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                            trialBalanceStage === st.id
                              ? 'neo-btn-primary'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>

                    <span
                      className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums neo-inset ${
                        trialBalance.isBalanced
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {trialBalance.isBalanced ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Scale className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {trialBalance.isBalanced
                          ? t('reports.balancedBadge')
                          : t('reports.discrepancyBadge').replace(
                              '{amount}',
                              formatMoney(trialBalance.difference, activeCurrency)
                            )}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase text-xs">
                        <th className="py-2.5 px-3">{t('reports.code')}</th>
                        <th className="py-2.5 px-3">{t('reports.accountName')}</th>
                        <th className="py-2.5 px-3">{t('reports.type')}</th>
                        <th className="py-2.5 px-3">{t('reports.cycleClass')}</th>
                        <th className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400 font-mono">
                          {t('common.debit')} ({currencySymbol})
                        </th>
                        <th className="py-2.5 px-3 text-right text-blue-600 dark:text-blue-400 font-mono">
                          {t('common.credit')} ({currencySymbol})
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono tabular-nums">
                      {trialBalance.items.map((item) => {
                        const perm = isPermanentAccount(item.account);
                        return (
                          <tr
                            key={item.account.id}
                            className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
                          >
                            <td className="py-2.5 px-3 font-bold text-brand-600 dark:text-brand-400">
                              {item.account.code}
                            </td>
                            <td className="py-2.5 px-3 font-sans font-semibold text-slate-900 dark:text-slate-100">
                              {item.account.name}
                            </td>
                            <td className="py-2.5 px-3 font-sans text-slate-500">
                              {t(`accountType.${item.account.type}`)}
                            </td>
                            <td className="py-2.5 px-3 font-sans text-xs font-semibold text-slate-400">
                              {perm ? t('reports.permanent') : t('reports.temporary')}
                            </td>
                            <td className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400 font-bold">
                              {item.debit > 0 ? formatMoney(item.debit, activeCurrency) : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right text-blue-600 dark:text-blue-400 font-bold">
                              {item.credit > 0 ? formatMoney(item.credit, activeCurrency) : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 dark:border-slate-700 font-bold text-xs bg-slate-50 dark:bg-slate-800/40 font-mono tabular-nums">
                        <td colSpan={4} className="py-3 px-3 font-sans text-slate-900 dark:text-white">
                          {t('reports.totalSums')}
                        </td>
                        <td className="py-3 px-3 text-right text-emerald-600 dark:text-emerald-400">
                          {formatMoney(trialBalance.totalDebit, activeCurrency)}
                        </td>
                        <td className="py-3 px-3 text-right text-blue-600 dark:text-blue-400">
                          {formatMoney(trialBalance.totalCredit, activeCurrency)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {/* 2. Income Statement (P&L) */}
            {activeTab === 'income-statement' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {t('reports.tabIncomeStatement')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('reports.incomeStatementDesc')}
                      {periodBounds
                        ? ` (${formatDisplayDate(periodBounds.start, dateFormat)} – ${formatDisplayDate(
                            periodBounds.end,
                            dateFormat
                          )})`
                        : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={toggleExpandAllIncome}
                    className="no-print min-h-[38px] inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl neo-btn text-xs font-bold"
                  >
                    {isAllIncomeExpanded ? (
                      <Minimize2 className="w-3.5 h-3.5" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isAllIncomeExpanded ? t('reports.collapseAll') : t('reports.expandAll')}
                    </span>
                  </button>
                </div>

                {/* Revenue */}
                <div className="space-y-2">
                  <div className="flex justify-between font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 pb-1.5 border-b border-slate-200 dark:border-slate-800 px-1">
                    <span>
                      {t('reports.operatingRevenue')} ({incomeStatement.revenues.length})
                    </span>
                    <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatMoney(incomeStatement.totalRevenue, activeCurrency)}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {incomeStatement.revenues.map((r) => (
                        <AccountDrillDownRow
                          key={r.account.id}
                          account={r.account}
                          amount={r.amount}
                          entries={entries}
                          currency={activeCurrency}
                          dateFormat={dateFormat}
                          isExpanded={expandedAccountIds.has(r.account.id)}
                          onToggle={() => toggleAccountExpand(r.account.id)}
                          onPreviewAttachment={(url, name) => setPreviewAttachment({ url, name })}
                          accentColor="emerald"
                        />
                    ))}
                  </div>
                </div>

                {/* COGS */}
                {incomeStatement.costOfSales.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex justify-between font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 pb-1.5 border-b border-slate-200 dark:border-slate-800 px-1">
                      <span>
                        {t('reports.cogs')} ({incomeStatement.costOfSales.length})
                      </span>
                      <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        {formatAccountingCredit(incomeStatement.totalCostOfSales, activeCurrency)}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {incomeStatement.costOfSales.map((c) => (
                        <AccountDrillDownRow
                          key={c.account.id}
                          account={c.account}
                          amount={c.amount}
                          entries={entries}
                          currency={activeCurrency}
                          dateFormat={dateFormat}
                          isExpanded={expandedAccountIds.has(c.account.id)}
                          onToggle={() => toggleAccountExpand(c.account.id)}
                          onPreviewAttachment={(url, name) => setPreviewAttachment({ url, name })}
                          prefixNegative
                          accentColor="rose"
                        />
                      ))}
                    </div>
                    <div className="flex justify-between font-bold text-xs py-2 neo-inset px-3 rounded-xl">
                      <span>{t('reports.grossProfit')}</span>
                      <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatMoney(incomeStatement.grossProfit, activeCurrency)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Operating Expenses */}
                <div className="space-y-2">
                  <div className="flex justify-between font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 pb-1.5 border-b border-slate-200 dark:border-slate-800 px-1">
                    <span>
                      {t('reports.operatingExpenses')} ({incomeStatement.expenses.length})
                    </span>
                    <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                      {formatAccountingCredit(incomeStatement.totalExpenses, activeCurrency)}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {incomeStatement.expenses.map((e) => (
                      <AccountDrillDownRow
                        key={e.account.id}
                        account={e.account}
                        amount={e.amount}
                        entries={entries}
                        currency={activeCurrency}
                        dateFormat={dateFormat}
                        isExpanded={expandedAccountIds.has(e.account.id)}
                        onToggle={() => toggleAccountExpand(e.account.id)}
                        onPreviewAttachment={(url, name) => setPreviewAttachment({ url, name })}
                        prefixNegative
                        accentColor="amber"
                      />
                    ))}
                  </div>
                </div>

                {/* Net Income */}
                <div className="p-4 rounded-2xl bg-brand-500/10 border-2 border-brand-500/30 flex items-center justify-between">
                  <div>
                    <span className="text-xs uppercase font-bold text-brand-700 dark:text-brand-300 tracking-wider">
                      {t('reports.netIncome')}
                    </span>
                    <p className="text-xs text-slate-500 mt-0.5">{t('reports.netIncomeSub')}</p>
                  </div>
                  <span
                    className={`text-xl font-bold font-mono tabular-nums ${
                      incomeStatement.netIncome >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatMoney(incomeStatement.netIncome, activeCurrency)}
                  </span>
                </div>
              </div>
            )}

            {/* 3. Balance Sheet */}
            {activeTab === 'balance-sheet' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {t('reports.tabBalanceSheet')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('reports.balanceSheetDesc')} ({t('reports.asOfDate')}:{' '}
                      {formatDisplayDate(asOfDate, dateFormat)})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={toggleExpandAllBalanceSheet}
                      className="min-h-[38px] inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl neo-btn text-xs font-bold"
                    >
                      {isAllBSExpanded ? (
                        <Minimize2 className="w-3.5 h-3.5" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isAllBSExpanded ? t('reports.collapseAll') : t('reports.expandAll')}
                      </span>
                    </button>

                    <span
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                        balanceSheet.isBalanced
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {balanceSheet.isBalanced
                        ? t('reports.balancedBadge')
                        : t('reports.discrepancyBadge').replace(
                            '{amount}',
                            formatMoney(balanceSheet.difference, activeCurrency)
                          )}
                    </span>
                  </div>
                </div>

                {!balanceSheet.isBalanced && (
                  <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-rose-700 dark:text-rose-300 font-semibold">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {t('reports.balanceSheetEquationWarning')
                          .replace('{assets}', formatMoney(balanceSheet.totalAssets, activeCurrency))
                          .replace(
                            '{le}',
                            formatMoney(balanceSheet.totalLiabilitiesAndEquity, activeCurrency)
                          )
                          .replace('{diff}', formatMoney(balanceSheet.difference, activeCurrency))}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('books-check')}
                      className="neo-btn min-h-[38px] px-3 py-1.5 text-xs font-bold shrink-0 w-fit"
                    >
                      {t('reports.tabBooksCheck')}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Assets */}
                  <div className="space-y-3 p-4 rounded-2xl neo-inset">
                    <div className="flex justify-between font-bold text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-400 pb-1.5 border-b border-slate-200 dark:border-slate-700">
                      <span>
                        {t('reports.assets')} ({balanceSheet.assets.length})
                      </span>
                      <span className="font-mono text-sm tabular-nums">
                        {formatMoney(balanceSheet.totalAssets, activeCurrency)}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {balanceSheet.assets.map((a) => (
                        <AccountDrillDownRow
                          key={a.account.id}
                          account={a.account}
                          amount={a.amount}
                          entries={entries}
                          currency={activeCurrency}
                          dateFormat={dateFormat}
                          isExpanded={expandedAccountIds.has(a.account.id)}
                          onToggle={() => toggleAccountExpand(a.account.id)}
                          onPreviewAttachment={(url, name) => setPreviewAttachment({ url, name })}
                          accentColor="emerald"
                        />
                      ))}
                    </div>
                  </div>

                  {/* Liabilities & Equity */}
                  <div className="space-y-4">
                    <div className="space-y-3 p-4 rounded-2xl neo-inset">
                      <div className="flex justify-between font-bold text-xs uppercase tracking-wider text-amber-700 dark:text-amber-400 pb-1.5 border-b border-slate-200 dark:border-slate-700">
                        <span>
                          {t('reports.liabilities')} ({balanceSheet.liabilities.length})
                        </span>
                        <span className="font-mono text-sm tabular-nums">
                          {formatMoney(balanceSheet.totalLiabilities, activeCurrency)}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {balanceSheet.liabilities.map((l) => (
                          <AccountDrillDownRow
                            key={l.account.id}
                            account={l.account}
                            amount={l.amount}
                            entries={entries}
                            currency={activeCurrency}
                            dateFormat={dateFormat}
                            isExpanded={expandedAccountIds.has(l.account.id)}
                            onToggle={() => toggleAccountExpand(l.account.id)}
                            onPreviewAttachment={(url, name) =>
                              setPreviewAttachment({ url, name })
                            }
                            accentColor="amber"
                          />
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3 p-4 rounded-2xl neo-inset">
                      <div className="flex justify-between font-bold text-xs uppercase tracking-wider text-purple-700 dark:text-purple-400 pb-1.5 border-b border-slate-200 dark:border-slate-700">
                        <span>
                          {t('reports.equity')} ({balanceSheet.equity.length})
                        </span>
                        <span className="font-mono text-sm tabular-nums">
                          {formatMoney(balanceSheet.totalEquity, activeCurrency)}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {balanceSheet.equity.map((eq) => (
                          <AccountDrillDownRow
                            key={eq.account.id}
                            account={eq.account}
                            amount={eq.amount}
                            entries={entries}
                            currency={activeCurrency}
                            dateFormat={dateFormat}
                            isExpanded={expandedAccountIds.has(eq.account.id)}
                            onToggle={() => toggleAccountExpand(eq.account.id)}
                            onPreviewAttachment={(url, name) =>
                              setPreviewAttachment({ url, name })
                            }
                            accentColor="purple"
                          />
                        ))}
                        <div className="flex justify-between text-xs py-2 px-3 rounded-xl bg-brand-50/60 dark:bg-brand-950/20 font-bold text-brand-700 dark:text-brand-300 border border-brand-500/20">
                          <span>{t('reports.netIncomeToDate')}</span>
                          <span className="font-mono tabular-nums">
                            {formatMoney(balanceSheet.currentPeriodNetIncome, activeCurrency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 4. Comparative Period Analysis (Real Prior-Period Data) */}
            {activeTab === 'comparative' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {t('reports.tabComparative')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('reports.comparativeDesc')} (
                      {formatDisplayDate(comparativeWindows.priorStart, dateFormat)} –{' '}
                      {formatDisplayDate(comparativeWindows.priorEnd, dateFormat)} vs{' '}
                      {formatDisplayDate(comparativeWindows.currentStart, dateFormat)} –{' '}
                      {formatDisplayDate(comparativeWindows.currentEnd, dateFormat)})
                    </p>
                  </div>

                  <div className="flex items-center space-x-2 no-print">
                    <button
                      type="button"
                      onClick={() => setComparativeVarianceMode('percent')}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        comparativeVarianceMode === 'percent'
                          ? 'neo-btn-primary'
                          : 'neo-btn text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t('reports.pctMode')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setComparativeVarianceMode('amount')}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        comparativeVarianceMode === 'amount'
                          ? 'neo-btn-primary'
                          : 'neo-btn text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t('reports.amountMode')}
                    </button>
                  </div>
                </div>

                {comparativeData.every((r) => r.prior === 0) && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 neo-inset px-3.5 py-2.5 rounded-xl">
                    {t('reports.noPriorDataHint')
                      .replace('{start}', formatDisplayDate(comparativeWindows.priorStart, dateFormat))
                      .replace('{end}', formatDisplayDate(comparativeWindows.priorEnd, dateFormat))}
                  </p>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase text-xs">
                        <th className="py-2 px-3">{t('common.account')}</th>
                        <th className="py-2 px-3 text-right">
                          {t('reports.priorPeriod')} ({currencySymbol})
                        </th>
                        <th className="py-2 px-3 text-right">
                          {t('reports.currentPeriod')} ({currencySymbol})
                        </th>
                        <th className="py-2 px-3 text-right">
                          {comparativeVarianceMode === 'amount'
                            ? `${t('reports.variance')} (${currencySymbol})`
                            : t('reports.variancePct')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono tabular-nums">
                      {comparativeData.map((row) => (
                        <tr
                          key={row.account.id}
                          className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
                        >
                          <td className="py-2.5 px-3 font-sans font-semibold text-slate-900 dark:text-white">
                            <span className="font-mono text-brand-600 dark:text-brand-400 mr-2">
                              {row.account.code}
                            </span>
                            {row.account.name}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-500">
                            {formatMoney(row.prior, activeCurrency)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 dark:text-white">
                            {formatMoney(row.current, activeCurrency)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-bold ${
                              row.variance >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {comparativeVarianceMode === 'amount'
                              ? formatMoney(row.variance, activeCurrency, { signed: true })
                              : row.pct === null
                                ? '—'
                                : row.pct >= 0
                                  ? `+${row.pct.toFixed(1)}%`
                                  : `${row.pct.toFixed(1)}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 5. Period-End Closing */}
            {activeTab === 'closing' && (
              <div className="space-y-6">
                <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {t('reports.tabClosing')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('reports.closingDesc')}
                  </p>
                </div>

                {/* Closing Journal Entry Generator */}
                <div className="p-4 rounded-2xl neo-inset space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        {t('reports.closingGeneratorTitle')}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {closingPlan.targetEquityAccount
                          ? `${closingPlan.targetEquityAccount.code} · ${closingPlan.targetEquityAccount.name}`
                          : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!closingPlan.canClose || isPostingClosing}
                      onClick={handlePostClosingEntry}
                      className="neo-btn-primary min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50 inline-flex items-center space-x-2 shrink-0"
                    >
                      {isPostingClosing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>{t('reports.closingPostBtn')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="closing-label-input"
                        className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1"
                      >
                        {t('reports.closingLabel')}
                      </label>
                      <input
                        id="closing-label-input"
                        type="text"
                        value={closingLabel}
                        onChange={(e) => setClosingLabel(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="closing-date-input"
                        className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1"
                      >
                        {t('reports.closingDate')}
                      </label>
                      <input
                        id="closing-date-input"
                        type="date"
                        value={closingDate}
                        onChange={(e) => setClosingDate(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                      />
                    </div>
                  </div>

                  {closingPlan.canClose ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 font-mono tabular-nums">
                      <div className="p-2.5 rounded-xl neo-card">
                        <span className="block font-sans text-xs uppercase tracking-wider text-slate-400 font-bold">
                          {t('reports.tempAccounts')}
                        </span>
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {closingPlan.temporaryAccountCount}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl neo-card">
                        <span className="block font-sans text-xs uppercase tracking-wider text-slate-400 font-bold">
                          {t('reports.revenueClosed')}
                        </span>
                        <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                          {formatMoney(closingPlan.totalRevenueClosed, activeCurrency)}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl neo-card">
                        <span className="block font-sans text-xs uppercase tracking-wider text-slate-400 font-bold">
                          {t('reports.expensesClosed')}
                        </span>
                        <span className="text-sm font-bold text-rose-600 dark:text-rose-400">
                          {formatMoney(closingPlan.totalExpenseClosed, activeCurrency)}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl neo-card">
                        <span className="block font-sans text-xs uppercase tracking-wider text-slate-400 font-bold">
                          {t('reports.netTransfer')}
                        </span>
                        <span className="text-sm font-bold text-brand-600 dark:text-brand-400">
                          {formatMoney(closingPlan.netIncomeTransferred, activeCurrency)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      {closingPlan.reason}
                    </p>
                  )}
                </div>

                {/* Lock Form */}
                <form onSubmit={handleCreateLock} className="p-4 rounded-2xl neo-inset space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    {t('reports.lockPeriodTitle')}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="lock-label-input"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        {t('reports.lockLabel')}
                      </label>
                      <input
                        id="lock-label-input"
                        type="text"
                        value={newLockName}
                        onChange={(e) => setNewLockName(e.target.value)}
                        required
                        className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="lock-date-input"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        {t('reports.lockDate')}
                      </label>
                      <input
                        id="lock-date-input"
                        type="date"
                        value={newLockDate}
                        onChange={(e) => setNewLockDate(e.target.value)}
                        required
                        className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="lock-notes-input"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                      >
                        {t('reports.lockNotes')}
                      </label>
                      <input
                        id="lock-notes-input"
                        type="text"
                        value={newLockNotes}
                        onChange={(e) => setNewLockNotes(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-semibold"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="min-h-[42px] inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>{t('reports.lockAction').replace('{date}', newLockDate)}</span>
                    </button>
                  </div>
                </form>

                {/* Active Locks */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    {t('reports.activeLocks')} ({periodLocks.length})
                  </h3>

                  <div className="space-y-2">
                    {periodLocks.map((lock) => (
                      <div
                        key={lock.id}
                        className="p-3.5 rounded-2xl neo-inset flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center space-x-3">
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                              lock.isLocked
                                ? 'bg-rose-100 text-rose-600 dark:bg-rose-950'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                            }`}
                          >
                            {lock.isLocked ? (
                              <Lock className="w-4 h-4" />
                            ) : (
                              <Unlock className="w-4 h-4" />
                            )}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-xs text-slate-900 dark:text-white">
                                {lock.periodName}
                              </span>
                              <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 font-bold">
                                {t('reports.lockedThrough').replace(
                                  '{date}',
                                  formatDisplayDate(lock.lockDate, dateFormat)
                                )}
                              </span>
                            </div>
                            {lock.notes && (
                              <p className="text-xs text-slate-500 mt-0.5">{lock.notes}</p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleLock(lock.id, lock.isLocked)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all border shrink-0 ${
                            lock.isLocked
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300'
                          }`}
                        >
                          {lock.isLocked ? t('reports.unlock') : t('reports.relock')}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 6. Live Books Check */}
            {activeTab === 'books-check' && <BooksCheckPanel />}
          </>
        )}
      </div>

      {/* Attachment Preview Modal */}
      <Modal
        isOpen={Boolean(previewAttachment)}
        onClose={() => setPreviewAttachment(null)}
        titleId="reports-attachment-preview-title"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        panelClassName="w-full max-w-2xl"
      >
        {previewAttachment && (
          <div className="w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Paperclip className="w-4 h-4 text-brand-600" />
                <span
                  id="reports-attachment-preview-title"
                  className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate max-w-md"
                >
                  {previewAttachment.name}
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <a
                  href={previewAttachment.url}
                  download={previewAttachment.name || 'receipt'}
                  className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                  aria-label={t('reports.exportCsv')}
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  aria-label={t('common.close')}
                  className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-950 flex items-center justify-center overflow-auto flex-1">
              <img
                src={previewAttachment.url}
                alt={previewAttachment.name}
                className="max-h-[70vh] max-w-full object-contain rounded-xl shadow-lg"
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ReportsPage;
