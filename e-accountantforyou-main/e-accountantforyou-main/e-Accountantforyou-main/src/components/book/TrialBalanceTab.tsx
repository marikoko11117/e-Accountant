import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Lock,
  Unlock,
  FolderPlus,
  Loader2,
  ChevronDown,
  ChevronUp,
  Stamp,
} from 'lucide-react';
import { Account } from '../../types/account';
import { JournalEntry } from '../../types/journal';
import { JournalBook, RevisionStatus } from '../../types/book';
import {
  computeTrialBalance,
  TrialBalanceStage,
  buildClosingEntryPlan,
  isPermanentAccount,
} from '../../utils/financialCalculations';
import { EmptyTrialBalanceState } from '../common/EmptyState';
import { formatMoney } from '../../utils/formatMoney';
import { getCurrencySymbol, getPreferredCurrency } from '../../utils/money';
import { todayLocalISO } from '../../utils/dates';

interface TrialBalanceTabProps {
  book: JournalBook;
  accounts: Account[];
  entries: JournalEntry[];
  currency?: string;
  onAdvanceRevision: (status: RevisionStatus, note: string) => Promise<void>;
  onPostClosingEntry?: (closingDate: string) => Promise<void>;
  onCarryForwardNextPeriod?: (nextPeriodLabel: string, nextTitle: string) => Promise<void>;
  onGoToFinancialHealth: () => void;
  onGoToJournal?: () => void;
  onOpenDigitalSignature?: () => void;
}

