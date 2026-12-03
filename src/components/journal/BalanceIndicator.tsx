import React from 'react';
import { CheckCircle2, AlertCircle, TrendingUp, TrendingDown } from 'lucide-react';
import { formatMoney, toCents, fromCents, usePreferredCurrency } from '../../utils/money';
import { useLanguage } from '../../context/LanguageContext';

interface BalanceIndicatorProps {
  totalDebit: number;
  totalCredit: number;
  currency?: string;
}

/**
 * Live real-time debit/credit balance indicator.
 * Uses integer-cent arithmetic to prevent floating-point drift and always pairs color with text labels.
 */
const BalanceIndicator: React.FC<BalanceIndicatorProps> = ({
  totalDebit,
  totalCredit,
  currency,
}) => {
  const { t } = useLanguage();
  const [preferredCurrency] = usePreferredCurrency();
  const activeCurrency = currency || preferredCurrency;

  const debitCents = toCents(totalDebit);
  const creditCents = toCents(totalCredit);
  const diffCents = Math.abs(debitCents - creditCents);
  const diff = fromCents(diffCents);
  const isBalanced = diffCents === 0 && debitCents > 0;
  const isEmpty = debitCents === 0 && creditCents === 0;

  if (isEmpty) {
    return (
      <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
        <TrendingUp className="w-4 h-4 shrink-0 text-slate-400" />
        <span>{t('journal.balancedHint')}</span>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 rounded-xl border transition-all ${
        isBalanced
          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
          : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/60'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono">
        <div className="flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span className="text-slate-600 dark:text-slate-300 font-sans font-semibold">
            {t('journal.debitLabel')}:
          </span>
          <span className="font-bold text-sm tabular-nums text-emerald-700 dark:text-emerald-300">
            {formatMoney(fromCents(debitCents), activeCurrency)}
          </span>
        </div>

        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
          |
        </span>

        <div className="flex items-center gap-1.5">
          <TrendingDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span className="text-slate-600 dark:text-slate-300 font-sans font-semibold">
            {t('journal.creditLabel')}:
          </span>
          <span className="font-bold text-sm tabular-nums text-blue-700 dark:text-blue-300">
            {formatMoney(fromCents(creditCents), activeCurrency)}
          </span>
        </div>

        {!isBalanced && (
          <>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
              |
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-amber-700 dark:text-amber-300 font-sans font-semibold">
                {t('journal.diffReason')}
              </span>
              <span className="font-bold tabular-nums text-amber-800 dark:text-amber-200">
                {formatMoney(diff, activeCurrency)}
              </span>
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isBalanced ? (
          <>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
              {t('journal.balanced')}
            </span>
          </>
        ) : (
          <>
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
              {t('journal.unbalanced')}
            </span>
          </>
        )}
      </div>
    </div>
  );
};

export default BalanceIndicator;
