import React from 'react';
import { Trash2 } from 'lucide-react';
import { Account } from '../../types/account';
import { AccountCombobox } from './AccountCombobox';
import {
  fromCents,
  getCurrencySymbol,
  parseMoneyInputCents,
  usePreferredCurrency,
} from '../../utils/money';
import { useLanguage } from '../../context/LanguageContext';

export interface ManualLineState {
  accountId: string;
  side: 'debit' | 'credit';
  amountStr: string;
  lineDescription: string;
}

interface JournalLineItemRowProps {
  index: number;
  line: ManualLineState;
  accounts: Account[];
  includeAccountIds?: string[];
  currency?: string;
  disabled?: boolean;
  canDelete: boolean;
  accountError?: string | null;
  amountError?: string | null;
  accountTriggerRef?: React.Ref<HTMLButtonElement>;
  amountInputRef?: React.Ref<HTMLInputElement>;
  onChange: (index: number, patch: Partial<ManualLineState>) => void;
  onDelete: (index: number) => void;
}

/**
 * Editable Manual-mode journal line row.
 * Uses ONE string amount input + a Debit | Credit segmented toggle so typing
 * decimals like "0.50", ".5", or "1,200.5" never loses characters mid-entry.
 */
const JournalLineItemRow: React.FC<JournalLineItemRowProps> = ({
  index,
  line,
  accounts,
  includeAccountIds = [],
  currency,
  disabled = false,
  canDelete,
  accountError,
  amountError,
  accountTriggerRef,
  amountInputRef,
  onChange,
  onDelete,
}) => {
  const { t } = useLanguage();
  const [preferredCurrency] = usePreferredCurrency();
  const activeCurrency = currency || preferredCurrency;
  const currencySymbol = getCurrencySymbol(activeCurrency);

  const accountErrorId = accountError ? `line-${index}-account-error` : undefined;
  const amountErrorId = amountError ? `line-${index}-amount-error` : undefined;

  const handleAmountBlur = () => {
    const trimmed = line.amountStr.trim();
    if (!trimmed) return;
    const cents = parseMoneyInputCents(trimmed);
    if (cents !== null) {
      onChange(index, { amountStr: fromCents(cents).toFixed(2) });
    }
  };

  return (
    <div className="p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 space-y-2">
      <div className="grid grid-cols-[1fr_auto] gap-3 items-start">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(220px,2.2fr)_auto_minmax(130px,1fr)_minmax(150px,1.3fr)] gap-3 items-start">
          {/* Account Combobox */}
          <div>
            <label
              htmlFor={`line-${index}-account`}
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1"
            >
              {t('common.account')}
            </label>
            <AccountCombobox
              id={`line-${index}-account`}
              value={line.accountId}
              accounts={accounts}
              includeAccountIds={includeAccountIds}
              disabled={disabled}
              hasError={Boolean(accountError)}
              ariaLabel={`${t('common.account')} ${index + 1}`}
              ariaDescribedBy={accountErrorId}
              triggerRef={accountTriggerRef}
              onChange={(accountId) => onChange(index, { accountId })}
            />
            {accountError && (
              <p
                id={accountErrorId}
                className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400"
              >
                {accountError}
              </p>
            )}
          </div>

          {/* Debit | Credit segmented toggle */}
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
              {t('journal.debitLabel')} / {t('journal.creditLabel')}
            </span>
            <div
              role="group"
              aria-label={`${t('journal.debitLabel')} / ${t('journal.creditLabel')} ${index + 1}`}
              className="inline-flex w-full sm:w-auto rounded-xl bg-slate-200/80 dark:bg-slate-800 p-1 min-h-[44px]"
            >
              <button
                type="button"
                disabled={disabled}
                aria-pressed={line.side === 'debit'}
                onClick={() => onChange(index, { side: 'debit' })}
                className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  line.side === 'debit'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t('journal.debitLabel')}
              </button>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={line.side === 'credit'}
                onClick={() => onChange(index, { side: 'credit' })}
                className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  line.side === 'credit'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t('journal.creditLabel')}
              </button>
            </div>
          </div>

          {/* Single string amount input */}
          <div>
            <label
              htmlFor={`line-${index}-amount`}
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1"
            >
              {t('journal.amountLabel')}
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 dark:text-slate-400 font-mono pointer-events-none">
                {currencySymbol}
              </span>
              <input
                ref={amountInputRef}
                id={`line-${index}-amount`}
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                disabled={disabled}
                value={line.amountStr}
                aria-invalid={Boolean(amountError) || undefined}
                aria-describedby={amountErrorId}
                onChange={(e) => onChange(index, { amountStr: e.target.value })}
                onBlur={handleAmountBlur}
                className={`w-full min-h-[44px] text-xs font-mono font-bold rounded-xl border pl-8 pr-3 py-2 text-right focus:outline-none transition-colors ${
                  amountError
                    ? 'border-rose-500 ring-2 ring-rose-500/20 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300'
                    : line.side === 'debit'
                      ? 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-emerald-700 dark:text-emerald-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20'
                }`}
              />
            </div>
            {amountError && (
              <p
                id={amountErrorId}
                className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400"
              >
                {amountError}
              </p>
            )}
          </div>

          {/* Line Memo */}
          <div>
            <label
              htmlFor={`line-${index}-memo`}
              className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1"
            >
              {t('journal.memoLabel')}
            </label>
            <input
              id={`line-${index}-memo`}
              type="text"
              disabled={disabled}
              placeholder={t('journal.memoPlaceholder')}
              value={line.lineDescription}
              onChange={(e) => onChange(index, { lineDescription: e.target.value })}
              className="w-full min-h-[44px] text-xs font-medium rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </div>

        {/* Delete button */}
        <div className="pt-6">
          <button
            type="button"
            onClick={() => onDelete(index)}
            disabled={!canDelete || disabled}
            aria-label={t('journal.removeLine')}
            title={t('journal.removeLine')}
            className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
              canDelete && !disabled
                ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                : 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
            }`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default JournalLineItemRow;
