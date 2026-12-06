import React, { useState, useMemo } from 'react';
import { ShieldCheck, AlertTriangle, AlertCircle, X, TrendingUp, Landmark } from 'lucide-react';
import { Account } from '../../types/account';
import { JournalEntry } from '../../types/journal';
import { JournalBook, EntityBook } from '../../types/book';
import { computeIncomeStatement, computeBalanceSheet } from '../../utils/financialCalculations';
import { AccountDrillDownRow } from '../reports/AccountDrillDownRow';
import { EmptyFinancialHealthState } from '../common/EmptyState';
import { Modal } from '../common/Modal';
import { formatMoney, formatAccountingCredit } from '../../utils/formatMoney';

interface FinancialHealthTabProps {
  entity?: EntityBook | null;
  book: JournalBook;
  accounts: Account[];
  entries: JournalEntry[];
  currency?: string;
  onGoToJournal?: () => void;
}

interface WatchbizAlert {
  id: string;
  severity: 'healthy' | 'warning' | 'critical';
  title: string;
  metric: string;
  detail: string;
}

export const FinancialHealthTab: React.FC<FinancialHealthTabProps> = ({
  entity,
  book,
  accounts,
  entries,
  currency: currencyProp,
  onGoToJournal,
}) => {
  const currency = currencyProp || entity?.baseCurrency || 'USD';
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [previewAttachment, setPreviewAttachment] = useState<{ url: string; name: string } | null>(null);

  const incomeStatement = useMemo(() => computeIncomeStatement(accounts), [accounts]);
  const balanceSheet = useMemo(
    () => computeBalanceSheet(accounts, incomeStatement.netIncome),
    [accounts, incomeStatement.netIncome]
  );

  // WATCHBIZ-style Early Warning Health Signals derived directly from live book figures
  const watchbizAlerts = useMemo<WatchbizAlert[]>(() => {
    const liquidCash = accounts
      .filter((a) => a.type === 'asset' && (a.code.startsWith('10') || a.name.toLowerCase().includes('cash')))
      .reduce((s, a) => s + a.currentBalance, 0);

    const monthlyBurn = Math.max(incomeStatement.totalExpenses + incomeStatement.totalCostOfSales, 1);
    const runwayMonths = liquidCash / monthlyBurn;
    const profitMargin =
      incomeStatement.totalRevenue > 0
        ? (incomeStatement.netIncome / incomeStatement.totalRevenue) * 100
        : 0;
    const debtRatio =
      balanceSheet.totalAssets > 0
        ? (balanceSheet.totalLiabilities / balanceSheet.totalAssets) * 100
        : 0;

    const alerts: WatchbizAlert[] = [];

    alerts.push({
      id: 'cash-runway',
      severity: runwayMonths >= 3 ? 'healthy' : runwayMonths >= 1.2 ? 'warning' : 'critical',
      title: 'Cash Runway Coverage',
      metric: `${runwayMonths.toFixed(1)} months`,
      detail:
        runwayMonths >= 3
          ? `Liquid cash (${formatMoney(liquidCash, currency, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}) covers more than 3 cycles of current operating expenses.`
          : `Liquid cash is tight relative to ${formatMoney(monthlyBurn, currency, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} current expense burn. Accelerate receivables collection.`,
    });

    alerts.push({
      id: 'operating-margin',
      severity: profitMargin >= 15 ? 'healthy' : profitMargin > 0 ? 'warning' : 'critical',
      title: 'Net Profit Margin',
      metric: `${profitMargin.toFixed(1)}%`,
      detail:
        profitMargin >= 15
          ? `Healthy net profitability (${formatMoney(incomeStatement.netIncome, currency)} net surplus on ${formatMoney(incomeStatement.totalRevenue, currency)} revenue).`
          : profitMargin > 0
          ? 'Positive margin, though operating costs absorb most incoming revenue.'
          : 'Expenses currently meet or exceed revenue recorded in this book.',
    });

    alerts.push({
      id: 'debt-leverage',
      severity: debtRatio <= 45 ? 'healthy' : debtRatio <= 75 ? 'warning' : 'critical',
      title: 'Liabilities to Assets Ratio',
      metric: `${debtRatio.toFixed(1)}%`,
      detail:
        debtRatio <= 45
          ? `Low leverage: ${formatMoney(balanceSheet.totalLiabilities, currency)} liabilities against ${formatMoney(balanceSheet.totalAssets, currency)} total assets.`
          : 'Payables and debt represent a high share of total assets.',
    });

    return alerts;
  }, [accounts, incomeStatement, balanceSheet, currency]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const hasPostedActivity =
    entries.length > 0 || accounts.some((a) => Math.abs(a.currentBalance || 0) > 0);

  if (!hasPostedActivity) {
    return (
      <EmptyFinancialHealthState
        onAction={onGoToJournal}
        actionTo={onGoToJournal ? undefined : '/journal'}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Financial Vital Signs (WATCHBIZ) */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Financial Health & Vital Signs — {book.title}
          </h2>
          <span className="text-xs text-slate-500">
            Click any statement line below to inspect underlying entries
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {watchbizAlerts.map((alert) => {
            const Icon =
              alert.severity === 'healthy'
                ? ShieldCheck
                : alert.severity === 'warning'
                ? AlertTriangle
                : AlertCircle;
            const colorClass =
              alert.severity === 'healthy'
                ? 'text-emerald-600 dark:text-emerald-400'
                : alert.severity === 'warning'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-rose-600 dark:text-rose-400';

            return (
              <div key={alert.id} className="neo-card p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center space-x-1.5 text-xs font-bold ${colorClass}`}>
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{alert.title}</span>
                  </span>
                  <span className={`font-mono font-bold text-sm tabular-nums ${colorClass}`}>
                    {alert.metric}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {alert.detail}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* P&L and Balance Sheet with Live Drill-Down */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Income Statement (P&L) */}
        <div className="neo-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center space-x-2">
              <TrendingUp className="w-4 h-4 text-brand-600" />
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Income Statement (P&L)
              </h3>
            </div>
            <span
              className={`font-mono font-bold text-sm tabular-nums ${
                incomeStatement.netIncome >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              Net {formatMoney(incomeStatement.netIncome, currency)}
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between text-xs font-bold uppercase text-slate-500 px-1">
              <span>Revenue</span>
              <span className="font-mono tabular-nums text-emerald-600">
                {formatMoney(incomeStatement.totalRevenue, currency)}
              </span>
            </div>
            {incomeStatement.revenues.map((r) => (
              <AccountDrillDownRow
                key={r.account.id}
                account={r.account}
                amount={r.amount}
                entries={entries}
                currency={currency}
                isExpanded={expandedIds.has(r.account.id)}
                onToggle={() => toggleExpand(r.account.id)}
                onPreviewAttachment={(url, name) => setPreviewAttachment({ url, name })}
                accentColor="emerald"
              />
            ))}

            <div className="flex justify-between text-xs font-bold uppercase text-slate-500 px-1 pt-2">
              <span>Expenses</span>
              <span className="font-mono tabular-nums text-rose-600">
                {formatAccountingCredit(
                  incomeStatement.totalExpenses + incomeStatement.totalCostOfSales,
                  currency
                )}
              </span>
            </div>
            {[...incomeStatement.costOfSales, ...incomeStatement.expenses].map((exp) => (
              <AccountDrillDownRow
                key={exp.account.id}
                account={exp.account}
                amount={exp.amount}
                entries={entries}
                currency={currency}
                isExpanded={expandedIds.has(exp.account.id)}
                onToggle={() => toggleExpand(exp.account.id)}
                onPreviewAttachment={(url, name) => setPreviewAttachment({ url, name })}
                prefixNegative
                accentColor="amber"
              />
            ))}
          </div>
        </div>

        {/* Balance Sheet */}
        <div className="neo-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center space-x-2">
              <Landmark className="w-4 h-4 text-brand-600" />
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Balance Sheet
              </h3>
            </div>
            <span
              className={`font-mono text-xs font-bold ${
                balanceSheet.isBalanced ? 'text-emerald-600' : 'text-amber-600'
              }`}
            >
              {balanceSheet.isBalanced
                ? 'A = L + E Balanced'
                : `Variance ${formatMoney(balanceSheet.difference, currency)}`}
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between text-xs font-bold uppercase text-slate-500 px-1">
              <span>Assets</span>
              <span className="font-mono tabular-nums text-emerald-600">
                {formatMoney(balanceSheet.totalAssets, currency)}
              </span>
            </div>
            {balanceSheet.assets.map((a) => (
              <AccountDrillDownRow
                key={a.account.id}
                account={a.account}
                amount={a.amount}
                entries={entries}
                currency={currency}
                isExpanded={expandedIds.has(a.account.id)}
                onToggle={() => toggleExpand(a.account.id)}
                onPreviewAttachment={(url, name) => setPreviewAttachment({ url, name })}
                accentColor="emerald"
              />
            ))}

            <div className="flex justify-between text-xs font-bold uppercase text-slate-500 px-1 pt-2">
              <span>Liabilities</span>
              <span className="font-mono tabular-nums text-amber-600">
                {formatMoney(balanceSheet.totalLiabilities, currency)}
              </span>
            </div>
            {balanceSheet.liabilities.map((l) => (
              <AccountDrillDownRow
                key={l.account.id}
                account={l.account}
                amount={l.amount}
                entries={entries}
                currency={currency}
                isExpanded={expandedIds.has(l.account.id)}
                onToggle={() => toggleExpand(l.account.id)}
                onPreviewAttachment={(url, name) => setPreviewAttachment({ url, name })}
                accentColor="amber"
              />
            ))}

            <div className="flex justify-between text-xs font-bold uppercase text-slate-500 px-1 pt-2">
              <span>Owner&apos;s Equity + Net Profit</span>
              <span className="font-mono tabular-nums text-brand-600">
                {formatMoney(balanceSheet.totalEquity, currency)}
              </span>
            </div>
            {balanceSheet.equity.map((eq) => (
              <AccountDrillDownRow
                key={eq.account.id}
                account={eq.account}
                amount={eq.amount}
                entries={entries}
                currency={currency}
                isExpanded={expandedIds.has(eq.account.id)}
                onToggle={() => toggleExpand(eq.account.id)}
                onPreviewAttachment={(url, name) => setPreviewAttachment({ url, name })}
                accentColor="brand"
              />
            ))}
          </div>
        </div>
      </div>

      {/* Receipt Preview Modal */}
      <Modal
        isOpen={Boolean(previewAttachment)}
        onClose={() => setPreviewAttachment(null)}
        titleId="financial-health-preview-title"
        backdropClassName="bg-black/80"
        panelClassName="w-full max-w-2xl"
      >
        {previewAttachment && (
          <div className="neo-card w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 id="financial-health-preview-title" className="text-sm font-bold truncate">
                {previewAttachment.name}
              </h4>
              <button
                type="button"
                onClick={() => setPreviewAttachment(null)}
                aria-label="Close receipt preview"
                className="neo-btn p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewAttachment.url}
              alt={previewAttachment.name}
              className="max-h-[68vh] mx-auto object-contain rounded-lg"
            />
          </div>
        )}
      </Modal>
    </div>
  );
};
