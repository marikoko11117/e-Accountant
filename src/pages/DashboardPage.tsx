import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useBooksData } from '../hooks/useBooksData';
import { formatMoney, fromCents, toCents, usePreferredCurrency } from '../utils/money';
import { formatDisplayDate } from '../utils/dates';
import { useFiscalYearStartMonth, usePreferredDateFormat } from '../utils/userPreferences';
import {
  HealthPeriod,
  computeFinancialHealth,
  computePeriodIncomeExpense,
  signedAssetCents,
  signedLiabilityCents,
} from '../utils/financialHealth';
import { computeTrialBalance } from '../utils/financialCalculations';
import { FinancialHealthCard } from '../components/dashboard/FinancialHealthCard';
import { LiquidGlassCharts } from '../components/dashboard/LiquidGlassCharts';
import { TranslationKey } from '../locales/translations';

const PERIOD_OPTIONS: Array<{ id: HealthPeriod; labelKey: TranslationKey }> = [
  { id: 'this-month', labelKey: 'health.periodThisMonth' },
  { id: 'last-3-months', labelKey: 'health.periodLast3Months' },
  { id: 'this-year', labelKey: 'health.periodThisYear' },
  { id: 'all-time', labelKey: 'health.periodAllTime' },
];

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [currency] = usePreferredCurrency();
  const [fiscalYearStartMonth] = useFiscalYearStartMonth();
  const [dateFormat] = usePreferredDateFormat();
  const {
    accounts,
    entries,
    loading,
    error,
    syncMode,
    syncStatus,
    lastSyncedAt,
    refresh,
    seedAccounts,
  } = useBooksData();

  const [period, setPeriod] = useState<HealthPeriod>('this-month');
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedFeedback, setSeedFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const viewedReport = useMemo(() => {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    try {
      return window.localStorage.getItem('e_accountant_viewed_report') === '1';
    } catch {
      return false;
    }
  }, []);

  const healthReport = useMemo(
    () =>
      computeFinancialHealth(accounts, entries, period, {
        currency,
        fiscalYearStartMonth,
        translate: t,
      }),
    [accounts, entries, period, currency, fiscalYearStartMonth, t]
  );

  const { cashOnHand, netIncomePeriod, owedToYou, youOwe, hasReceivables } = useMemo(() => {
    const cashCents = accounts
      .filter((a) => a.subtype === 'cash')
      .reduce((sum, a) => sum + signedAssetCents(a), 0);

    const recAccounts = accounts.filter((a) => a.subtype === 'receivable');
    const recCents = recAccounts.reduce((sum, a) => sum + signedAssetCents(a), 0);

    const liabCents = accounts
      .filter((a) => a.type === 'liability')
      .reduce((sum, a) => sum + signedLiabilityCents(a), 0);

    const { netIncomeCents } = computePeriodIncomeExpense(
      accounts,
      entries,
      period,
      undefined,
      fiscalYearStartMonth
    );

    return {
      cashOnHand: fromCents(cashCents),
      netIncomePeriod: fromCents(netIncomeCents),
      owedToYou: fromCents(recCents),
      youOwe: fromCents(liabCents),
      hasReceivables: recAccounts.length > 0,
    };
  }, [accounts, entries, period, fiscalYearStartMonth]);

  const booksCheckSummary = useMemo(
    () => computeTrialBalance(accounts, entries, 'all'),
    [accounts, entries]
  );

  const recentEntries = useMemo(() => entries.slice(0, 5), [entries]);

  const showFirstRunChecklist = !loading && (accounts.length === 0 || entries.length === 0);

  const handleSeedStarter = async () => {
    if (!user || isSeeding) return;
    setIsSeeding(true);
    setSeedFeedback(null);
    try {
      await seedAccounts();
      setSeedFeedback({ type: 'ok', text: t('dashboard.seedSuccess') });
    } catch {
      setSeedFeedback({ type: 'err', text: t('dashboard.seedError') });
    } finally {
      setIsSeeding(false);
    }
  };

  const syncBadge =
    syncStatus === 'demo'
      ? {
          text: t('sync.demoDeviceOnly'),
          cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
        }
      : syncStatus === 'offline'
        ? {
            text: t('sync.offline'),
            cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
          }
        : syncStatus === 'syncing'
          ? {
              text: t('sync.syncing'),
              cls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
            }
          : syncStatus === 'synced'
            ? {
                text: t('sync.cloudSynced'),
                cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
              }
            : {
                text: t('sync.localDeviceOnly'),
                cls: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25',
              };

  return (
    <div className="space-y-6 pb-20 sm:pb-12">
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error || t('dashboard.loadError')}</span>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            className="neo-btn px-3 py-1.5 min-h-[36px] font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('common.retry')}</span>
          </button>
        </div>
      )}

      {/* Header Row: Title, Sync Mode Badge, Period Selector */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200/70 dark:border-slate-800">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
              {t('dashboard.overview')}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${syncBadge.cls}`}
            >
              <span>{syncBadge.text}</span>
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t('dashboard.subtitle')}
          </p>
        </div>

        {/* Period Switcher */}
        <div
          className="neo-inset p-1 flex flex-wrap items-center gap-1 w-fit"
          role="group"
          aria-label={t('health.title')}
        >
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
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
      </header>

      {/* Inline Quick Actions + Live Books Check Chip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-2.5"
          role="group"
          aria-label={t('dashboard.quickActionsLabel')}
        >
          <Link
            to="/journal?new=1&template=money-in"
            className="neo-btn min-h-[44px] px-4 py-2 inline-flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300"
          >
            <ArrowDownLeft className="w-4 h-4 shrink-0" />
            <span>{t('dashboard.quickMoneyIn')}</span>
          </Link>

          <Link
            to="/journal?new=1&template=money-out"
            className="neo-btn min-h-[44px] px-4 py-2 inline-flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300"
          >
            <ArrowUpRight className="w-4 h-4 shrink-0" />
            <span>{t('dashboard.quickMoneyOut')}</span>
          </Link>

          <Link
            to="/journal?new=1"
            className="neo-btn-primary min-h-[44px] px-4 py-2 inline-flex items-center gap-2 text-xs font-bold"
          >
            <PlusCircle className="w-4 h-4 shrink-0" />
            <span>{t('dashboard.quickNewEntry')}</span>
          </Link>
        </div>

        <Link
          to="/reports?tab=books-check"
          aria-label={t('dashboard.booksCheckLabel')}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl border inline-flex items-center gap-2 text-xs font-semibold w-fit transition-opacity hover:opacity-90 ${
            booksCheckSummary.isBalanced
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
          }`}
        >
          {booksCheckSummary.isBalanced ? (
            <ShieldCheck className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>
            {booksCheckSummary.isBalanced
              ? t('dashboard.booksBalanced')
              : t('dashboard.booksOutOfBalance').replace(
                  '{amount}',
                  formatMoney(booksCheckSummary.difference, currency)
                )}
          </span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </Link>
      </div>

      {/* Summary KPI Grid (Cash on hand, Net income, Owed to you [if any], You owe) */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          hasReceivables ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
        } gap-4`}
      >
        <div className="neo-card p-5 space-y-1.5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('dashboard.cashOnHand')}
          </span>
          <p
            className={`text-2xl font-bold font-mono tabular-nums ${
              cashOnHand < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {healthReport.hasCashAccounts ? formatMoney(cashOnHand, currency) : '—'}
          </p>
        </div>

        <div className="neo-card p-5 space-y-1.5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('dashboard.netIncomePeriod')}
          </span>
          <p
            className={`text-2xl font-bold font-mono tabular-nums ${
              netIncomePeriod < 0
                ? 'text-rose-600 dark:text-rose-400'
                : netIncomePeriod > 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-white'
            }`}
          >
            {formatMoney(netIncomePeriod, currency)}
          </p>
        </div>

        {hasReceivables && (
          <div className="neo-card p-5 space-y-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('dashboard.owedToYou')}
            </span>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {formatMoney(owedToYou, currency)}
            </p>
          </div>
        )}

        <div className="neo-card p-5 space-y-1.5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('dashboard.youOwe')}
          </span>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatMoney(youOwe, currency)}
          </p>
        </div>
      </div>

      {/* First-Run 3-Step Getting Started Checklist */}
      {showFirstRunChecklist && (
        <section
          className="neo-card p-5 sm:p-6 space-y-4 border border-brand-500/25"
          aria-labelledby="getting-started-heading"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2
                id="getting-started-heading"
                className="text-base font-display font-bold text-slate-900 dark:text-white"
              >
                {t('dashboard.checklistTitle')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('dashboard.checklistSubtitle')}
              </p>
            </div>
            {seedFeedback && (
              <p
                className={`text-xs font-semibold ${
                  seedFeedback.type === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {seedFeedback.text}
              </p>
            )}
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Step 1: Create accounts */}
            <li className="neo-inset p-4 rounded-2xl flex flex-col justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {accounts.length > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    1. {t('dashboard.step1CreateAccounts')}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {accounts.length === 0 && (
                  <button
                    type="button"
                    onClick={handleSeedStarter}
                    disabled={isSeeding}
                    className="neo-btn-primary min-h-[40px] px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-bold"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isSeeding ? t('common.loading') : t('dashboard.seedAccountsQuick')}</span>
                  </button>
                )}
                <Link
                  to="/accounts"
                  className="neo-btn min-h-[40px] px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400"
                >
                  <span>{t('nav.accounts')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </li>

            {/* Step 2: Record your first entry */}
            <li className="neo-inset p-4 rounded-2xl flex flex-col justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {entries.length > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    2. {t('dashboard.step2RecordEntry')}
                  </p>
                </div>
              </div>
              <Link
                to="/journal?new=1"
                className="neo-btn min-h-[40px] px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 w-fit"
              >
                <span>{t('dashboard.quickNewEntry')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </li>

            {/* Step 3: View a report */}
            <li className="neo-inset p-4 rounded-2xl flex flex-col justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {viewedReport ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    3. {t('dashboard.step3ViewReport')}
                  </p>
                </div>
              </div>
              <Link
                to="/reports"
                className="neo-btn min-h-[40px] px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 w-fit"
              >
                <span>{t('nav.reports')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </li>
          </ol>
        </section>
      )}

      {/* Financial Health Card */}
      <FinancialHealthCard
        report={healthReport}
        period={period}
        onChangePeriod={setPeriod}
      />

      {/* Charts: only rendered once at least 1 journal entry exists */}
      {entries.length >= 1 && (
        <LiquidGlassCharts
          accounts={accounts}
          entries={entries}
          period={period}
          currency={currency}
        />
      )}

      {/* 5 Most Recent Entries */}
      <section className="neo-card p-5 sm:p-6 space-y-4" aria-labelledby="recent-entries-heading">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="recent-entries-heading"
            className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white"
          >
            {t('dashboard.recentEntries')}
          </h2>
          <Link
            to="/journal"
            className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 min-h-[36px]"
          >
            <span>{t('dashboard.viewAllJournal')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {recentEntries.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
            {t('dashboard.noRecentEntries')}
          </p>
        ) : (
          <ul className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
            {recentEntries.map((entry) => {
              const totalCents = (entry.lines || []).reduce(
                (sum, l) => sum + toCents(l.debit),
                0
              );
              const isVoided = entry.status === 'voided';
              return (
                <li
                  key={entry.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                        {entry.entryNumber}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {formatDisplayDate(entry.entryDate, dateFormat)}
                      </span>
                      {isVoided && (
                        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                          {t('status.voided')}
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-sm font-medium truncate ${
                        isVoided
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {entry.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(fromCents(totalCents), entry.currency || currency)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