export const TrialBalanceTab: React.FC<TrialBalanceTabProps> = ({
  book,
  accounts,
  entries,
  currency = getPreferredCurrency(),
  onAdvanceRevision,
  onPostClosingEntry,
  onCarryForwardNextPeriod,
  onGoToFinancialHealth,
  onGoToJournal,
  onOpenDigitalSignature,
}) => {
  const [stageView, setStageView] = useState<TrialBalanceStage>('all');
  const [showClosingPanel, setShowClosingPanel] = useState(false);
  const [closingDate, setClosingDate] = useState(() => todayLocalISO());
  const [nextPeriodLabel, setNextPeriodLabel] = useState(() => {
    const yrMatch = book.periodLabel.match(/\d{4}/);
    if (yrMatch) {
      const nextYr = parseInt(yrMatch[0], 10) + 1;
      return book.periodLabel.replace(yrMatch[0], String(nextYr));
    }
    return `Next Period · ${book.periodLabel}`;
  });
  const [nextBookTitle, setNextBookTitle] = useState(() => `${book.title} (Next Period)`);
  const [isClosing, setIsClosing] = useState(false);
  const [isCarryingForward, setIsCarryingForward] = useState(false);
  const [cycleMessage, setCycleMessage] = useState<string | null>(null);
  const [cycleError, setCycleError] = useState<string | null>(null);

  const trialBalance = useMemo(
    () => computeTrialBalance(accounts, entries, stageView),
    [accounts, entries, stageView]
  );
  const nonZeroItems = trialBalance.items.filter((i) => i.debit > 0 || i.credit > 0);

  const closingPlan = useMemo(
    () => buildClosingEntryPlan(accounts, entries, book.periodLabel),
    [accounts, entries, book.periodLabel]
  );

  const handleRunClosing = async () => {
    if (!onPostClosingEntry) return;
    setIsClosing(true);
    setCycleError(null);
    setCycleMessage(null);
    try {
      await onPostClosingEntry(closingDate);
      setStageView('post-closing');
      setCycleMessage('Closing entry posted and period marked Closed.');
    } catch (err: unknown) {
      setCycleError(err instanceof Error ? err.message : 'Unable to post closing entry.');
    } finally {
      setIsClosing(false);
    }
  };

  const handleCarryForward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCarryForwardNextPeriod) return;
    setIsCarryingForward(true);
    setCycleError(null);
    setCycleMessage(null);
    try {
      await onCarryForwardNextPeriod(nextPeriodLabel.trim(), nextBookTitle.trim());
    } catch (err: unknown) {
      setCycleError(err instanceof Error ? err.message : 'Unable to carry forward balances.');
    } finally {
      setIsCarryingForward(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div
            className={`w-9 h-9 rounded-xl neo-inset flex items-center justify-center shrink-0 ${
              trialBalance.isBalanced ? 'text-emerald-600' : 'text-amber-600'
            }`}
          >
            {trialBalance.isBalanced ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
          </div>
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              {trialBalance.isBalanced
                ? 'Trial Balance Verified (Total DR = Total CR)'
                : `Out of Balance by ${formatMoney(trialBalance.difference, currency)}`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {nonZeroItems.length} active accounts · {entries.length} journal entries
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {book.revisionStatus === 'Unadjusted' && (
            <button
              type="button"
              onClick={() =>
                onAdvanceRevision('Adjusted', 'Trial Balance verified and marked Adjusted.')
              }
              className="neo-btn px-3.5 py-2 text-xs font-bold whitespace-nowrap"
            >
              Mark as Adjusted
            </button>
          )}

          {(onPostClosingEntry || onCarryForwardNextPeriod) && (
            <button
              type="button"
              onClick={() => setShowClosingPanel((prev) => !prev)}
              className="neo-btn inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold whitespace-nowrap"
            >
              {book.revisionStatus === 'Closed' ? (
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-brand-600" />
              )}
              <span>Period-End Closing</span>
              {showClosingPanel ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {onOpenDigitalSignature && book.revisionStatus !== 'Closed' && (
            <button
              type="button"
              onClick={onOpenDigitalSignature}
              className="neo-btn inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold text-rose-700 dark:text-rose-400 whitespace-nowrap"
            >
              <Stamp className="w-3.5 h-3.5" />
              <span>Close Book &amp; Sign</span>
            </button>
          )}

          <button
            type="button"
            onClick={onGoToFinancialHealth}
            className="neo-btn-primary inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-bold whitespace-nowrap"
          >
            <span>Open Financial Health</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Segmented Cycle Stage Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="neo-inset p-1 inline-flex flex-wrap gap-1 w-fit">
          {(
            [
              { id: 'all', label: 'All Posted' },
              { id: 'unadjusted', label: 'Unadjusted' },
              { id: 'adjusted', label: 'Adjusted' },
              { id: 'post-closing', label: 'Post-Closing' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStageView(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                stageView === tab.id
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400">
          {stageView === 'unadjusted'
            ? 'Excludes adjusting and closing entries'
            : stageView === 'adjusted'
            ? 'Includes operating, reversing, and adjusting entries'
            : stageView === 'post-closing'
            ? 'Shows permanent balances remaining after closing entries'
            : 'Complete posted ledger summary'}
        </span>
      </div>

      {/* Expandable Period-End Closing & Carry-Forward Tools */}
      {showClosingPanel && (
        <div className="neo-card p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Period-End Closing &amp; Next-Period Carry-Forward
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Zero temporary Revenue, Expense, and Draws accounts into Retained Earnings, then lock or roll forward permanent balances.
              </p>
            </div>

            {book.revisionStatus === 'Closed' && (
              <button
                type="button"
                onClick={() =>
                  onAdvanceRevision('Adjusted', 'Reopened book for post-close adjusting revision.')
                }
                className="neo-btn inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-bold whitespace-nowrap"
              >
                <Unlock className="w-3.5 h-3.5 text-amber-600" />
                <span>Reopen Book</span>
              </button>
            )}
          </div>

          {cycleError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {cycleError}
            </div>
          )}
          {cycleMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
              {cycleMessage}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Step A: Post Closing Entry */}
            <div className="neo-inset p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-display font-bold text-slate-900 dark:text-white">
                  1. Close Temporary Accounts
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {closingPlan.temporaryAccountCount} accounts to close
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums pt-1">
                <div>
                  <span className="text-[11px] font-sans text-slate-500 block">Revenues</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {formatMoney(closingPlan.totalRevenueClosed, currency)}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] font-sans text-slate-500 block">Expenses</span>
                  <strong className="text-rose-600 dark:text-rose-400">
                    {formatMoney(closingPlan.totalExpenseClosed, currency)}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-sans text-slate-500 block">Net Income</span>
                  <strong className="text-brand-600 dark:text-brand-400">
                    {formatMoney(closingPlan.netIncomeTransferred, currency)}
                  </strong>
                </div>
              </div>

              {closingPlan.canClose ? (
                <div className="flex flex-col sm:flex-row sm:items-end gap-2 pt-2">
                  <div className="flex-1">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Closing Entry Date
                    </label>
                    <input
                      type="date"
                      value={closingDate}
                      onChange={(e) => setClosingDate(e.target.value)}
                      className="w-full neo-card px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleRunClosing}
                    disabled={isClosing}
                    className="neo-btn-primary inline-flex items-center justify-center space-x-1.5 px-4 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-50"
                  >
                    {isClosing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    <span>Post Closing Entry</span>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  {closingPlan.reason}
                </p>
              )}
            </div>

            {/* Step B: Carry Forward Permanent Balances to Next Period Book */}
            {onCarryForwardNextPeriod && (
              <form onSubmit={handleCarryForward} className="neo-inset p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-display font-bold text-slate-900 dark:text-white">
                    2. Carry Forward to Next Period Book
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">Permanent Balances</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Next Book Title
                    </label>
                    <input
                      type="text"
                      required
                      value={nextBookTitle}
                      onChange={(e) => setNextBookTitle(e.target.value)}
                      className="w-full neo-card px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Period Label
                    </label>
                    <input
                      type="text"
                      required
                      value={nextPeriodLabel}
                      onChange={(e) => setNextPeriodLabel(e.target.value)}
                      className="w-full neo-card px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={isCarryingForward}
                    className="neo-btn inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-bold text-brand-600 dark:text-brand-400 whitespace-nowrap disabled:opacity-50"
                  >
                    {isCarryingForward ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FolderPlus className="w-3.5 h-3.5" />
                    )}
                    <span>Create &amp; Carry Forward</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Classical Two-Column Trial Balance Sheet */}
      {nonZeroItems.length === 0 ? (
        <EmptyTrialBalanceState
          onAction={onGoToJournal}
          actionTo={onGoToJournal ? undefined : '/journal'}
        />
      ) : (
        <div className="neo-card p-6 bg-[#fcfbf7] dark:bg-[#141a29]">
          <div className="text-center pb-4 mb-4 border-b-2 border-slate-300 dark:border-slate-700">
            <h3 className="font-serif text-base font-bold text-slate-900 dark:text-white">
              {book.title} — {stageView === 'unadjusted' ? 'Unadjusted ' : stageView === 'adjusted' ? 'Adjusted ' : stageView === 'post-closing' ? 'Post-Closing ' : ''}Trial Balance
            </h3>
            <p className="text-xs font-mono text-slate-500 mt-0.5">
              {book.periodLabel} · Revision {book.revisionNumber} ({book.revisionStatus})
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b-2 border-slate-300 dark:border-slate-700 text-[11px] font-mono uppercase text-slate-500">
                  <th className="py-2.5 px-3 w-24">Code</th>
                  <th className="py-2.5 px-3">Account Title</th>
                  <th className="py-2.5 px-3 w-40">Class</th>
                  <th className="py-2.5 px-3 text-right w-36 text-emerald-700 dark:text-emerald-400">
                    Debit ({getCurrencySymbol(currency)})
                  </th>
                  <th className="py-2.5 px-3 text-right w-36 text-blue-700 dark:text-blue-400">
                    Credit ({getCurrencySymbol(currency)})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {nonZeroItems.map((item) => {
                  const permanent = isPermanentAccount(item.account);
                  return (
                    <tr key={item.account.id} className="hover:bg-slate-100/50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 px-3 font-mono font-bold text-brand-600 dark:text-brand-400">
                        {item.account.code}
                      </td>
                      <td className="py-2.5 px-3 font-serif font-semibold text-slate-900 dark:text-slate-100">
                        {item.account.name}
                      </td>
                      <td className="py-2.5 px-3 capitalize text-slate-500">
                        {item.account.type} · {permanent ? 'Permanent' : 'Temporary'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {item.debit > 0 ? formatMoney(item.debit, currency) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-blue-700 dark:text-blue-400">
                        {item.credit > 0 ? formatMoney(item.credit, currency) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-b-4 border-double border-slate-400 dark:border-slate-600 font-mono font-bold text-sm bg-slate-100/60 dark:bg-slate-900/60">
                  <td colSpan={3} className="py-3.5 px-3 font-sans text-slate-900 dark:text-white">
                    Trial Balance Totals
                  </td>
                  <td className="py-3.5 px-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatMoney(trialBalance.totalDebit, currency)}
                  </td>
                  <td className="py-3.5 px-3 text-right tabular-nums text-blue-700 dark:text-blue-400">
                    {formatMoney(trialBalance.totalCredit, currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

