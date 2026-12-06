import React, { useMemo } from 'react';
import { ChevronDown, ChevronRight, Paperclip, ExternalLink, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Account } from '../../types/account';
import { JournalEntry } from '../../types/journal';
import { formatAccountingCredit, formatMoney } from '../../utils/formatMoney';
import { getCurrencySymbol } from '../../utils/money';
import { formatDisplayDate } from '../../utils/dates';
import { DateFormatPreference, usePreferredDateFormat } from '../../utils/userPreferences';

interface AccountDrillDownRowProps {
  account: Account;
  amount: number;
  entries: JournalEntry[];
  isExpanded: boolean;
  onToggle: () => void;
  onPreviewAttachment?: (url: string, name: string) => void;
  prefixNegative?: boolean;
  accentColor?: 'emerald' | 'amber' | 'purple' | 'rose' | 'brand' | 'blue';
  currency?: string;
  dateFormat?: DateFormatPreference;
}

export const AccountDrillDownRow: React.FC<AccountDrillDownRowProps> = ({
  account,
  amount,
  entries,
  isExpanded,
  onToggle,
  onPreviewAttachment,
  prefixNegative = false,
  accentColor = 'brand',
  currency = 'USD',
  dateFormat,
}) => {
  const [preferredDateFormat] = usePreferredDateFormat();
  const activeDateFormat = dateFormat || preferredDateFormat;
  // Find all active journal transactions that reference this account
  const matchingTransactions = useMemo(() => {
    const list: Array<{
      entryId: string;
      entryNumber: string;
      referenceNumber?: string;
      accountRef?: string;
      entryDate: string;
      description: string;
      memo: string;
      debit: number;
      credit: number;
      attachmentUrl?: string | null;
      attachmentName?: string | null;
    }> = [];

    for (const entry of entries) {
      if (entry.status === 'voided') continue;
      for (const line of entry.lines || []) {
        if (line.accountId === account.id) {
          list.push({
            entryId: entry.id,
            entryNumber: entry.entryNumber,
            referenceNumber: entry.referenceNumber,
            accountRef: line.accountRef,
            entryDate: entry.entryDate,
            description: entry.description,
            memo: line.lineDescription || entry.description,
            debit: line.debit,
            credit: line.credit,
            attachmentUrl: entry.attachmentUrl,
            attachmentName: entry.attachmentName,
          });
        }
      }
    }

    return list.sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.entryNumber.localeCompare(a.entryNumber));
  }, [entries, account.id]);

  const totalDebits = useMemo(
    () => matchingTransactions.reduce((sum, tx) => sum + tx.debit, 0),
    [matchingTransactions]
  );
  const totalCredits = useMemo(
    () => matchingTransactions.reduce((sum, tx) => sum + tx.credit, 0),
    [matchingTransactions]
  );

  const formattedAmount = prefixNegative
    ? formatAccountingCredit(amount, currency)
    : formatMoney(amount, currency);

  const accentBadgeClass = {
    emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-500/20',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border-amber-500/20',
    purple: 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400 border-purple-500/20',
    rose: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border-rose-500/20',
    brand: 'bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-400 border-brand-500/20',
    blue: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border-blue-500/20',
  }[accentColor];

  return (
    <div className="w-full">
      {/* Account Master Row */}
      <button
        type="button"
        onClick={onToggle}
        className={`w-full flex items-center justify-between text-xs px-3 py-2 rounded-xl transition-all text-left group ${
          isExpanded
            ? 'bg-brand-500/10 dark:bg-brand-500/15 border border-brand-500/30'
            : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
        }`}
        title={`Click to drill down into ${account.name} transactions`}
      >
        <div className="flex items-center space-x-2.5 min-w-0 pr-2">
          <span className="text-slate-400 group-hover:text-brand-600 transition-colors shrink-0">
            {isExpanded ? (
              <ChevronDown className="w-4 h-4 text-brand-600" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </span>

          <span
            className={`font-mono font-bold px-2 py-0.5 rounded-lg border text-[11px] shrink-0 ${accentBadgeClass}`}
          >
            {account.code}
          </span>

          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
            {account.name}
          </span>

          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${
              matchingTransactions.length > 0
                ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                : 'bg-slate-100 dark:bg-slate-800/40 text-slate-400 italic'
            }`}
          >
            {matchingTransactions.length > 0
              ? `${matchingTransactions.length} ${
                  matchingTransactions.length === 1 ? 'entry' : 'entries'
                }`
              : 'Opening bal.'}
          </span>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          <span
            className={`font-mono font-bold text-xs ${
              prefixNegative ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
            }`}
          >
            {formattedAmount}
          </span>

          <span className="text-[10px] text-brand-600 dark:text-brand-400 font-semibold hidden sm:inline">
            {isExpanded ? 'Collapse' : 'Drill down'}
          </span>
        </div>
      </button>

      {/* Expanded Drill-Down Sub-Table */}
      {isExpanded && (
        <div className="mt-2 mb-3 ml-2 sm:ml-6 p-3.5 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 shadow-lg space-y-3">
          {/* Sub-table Header Context */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800 text-[11px]">
            <div className="flex items-center space-x-2">
              <span className="font-bold text-slate-800 dark:text-slate-200">
                General Ledger Breakdown: {account.code} · {account.name}
              </span>
              <span className="text-slate-400">({account.type.toUpperCase()} · Normal {account.normalBalance.toUpperCase()})</span>
            </div>

            <div className="flex items-center space-x-3 font-mono text-[11px] text-slate-600 dark:text-slate-400">
              <span>DR Sum: <strong className="text-emerald-600 dark:text-emerald-400">{formatMoney(totalDebits, currency)}</strong></span>
              <span>CR Sum: <strong className="text-blue-600 dark:text-blue-400">{formatMoney(totalCredits, currency)}</strong></span>
              <Link
                to="/journal"
                className="inline-flex items-center space-x-1 text-brand-600 hover:text-brand-500 font-sans font-bold"
                title="View in Journal Ledger"
              >
                <span>Journal</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </div>

          {/* Transactions List */}
          {matchingTransactions.length === 0 ? (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-slate-500 text-xs flex items-center space-x-2">
              <Info className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                No active journal entry transactions recorded for this account. Current balance of{' '}
                <strong className="font-mono text-slate-800 dark:text-slate-200">{formattedAmount}</strong> originates from initial opening balance setup or fiscal period retained roll-over.
              </span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase text-[10px] tracking-wider">
                    <th className="py-2 px-2.5">Date</th>
                    <th className="py-2 px-2.5">Entry #</th>
                    <th className="py-2 px-2.5">Ref #</th>
                    <th className="py-2 px-2.5">Memo / Description</th>
                    <th className="py-2 px-2.5 text-right font-mono text-emerald-600 dark:text-emerald-400">
                      Debit ({getCurrencySymbol(currency)})
                    </th>
                    <th className="py-2 px-2.5 text-right font-mono text-blue-600 dark:text-blue-400">
                      Credit ({getCurrencySymbol(currency)})
                    </th>
                    <th className="py-2 px-2.5 text-center">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono text-[11px]">
                  {matchingTransactions.map((tx, idx) => (
                    <tr
                      key={`${tx.entryId}-${idx}`}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2 px-2.5 font-sans text-slate-500 whitespace-nowrap">
                        {formatDisplayDate(tx.entryDate, activeDateFormat)}
                      </td>

                      <td className="py-2 px-2.5 font-bold text-brand-600 dark:text-brand-400 whitespace-nowrap">
                        {tx.entryNumber}
                      </td>

                      <td className="py-2 px-2.5 font-sans text-slate-500 whitespace-nowrap">
                        {tx.accountRef || tx.referenceNumber || '—'}
                      </td>

                      <td className="py-2 px-2.5 font-sans text-slate-800 dark:text-slate-200 max-w-xs truncate">
                        {tx.memo}
                      </td>

                      <td className="py-2 px-2.5 text-right text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                        {tx.debit > 0 ? formatMoney(tx.debit, currency) : '—'}
                      </td>

                      <td className="py-2 px-2.5 text-right text-blue-600 dark:text-blue-400 font-semibold whitespace-nowrap">
                        {tx.credit > 0 ? formatMoney(tx.credit, currency) : '—'}
                      </td>

                      <td className="py-2 px-2.5 text-center whitespace-nowrap">
                        {tx.attachmentUrl ? (
                          <button
                            type="button"
                            onClick={() => onPreviewAttachment && onPreviewAttachment(tx.attachmentUrl!, tx.attachmentName || 'Receipt')}
                            className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 hover:bg-emerald-100 transition-colors font-sans text-[10px] font-bold"
                            title="Click to view attached receipt/invoice photo"
                          >
                            <Paperclip className="w-3 h-3 text-emerald-600" />
                            <span>View</span>
                          </button>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 dark:border-slate-800 font-bold bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-mono">
                    <td colSpan={4} className="py-2 px-2.5 font-sans text-slate-700 dark:text-slate-300">
                      Total Period Activity from {matchingTransactions.length} Journal {matchingTransactions.length === 1 ? 'Line' : 'Lines'}
                    </td>
                    <td className="py-2 px-2.5 text-right text-emerald-600 dark:text-emerald-400">
                      {formatMoney(totalDebits, currency)}
                    </td>
                    <td className="py-2 px-2.5 text-right text-blue-600 dark:text-blue-400">
                      {formatMoney(totalCredits, currency)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
