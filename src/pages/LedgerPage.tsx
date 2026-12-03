import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Scale,
  Loader2,
  ArrowUpDown,
  CalendarDays,
  AlertCircle,
  RotateCcw,
  Download,
} from 'lucide-react';
import { FixedSizeList as List, ListChildComponentProps } from 'react-window';
import { CleanAccountPicker } from '../components/journal/CleanAccountPicker';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import {
  getLedgerForAccount,
  formatLedgerDate,
  LedgerLine,
  LedgerSummary,
} from '../services/ledgerService';
import { EmptyLedgerState } from '../components/common/EmptyState';
import {
  formatAccountingCredit,
  formatMoney,
  toCents,
  usePreferredCurrency,
} from '../utils/money';
import { todayLocalISO } from '../utils/dates';
import { usePreferredDateFormat } from '../utils/userPreferences';
import { useBooksData } from '../hooks/useBooksData';

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const LedgerPage: React.FC = () => {
  const { t } = useLanguage();
  const { user, isDemo } = useAuth();
  const [currency] = usePreferredCurrency();
  const [dateFormat] = usePreferredDateFormat();
  const [searchParams] = useSearchParams();
  const requestedAccountId = searchParams.get('accountId') || '';

  const {
    accounts,
    entries,
    loading: booksLoading,
    error: booksError,
    refresh,
  } = useBooksData();

  const [viewMode, setViewMode] = useState<'standard' | 't-account'>('standard');

  const [selectedAccountId, setSelectedAccountId] = useState<string>(requestedAccountId);
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [ledger, setLedger] = useState<LedgerSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (requestedAccountId) {
      setSelectedAccountId(requestedAccountId);
    }
  }, [requestedAccountId]);

  const loadLedger = useCallback(async () => {
    if (!user || !selectedAccountId) {
      setLedger(null);
      return;
    }
    const account = accounts.find((a) => a.id === selectedAccountId);
    if (!account) return;

    setLoading(true);
    setError(null);
    try {
      const summary = await getLedgerForAccount(
        user.uid,
        account,
        dateFrom || undefined,
        dateTo || undefined,
        isDemo,
        entries
      );
      setLedger(summary);
    } catch (err) {
      setError(t('ledger.loadError'));
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [user, isDemo, selectedAccountId, accounts, entries, dateFrom, dateTo, t]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const debitLines = ledger?.lines.filter((l) => toCents(l.debit) > 0) ?? [];
  const creditLines = ledger?.lines.filter((l) => toCents(l.credit) > 0) ?? [];

  const formatBalance = (val: number): string =>
    val < 0 ? formatAccountingCredit(val, currency) : formatMoney(val, currency);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);

  const handleExportCsv = () => {
    if (!ledger) return;
    const headers = [
      'Account Code',
      'Account Name',
      'Currency',
      'Date',
      'Entry #',
      'Description',
      'Memo',
      'Debit',
      'Credit',
      'Running Balance',
    ];
    const rows: string[] = [headers.map(escapeCsvCell).join(',')];

    rows.push(
      [
        ledger.account.code,
        ledger.account.name,
        currency,
        dateFrom || '',
        '',
        t('ledger.openingBalance'),
        '',
        '',
        '',
        ledger.openingBalance.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    for (const line of ledger.lines) {
      rows.push(
        [
          ledger.account.code,
          ledger.account.name,
          currency,
          line.entryDate,
          line.entryNumber,
          line.description,
          line.lineDescription || '',
          line.debit.toFixed(2),
          line.credit.toFixed(2),
          line.runningBalance.toFixed(2),
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    rows.push(
      [
        ledger.account.code,
        ledger.account.name,
        currency,
        dateTo || todayLocalISO(),
        '',
        t('ledger.closingBalance'),
        '',
        ledger.totalDebits.toFixed(2),
        ledger.totalCredits.toFixed(2),
        ledger.closingBalance.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Ledger_${ledger.account.code}_${todayLocalISO()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const StandardRow = ({ index, style }: ListChildComponentProps) => {
    if (!ledger) return null;
    const line: LedgerLine = ledger.lines[index];

    return (
      <div
        style={style}
        className="grid grid-cols-[110px_130px_1fr_110px_110px_130px] items-center px-4 border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors text-xs font-mono"
      >
        <span className="text-slate-500 font-sans whitespace-nowrap truncate">
          {formatLedgerDate(line.entryDate, dateFormat)}
        </span>
        <span className="text-brand-600 dark:text-brand-400 font-bold truncate">
          {line.entryNumber}
        </span>
        <span className="text-slate-700 dark:text-slate-300 font-sans truncate pr-2">
          <span className="font-medium">{line.description}</span>
          {line.lineDescription && (
            <span className="text-slate-400 ml-2">· {line.lineDescription}</span>
          )}
        </span>
        <span className="text-right text-emerald-600 dark:text-emerald-400 font-semibold pr-2 tabular-nums">
          {toCents(line.debit) > 0 ? formatMoney(line.debit, currency) : '—'}
        </span>
        <span className="text-right text-blue-600 dark:text-blue-400 font-semibold pr-2 tabular-nums">
          {toCents(line.credit) > 0 ? formatMoney(line.credit, currency) : '—'}
        </span>
        <span
          className={`text-right font-bold tabular-nums ${
            line.runningBalance < 0
              ? 'text-red-600 dark:text-red-400'
              : 'text-slate-900 dark:text-white'
          }`}
        >
          {formatBalance(line.runningBalance)}
        </span>
      </div>
    );
  };

  const TAccountDebitRow = ({ index, style }: ListChildComponentProps) => {
    const l = debitLines[index];
    return (
      <div
        style={style}
        className="px-4 py-2 flex justify-between items-center gap-2 border-b border-slate-50 dark:border-slate-800/50 hover:bg-slate-50/60 dark:hover:bg-slate-800/20"
      >
        <div className="min-w-0">
          <p className="text-xs font-mono font-bold text-brand-600 dark:text-brand-400">
            {l.entryNumber}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{l.description}</p>
        </div>
        <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 shrink-0">
          {formatMoney(l.debit, currency)}
        </span>
      </div>
    );
  };

  const TAccountCreditRow = ({ index, style }: ListChildComponentProps) => {
    const l = creditLines[index];
    return (
      <div
        style={style}
        className="px-4 py-2 flex justify-between items-center gap-2 border-b border-slate-50 dark:border-slate-800/50 hover:bg-slate-50/60 dark:hover:bg-slate-800/20"
      >
        <div className="min-w-0">
          <p className="text-xs font-mono font-bold text-brand-600 dark:text-brand-400">
            {l.entryNumber}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{l.description}</p>
        </div>
        <span className="text-xs font-bold font-mono tabular-nums text-blue-700 dark:text-blue-300 shrink-0">
          {formatMoney(l.credit, currency)}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-20 sm:pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
            <Scale className="w-6 h-6 text-brand-600" />
            <span>{t('nav.ledger')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('ledger.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ledger && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="neo-btn min-h-[44px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('ledger.exportCsv')}</span>
            </button>
          )}

          <div className="flex items-center neo-inset p-1 rounded-2xl w-fit">
            <button
              type="button"
              onClick={() => setViewMode('standard')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                viewMode === 'standard'
                  ? 'neo-btn-primary'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t('ledger.standardView')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('t-account')}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                viewMode === 't-account'
                  ? 'neo-btn-primary'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t('ledger.tAccountView')}
            </button>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative sm:col-span-1">
          <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
            {t('ledger.selectAccount')}
          </span>
          <CleanAccountPicker
            value={selectedAccountId}
            accounts={accounts}
            onChange={(accId) => setSelectedAccountId(accId)}
            disabled={booksLoading}
          />
        </div>

        <div>
          <label
            htmlFor="ledger-date-from"
            className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>{t('ledger.dateFrom')}</span>
          </label>
          <input
            id="ledger-date-from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full min-h-[44px] text-xs rounded-2xl neo-inset px-3 py-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
        </div>

        <div>
          <label
            htmlFor="ledger-date-to"
            className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>{t('ledger.dateTo')}</span>
          </label>
          <input
            id="ledger-date-to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full min-h-[44px] text-xs rounded-2xl neo-inset px-3 py-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
        </div>
      </div>

      {/* Main Content */}
      {booksError || error ? (
        <div className="p-5 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{booksError || error || t('ledger.loadError')}</span>
          </div>
          <button
            type="button"
            onClick={() => void refresh().then(() => loadLedger())}
            className="neo-btn min-h-[40px] px-3 py-1.5 font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('common.retry')}</span>
          </button>
        </div>
      ) : !selectedAccountId ? (
        <EmptyLedgerState
          hasAccounts={accounts.length > 0}
          title={t('ledger.emptyTitle')}
          description={t('ledger.emptySubtitle')}
          actionLabel={t('dashboard.quickNewEntry')}
          actionTo="/journal?new=1"
          secondaryActionLabel={accounts.length === 0 ? t('nav.accounts') : undefined}
          secondaryActionTo={accounts.length === 0 ? '/accounts' : undefined}
        />
      ) : loading || booksLoading ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mr-2" />
          <span className="text-sm">{t('common.loading')}</span>
        </div>
      ) : ledger ? (
        <>
          {/* Account summary header */}
          <div className="p-5 rounded-2xl neo-card">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950 px-2 py-0.5 rounded-lg">
                    {ledger.account.code}
                  </span>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {ledger.account.name}
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    ({t(`accountType.${ledger.account.type}`)} · {t(`normalBalance.${ledger.account.normalBalance}`)})
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {t('ledger.transactionsCount').replace('{count}', String(ledger.lines.length))}
                </p>
              </div>

              <div className="flex items-center gap-5 text-xs font-mono">
                <div className="text-center">
                  <p className="text-slate-500 dark:text-slate-400 font-sans text-xs">
                    {t('common.debit')}
                  </p>
                  <p className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatMoney(ledger.totalDebits, currency)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-slate-500 dark:text-slate-400 font-sans text-xs">
                    {t('common.credit')}
                  </p>
                  <p className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                    {formatMoney(ledger.totalCredits, currency)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-slate-500 dark:text-slate-400 font-sans text-xs">
                    {t('common.balance')}
                  </p>
                  <p
                    className={`font-bold tabular-nums ${
                      ledger.closingBalance >= 0
                        ? 'text-slate-900 dark:text-white'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {formatBalance(ledger.closingBalance)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {ledger.lines.length === 0 ? (
            <EmptyLedgerState
              hasAccounts
              title={t('ledger.noTransactions')}
              description={
                dateFrom
                  ? `${t('ledger.openingBalance')}: ${formatBalance(ledger.openingBalance)}`
                  : t('ledger.emptySubtitle')
              }
              actionLabel={t('dashboard.quickNewEntry')}
              actionTo="/journal?new=1"
              compact
            />
          ) : viewMode === 'standard' ? (
            <div className="rounded-2xl neo-card overflow-hidden">
              <div className="overflow-x-auto">
                <div className="min-w-[720px]">
                  <div className="grid grid-cols-[110px_130px_1fr_110px_110px_130px] bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800 px-4 py-3">
                    <div>{t('common.date')}</div>
                    <div>{t('journal.entryNumber')}</div>
                    <div>{t('common.description')}</div>
                    <div className="text-right text-emerald-600 dark:text-emerald-400 pr-2">
                      {t('common.debit')}
                    </div>
                    <div className="text-right text-blue-600 dark:text-blue-400 pr-2">
                      {t('common.credit')}
                    </div>
                    <div className="text-right">{t('common.balance')}</div>
                  </div>

                  {/* Opening Balance Row */}
                  <div className="grid grid-cols-[110px_130px_1fr_110px_110px_130px] items-center px-4 py-2.5 bg-slate-50/60 dark:bg-slate-800/20 text-xs border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500 dark:text-slate-400 font-sans col-span-3 font-medium">
                      {t('ledger.openingBalance')}
                    </span>
                    <span />
                    <span />
                    <span className="text-right font-bold font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatBalance(ledger.openingBalance)}
                    </span>
                  </div>

                  <List
                    height={Math.min(460, Math.max(140, ledger.lines.length * 44))}
                    itemCount={ledger.lines.length}
                    itemSize={44}
                    width="100%"
                    className="overflow-y-auto"
                  >
                    {StandardRow}
                  </List>

                  {/* Closing Balance Footer */}
                  <div className="grid grid-cols-[110px_130px_1fr_110px_110px_130px] items-center px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-t-2 border-slate-200 dark:border-slate-700 font-bold text-xs">
                    <span className="text-slate-700 dark:text-slate-300 font-sans col-span-3">
                      {t('ledger.closingBalance')}
                    </span>
                    <span className="text-right text-emerald-600 dark:text-emerald-400 font-mono tabular-nums pr-2">
                      {formatMoney(ledger.totalDebits, currency)}
                    </span>
                    <span className="text-right text-blue-600 dark:text-blue-400 font-mono tabular-nums pr-2">
                      {formatMoney(ledger.totalCredits, currency)}
                    </span>
                    <span
                      className={`text-right font-mono tabular-nums ${
                        ledger.closingBalance < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {formatBalance(ledger.closingBalance)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl neo-card overflow-hidden">
              <div className="border-b border-slate-100 dark:border-slate-800 px-6 py-4 flex items-center gap-2">
                <ArrowUpDown className="w-4 h-4 text-brand-500" />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  {selectedAccount?.code} · {selectedAccount?.name}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-700">
                <div>
                  <div className="bg-emerald-50 dark:bg-emerald-950/20 px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                      {t('ledger.totalDr')} · {debitLines.length}
                    </p>
                  </div>
                  <div>
                    {debitLines.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        {t('ledger.noDebits')}
                      </p>
                    ) : (
                      <List
                        height={Math.min(360, Math.max(120, debitLines.length * 48))}
                        itemCount={debitLines.length}
                        itemSize={48}
                        width="100%"
                      >
                        {TAccountDebitRow}
                      </List>
                    )}
                  </div>
                  <div className="bg-emerald-50 dark:bg-emerald-950/20 px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex justify-between">
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      {t('ledger.totalDr')}
                    </span>
                    <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                      {formatMoney(ledger.totalDebits, currency)}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="bg-blue-50 dark:bg-blue-950/20 px-4 py-2 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-blue-700 dark:text-blue-400 uppercase tracking-wider">
                      {t('ledger.totalCr')} · {creditLines.length}
                    </p>
                  </div>
                  <div>
                    {creditLines.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400">
                        {t('ledger.noCredits')}
                      </p>
                    ) : (
                      <List
                        height={Math.min(360, Math.max(120, creditLines.length * 48))}
                        itemCount={creditLines.length}
                        itemSize={48}
                        width="100%"
                      >
                        {TAccountCreditRow}
                      </List>
                    )}
                  </div>
                  <div className="bg-blue-50 dark:bg-blue-950/20 px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex justify-between">
                    <span className="text-xs font-bold text-blue-700 dark:text-blue-300">
                      {t('ledger.totalCr')}
                    </span>
                    <span className="text-xs font-bold font-mono tabular-nums text-blue-700 dark:text-blue-300">
                      {formatMoney(ledger.totalCredits, currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-6 py-3 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  {t('ledger.netBalance')} (
                  {selectedAccount?.normalBalance === 'debit'
                    ? t('normalBalance.debit')
                    : t('normalBalance.credit')}
                  )
                </span>
                <span
                  className={`text-base font-bold font-mono tabular-nums ${
                    ledger.closingBalance < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {formatBalance(ledger.closingBalance)}
                </span>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};

export default LedgerPage;
