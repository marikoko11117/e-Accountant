import React, { useState, useMemo } from 'react';
import {
  Plus,
  Edit2,
  Archive,
  RotateCcw,
  Trash2,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
} from 'lucide-react';
import { Account, AccountType } from '../../types/account';
import { useLanguage } from '../../context/LanguageContext';
import { formatMoney } from '../../utils/formatMoney';

interface SubfolderShelfViewProps {
  accounts: Account[];
  currency?: string;
  onEdit: (account: Account) => void;
  onAction: (account: Account, type: 'archive' | 'unarchive' | 'delete') => void;
  onNewSubAccount?: (initialDigit?: string, accountType?: AccountType) => void;
}

interface SeriesGroup {
  id: string;
  initialDigit: string;
  rangeLabel: string;
  title: string;
  type: AccountType;
  subtitle: string;
  accounts: Account[];
  debitTotal: number;
  creditTotal: number;
}

const SERIES_META: Record<string, { title: string; type: AccountType; subtitle: string }> = {
  '1': {
    title: 'Assets & Cash Reserves',
    type: 'asset',
    subtitle: 'Operating bank checking, petty cash funds, receivables, inventory & equipment',
  },
  '2': {
    title: 'Liabilities & Payables',
    type: 'liability',
    subtitle: 'Vendor accounts payable, credit cards, accrued payroll, and notes payable',
  },
  '3': {
    title: 'Equity & Owner Capital',
    type: 'equity',
    subtitle: "Owner's capital contributions, draws, and retained earnings",
  },
  '4': {
    title: 'Income & Client Revenue',
    type: 'income',
    subtitle: 'Professional services revenue, client retainers, and other income',
  },
  '5': {
    title: 'Operating Expenses',
    type: 'expense',
    subtitle: 'Rent, staff compensation, contractors, software, marketing & office supplies',
  },
};

export const SubfolderShelfView: React.FC<SubfolderShelfViewProps> = ({
  accounts,
  currency = 'USD',
  onEdit,
  onAction,
  onNewSubAccount,
}) => {
  const { t } = useLanguage();
  const [expandedSeries, setExpandedSeries] = useState<Set<string>>(
    () => new Set(['series-1', 'series-2', 'series-3', 'series-4', 'series-5'])
  );

  const seriesGroups: SeriesGroup[] = useMemo(() => {
    const digitMap = new Map<string, Account[]>();

    for (const acc of accounts) {
      const firstDigit = acc.code.trim().charAt(0) || '1';
      const list = digitMap.get(firstDigit) || [];
      list.push(acc);
      digitMap.set(firstDigit, list);
    }

    const presentDigits = Array.from(
      new Set(['1', '2', '3', '4', '5', ...Array.from(digitMap.keys())])
    ).sort();

    return presentDigits.map((digit) => {
      const items = (digitMap.get(digit) || []).sort((a, b) =>
        a.code.localeCompare(b.code, undefined, { numeric: true })
      );
      const meta = SERIES_META[digit] || {
        title: `${digit}000s Series Accounts`,
        type: (items[0]?.type || 'asset') as AccountType,
        subtitle: `Accounts registered in the ${digit}000–${digit}999 code range`,
      };

      let debitTotal = 0;
      let creditTotal = 0;
      for (const acc of items) {
        if (acc.normalBalance === 'debit') debitTotal += acc.currentBalance || 0;
        else creditTotal += acc.currentBalance || 0;
      }

      return {
        id: `series-${digit}`,
        initialDigit: digit,
        rangeLabel: `Series ${digit}000–${digit}999`,
        title: meta.title,
        type: meta.type,
        subtitle: meta.subtitle,
        accounts: items,
        debitTotal,
        creditTotal,
      };
    });
  }, [accounts]);

  const toggleSeries = (id: string) => {
    setExpandedSeries((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {/* Slim Compliance Register Control Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 px-1">
        <span className="font-mono uppercase tracking-wider text-[11px]">
          Ruled Compliance Sheets · Grouped by Account Code Series (1000–5999)
        </span>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => setExpandedSeries(new Set(seriesGroups.map((g) => g.id)))}
            className="neo-btn px-3 py-1.5 text-[11px] font-semibold"
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={() => setExpandedSeries(new Set())}
            className="neo-btn px-3 py-1.5 text-[11px] font-semibold"
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* Ruled Compliance Sheets by Account Series */}
      {seriesGroups.map((group) => {
        const isExpanded = expandedSeries.has(group.id);
        const childMap = new Map<string, Account[]>();
        const roots: Account[] = [];

        for (const acc of group.accounts) {
          if (acc.parentAccountId && group.accounts.some((p) => p.id === acc.parentAccountId)) {
            const list = childMap.get(acc.parentAccountId) || [];
            list.push(acc);
            childMap.set(acc.parentAccountId, list);
          } else {
            roots.push(acc);
          }
        }

        const orderedRows: Array<{ account: Account; isChild: boolean }> = [];
        for (const r of roots) {
          orderedRows.push({ account: r, isChild: false });
          for (const child of childMap.get(r.id) || []) {
            orderedRows.push({ account: child, isChild: true });
          }
        }

        return (
          <div key={group.id} className="neo-card p-3 sm:p-4">
            <div className="border-2 border-slate-300 dark:border-slate-700/80 rounded-2xl bg-[#fffef9] dark:bg-[#111726] overflow-hidden">
              {/* Compliance Sheet Series Header */}
              <div
                onClick={() => toggleSeries(group.id)}
                className="px-4 sm:px-5 py-3.5 border-b-2 border-slate-400/80 dark:border-slate-600/80 bg-[#f6f4ea] dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3 cursor-pointer select-none"
              >
                <div className="flex items-start space-x-2.5 min-w-0">
                  <span className="mt-1 text-slate-400">
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-mono uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      {group.type} · {group.rangeLabel} · {group.accounts.length}{' '}
                      {group.accounts.length === 1 ? 'Account' : 'Accounts'}
                    </p>
                    <h3 className="font-serif font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                      {group.title}
                    </h3>
                  </div>
                </div>

                <div
                  className="flex items-center space-x-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!isExpanded && (
                    <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums hidden sm:inline">
                      DR {formatMoney(group.debitTotal, currency)} · CR {formatMoney(group.creditTotal, currency)}
                    </span>
                  )}

                  {onNewSubAccount && (
                    <button
                      type="button"
                      onClick={() => onNewSubAccount(group.initialDigit, group.type)}
                      className="neo-btn px-3 py-1.5 text-[11px] font-semibold inline-flex items-center space-x-1 text-brand-600 dark:text-brand-400"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add #{group.initialDigit}000</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Ruled Table Rows */}
              {isExpanded && (
                <>
                  {orderedRows.length === 0 ? (
                    <div className="px-5 py-6 text-center font-serif italic text-xs text-slate-400">
                      No accounts registered in {group.rangeLabel} yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-300 dark:border-slate-700/80 text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-[#faf7ec] dark:bg-slate-900/50">
                            <th className="py-2 px-3 text-left border-r border-slate-300 dark:border-slate-700/80">
                              {t('common.account')}
                            </th>
                            <th className="py-2 px-3 text-center w-20 border-r border-slate-300 dark:border-slate-700/80">
                              {t('accounts.code')}
                            </th>
                            <th className="py-2 px-3 text-right w-32 border-r border-slate-300 dark:border-slate-700/80">
                              {t('journal.debitLabel')}
                            </th>
                            <th className="py-2 px-3 text-right w-32 border-r border-slate-300 dark:border-slate-700/80">
                              {t('journal.creditLabel')}
                            </th>
                            <th className="py-2 px-3 text-center w-28">{t('common.actions')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sky-200/60 dark:divide-slate-800/90">
                          {orderedRows.map(({ account: acc, isChild }) => {
                            const isArchived = acc.status === 'archived';
                            const isDebitNormal = acc.normalBalance === 'debit';
                            const balFormatted = formatMoney(acc.currentBalance || 0, currency);

                            return (
                              <tr
                                key={acc.id}
                                className={`group transition-colors hover:bg-slate-100/60 dark:hover:bg-slate-800/35 ${
                                  isArchived ? 'opacity-55' : ''
                                }`}
                              >
                                <td
                                  className={`py-2.5 px-3 border-r border-slate-300 dark:border-slate-700/80 ${
                                    isChild ? 'pl-9' : ''
                                  }`}
                                >
                                  <div className="flex items-baseline gap-1.5">
                                    {isChild && (
                                      <CornerDownRight className="w-3 h-3 text-slate-400 shrink-0 self-center" />
                                    )}
                                    <span className="font-serif font-bold text-slate-900 dark:text-white text-[13px]">
                                      {acc.name}
                                    </span>
                                    {isArchived && (
                                      <span className="font-mono text-xs text-amber-600 dark:text-amber-400 ml-1">
                                        [{t('common.archive')}]
                                      </span>
                                    )}
                                  </div>
                                  {acc.description && (
                                    <p className="font-serif italic text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                      ({acc.description})
                                    </p>
                                  )}
                                </td>

                                <td className="py-2.5 px-3 border-r border-slate-300 dark:border-slate-700/80 text-center font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                  {acc.code}
                                </td>

                                <td className="py-2.5 px-3 border-r border-slate-300 dark:border-slate-700/80 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                                  {isDebitNormal ? balFormatted : ''}
                                </td>

                                <td className="py-2.5 px-3 border-r border-slate-300 dark:border-slate-700/80 text-right font-mono tabular-nums font-semibold text-sky-600 dark:text-sky-400">
                                  {!isDebitNormal ? balFormatted : ''}
                                </td>

                                <td className="py-2.5 px-2 text-center">
                                  <div className="inline-flex items-center justify-center space-x-1">
                                    <button
                                      type="button"
                                      onClick={() => onEdit(acc)}
                                      title={t('common.edit')}
                                      aria-label={t('accounts.editAria').replace('{name}', acc.name)}
                                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    {acc.status === 'active' ? (
                                      <button
                                        type="button"
                                        onClick={() => onAction(acc, 'archive')}
                                        title={t('common.archive')}
                                        aria-label={t('accounts.archiveAria').replace('{name}', acc.name)}
                                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-amber-500 transition-colors"
                                      >
                                        <Archive className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => onAction(acc, 'unarchive')}
                                        title={t('common.unarchive')}
                                        aria-label={t('accounts.unarchiveAria').replace('{name}', acc.name)}
                                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-emerald-500 transition-colors"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onAction(acc, 'delete')}
                                      title={t('common.delete')}
                                      aria-label={t('accounts.deleteAria').replace('{name}', acc.name)}
                                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-500 transition-colors"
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
                  )}

                  {/* Ruled Carried-Forward Footer */}
                  <div className="px-4 sm:px-5 py-2.5 bg-[#f6f4ea] dark:bg-slate-900/90 border-t-2 border-slate-400/80 dark:border-slate-600/80 flex flex-wrap justify-between gap-2 text-xs font-mono font-bold">
                    <span className="text-slate-600 dark:text-slate-300">
                      {group.rangeLabel} Carried Forward
                    </span>
                    <span className="tabular-nums text-slate-900 dark:text-white">
                      DR {formatMoney(group.debitTotal, currency)} · CR {formatMoney(group.creditTotal, currency)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
