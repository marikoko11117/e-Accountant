import React from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  LucideIcon,
} from 'lucide-react';

export type EmptyStateIllustration = 'ledger' | 'bookshelf' | 'journal' | 'analytics';

export interface EmptyStateProps {
  /** Friendly headline (defaults to "Your Ledger is Waiting") */
  title?: string;
  /** Approachable microcopy explaining what happens once data is added */
  description?: string;
  /** Primary tactile button label (defaults to "Create New Transaction") */
  actionLabel?: string;
  onAction?: () => void;
  actionTo?: string;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  secondaryActionTo?: string;
  secondaryDisabled?: boolean;
  extraActionLabel?: string;
  onExtraAction?: () => void;
  extraDisabled?: boolean;
  /** Optional Lucide icon rendered inside a matte debossed circle if custom icon is preferred */
  icon?: LucideIcon;
  /** Custom gentle neomorphic illustration preset */
  illustrationVariant?: EmptyStateIllustration;
  /** Optional completely custom illustration node */
  illustration?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Pure Matte Neomorphic Illustration Vessels (Strictly NO Gradients)
 * Soft debossed backdrop housing crisp, approachable bookkeeping vector art.
 */
const LedgerIllustration: React.FC<{ variant: EmptyStateIllustration; compact: boolean }> = ({
  variant,
  compact,
}) => {
  const sizeClass = compact ? 'w-20 h-20' : 'w-28 h-28';

  if (variant === 'bookshelf') {
    return (
      <div className={`neo-inset rounded-3xl flex items-center justify-center ${sizeClass} p-3`}>
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          {/* Shelf plank */}
          <rect x="12" y="72" width="72" height="6" rx="3" className="fill-slate-300 dark:fill-slate-700" />
          {/* Left standing ledger binder */}
          <rect x="20" y="24" width="16" height="46" rx="3" className="fill-brand-600" />
          <rect x="23" y="31" width="10" height="4" rx="1.5" className="fill-white/80" />
          <rect x="23" y="56" width="10" height="8" rx="1.5" className="fill-white/30" />
          {/* Middle open spine book */}
          <rect x="39" y="30" width="16" height="40" rx="3" className="fill-slate-400/70 dark:fill-slate-600" />
          <rect x="42" y="37" width="10" height="3" rx="1.5" className="fill-white/80" />
          {/* Slightly tilted book waiting */}
          <g transform="rotate(-8 66 50)">
            <rect x="59" y="28" width="15" height="42" rx="3" className="fill-emerald-500/80 dark:fill-emerald-500/70" />
            <rect x="62" y="35" width="9" height="3.5" rx="1.5" className="fill-white/85" />
          </g>
        </svg>
      </div>
    );
  }

  if (variant === 'analytics') {
    return (
      <div className={`neo-inset rounded-3xl flex items-center justify-center ${sizeClass} p-3`}>
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          {/* Paper card frame */}
          <rect
            x="16"
            y="18"
            width="64"
            height="58"
            rx="8"
            className="fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600"
            strokeWidth="2"
          />
          {/* Rising calm bars */}
          <rect x="27" y="48" width="9" height="18" rx="3" className="fill-slate-300 dark:fill-slate-600" />
          <rect x="43" y="38" width="9" height="28" rx="3" className="fill-brand-500/60" />
          <rect x="59" y="29" width="9" height="37" rx="3" className="fill-brand-600" />
          {/* Baseline */}
          <line
            x1="23"
            y1="68"
            x2="73"
            y2="68"
            className="stroke-slate-300 dark:stroke-slate-600"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  if (variant === 'journal') {
    return (
      <div className={`neo-inset rounded-3xl flex items-center justify-center ${sizeClass} p-3`}>
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          {/* Open notebook cover */}
          <rect
            x="14"
            y="22"
            width="68"
            height="52"
            rx="7"
            className="fill-slate-300 dark:fill-slate-700"
          />
          {/* Left page */}
          <rect x="18" y="25" width="29" height="46" rx="3" className="fill-white dark:fill-slate-800" />
          {/* Right page */}
          <rect x="49" y="25" width="29" height="46" rx="3" className="fill-white dark:fill-slate-800" />
          {/* Bookmark ribbon */}
          <path d="M56 25 H63 V42 L59.5 38.5 L56 42 Z" className="fill-brand-600" />
          {/* Gentle ruled debit/credit lines */}
          <line x1="23" y1="35" x2="42" y2="35" className="stroke-slate-300 dark:stroke-slate-600" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="23" y1="44" x2="39" y2="44" className="stroke-slate-200 dark:stroke-slate-700" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="23" y1="53" x2="42" y2="53" className="stroke-slate-200 dark:stroke-slate-700" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="54" y1="50" x2="72" y2="50" className="stroke-emerald-500/70" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="54" y1="59" x2="68" y2="59" className="stroke-brand-500/60" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  // Default: 'ledger' gentle open folio with debit/credit columns & pen nib accent
  return (
    <div className={`neo-inset rounded-3xl flex items-center justify-center ${sizeClass} p-3`}>
      <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
        {/* Back ledger sheet */}
        <rect
          x="22"
          y="15"
          width="54"
          height="64"
          rx="7"
          className="fill-slate-300/70 dark:fill-slate-700/80"
        />
        {/* Front clean ledger folio */}
        <rect
          x="18"
          y="20"
          width="54"
          height="62"
          rx="7"
          className="fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600"
          strokeWidth="2"
        />
        {/* Ledger header band */}
        <rect x="24" y="27" width="42" height="7" rx="2.5" className="fill-brand-600/15 dark:fill-brand-500/20" />
        <rect x="27" y="29.5" width="18" height="2.2" rx="1" className="fill-brand-600" />
        {/* Debit / Credit vertical rule */}
        <line x1="49" y1="38" x2="49" y2="73" className="stroke-slate-200 dark:stroke-slate-700" strokeWidth="1.5" />
        {/* Ruled rows */}
        <line x1="25" y1="44" x2="44" y2="44" className="stroke-slate-300 dark:stroke-slate-600" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="54" y1="44" x2="64" y2="44" className="stroke-emerald-500/80" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="25" y1="54" x2="41" y2="54" className="stroke-slate-200 dark:stroke-slate-700" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="54" y1="54" x2="64" y2="54" className="stroke-brand-500/70" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="25" y1="64" x2="43" y2="64" className="stroke-slate-200 dark:stroke-slate-700" strokeWidth="2.5" strokeLinecap="round" />
        {/* Tactile check badge at corner */}
        <circle cx="71" cy="68" r="11" className="fill-brand-600" />
        <path
          d="M66.5 68.2 L69.7 71.3 L75.8 65.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

/**
 * Reusable Matte Neomorphic Empty State Component
 * Displays a gentle illustration or icon, a friendly headline (e.g. "Your Ledger is Waiting"),
 * and a prominent tactile CTA button (e.g. "Create New Transaction").
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  title = 'Your Ledger is Waiting',
  description = 'Record your first balanced transaction, scan a receipt, or set up your business book to bring these numbers to life.',
  actionLabel = 'Create New Transaction',
  onAction,
  actionTo,
  secondaryActionLabel,
  onSecondaryAction,
  secondaryActionTo,
  secondaryDisabled = false,
  extraActionLabel,
  onExtraAction,
  extraDisabled = false,
  icon: Icon,
  illustrationVariant = 'ledger',
  illustration,
  compact = false,
  className = '',
}) => {
  const renderPrimaryCta = () => {
    if (!actionLabel) return null;
    const classes =
      'neo-btn-primary inline-flex items-center justify-center space-x-2 px-6 py-3 text-xs sm:text-sm font-bold whitespace-nowrap';

    if (onAction) {
      return (
        <button type="button" onClick={onAction} className={classes}>
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{actionLabel}</span>
        </button>
      );
    }
    if (actionTo) {
      return (
        <Link to={actionTo} className={classes}>
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{actionLabel}</span>
        </Link>
      );
    }
    return null;
  };

  const renderSecondaryCta = () => {
    if (!secondaryActionLabel) return null;
    const classes =
      'neo-btn inline-flex items-center justify-center space-x-2 px-4 py-3 text-xs font-semibold whitespace-nowrap disabled:opacity-50';

    if (onSecondaryAction) {
      return (
        <button
          type="button"
          onClick={onSecondaryAction}
          disabled={secondaryDisabled}
          className={classes}
        >
          <span>{secondaryActionLabel}</span>
        </button>
      );
    }
    if (secondaryActionTo) {
      return (
        <Link to={secondaryActionTo} className={classes}>
          <span>{secondaryActionLabel}</span>
        </Link>
      );
    }
    return null;
  };

  return (
    <div
      className={`neo-card ${
        compact ? 'p-7 sm:p-9' : 'p-10 sm:p-12'
      } text-center flex flex-col items-center justify-center ${className}`}
    >
      {/* Gentle Neomorphic Illustration or Debossed Icon Well */}
      <div className={compact ? 'mb-4' : 'mb-5'}>
        {illustration ? (
          illustration
        ) : Icon ? (
          <div
            className={`neo-circle-inset ${
              compact ? 'w-16 h-16' : 'w-20 h-20'
            } text-brand-600 dark:text-brand-400 shrink-0`}
          >
            <Icon className={compact ? 'w-7 h-7' : 'w-8 h-8'} />
          </div>
        ) : (
          <LedgerIllustration variant={illustrationVariant} compact={compact} />
        )}
      </div>

      <h3 className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
        {title}
      </h3>

      {description && (
        <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
          {description}
        </p>
      )}

      {(actionLabel || secondaryActionLabel || extraActionLabel) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {renderPrimaryCta()}
          {renderSecondaryCta()}
          {extraActionLabel && onExtraAction && (
            <button
              type="button"
              onClick={onExtraAction}
              disabled={extraDisabled}
              className="neo-btn inline-flex items-center justify-center space-x-2 px-4 py-3 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <span>{extraActionLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   Domain-Specific Convenience Wrappers Built on EmptyState
   ============================================================================ */

export interface DomainEmptyProps {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionTo?: string;
  onSecondaryAction?: () => void;
  secondaryActionLabel?: string;
  secondaryActionTo?: string;
  secondaryDisabled?: boolean;
  extraActionLabel?: string;
  onExtraAction?: () => void;
  extraDisabled?: boolean;
  compact?: boolean;
  className?: string;
}

export const EmptyBookshelfState: React.FC<DomainEmptyProps> = ({
  title = 'Your Bookshelf is Waiting',
  description = 'Open your first business entity and Journal Book to start tracking receipts, ledger balances, and financial health.',
  actionLabel = 'Add a new book',
  onAction,
  actionTo = '/shelf',
  compact = false,
  className = '',
}) => (
  <EmptyState
    illustrationVariant="bookshelf"
    title={title}
    description={description}
    actionLabel={actionLabel}
    onAction={onAction}
    actionTo={onAction ? undefined : actionTo}
    compact={compact}
    className={className}
  />
);

export const EmptyJournalState: React.FC<DomainEmptyProps & { isFiltered?: boolean }> = ({
  title,
  description,
  actionLabel = 'Create New Transaction',
  onAction,
  actionTo = '/journal',
  onSecondaryAction,
  secondaryActionLabel,
  secondaryActionTo,
  isFiltered = false,
  compact = false,
  className = '',
}) => (
  <EmptyState
    illustrationVariant="journal"
    title={title || (isFiltered ? 'No matching transactions found' : 'Your Ledger is Waiting')}
    description={
      description ||
      (isFiltered
        ? 'No entries match your current search filter. Try another keyword or record a new transaction.'
        : 'Record your first balanced double-entry transaction manually, scan a receipt, or import a CSV statement.')
    }
    actionLabel={actionLabel}
    onAction={onAction}
    actionTo={onAction ? undefined : actionTo}
    secondaryActionLabel={secondaryActionLabel}
    onSecondaryAction={onSecondaryAction}
    secondaryActionTo={secondaryActionTo}
    compact={compact}
    className={className}
  />
);

export const EmptyLedgerState: React.FC<DomainEmptyProps & { hasAccounts?: boolean }> = ({
  title,
  description,
  actionLabel = 'Create New Transaction',
  onAction,
  actionTo = '/journal',
  onSecondaryAction,
  secondaryActionLabel,
  secondaryActionTo,
  secondaryDisabled,
  hasAccounts = false,
  compact = false,
  className = '',
}) => (
  <EmptyState
    illustrationVariant="ledger"
    title={title || 'Your Ledger is Waiting'}
    description={
      description ||
      (hasAccounts
        ? 'Once you post a transaction affecting this account, debit and credit rows and the running balance will update automatically.'
        : 'Your General Ledger populates automatically as you record transactions or set up your Chart of Accounts.')
    }
    actionLabel={actionLabel}
    onAction={onAction}
    actionTo={onAction ? undefined : actionTo}
    secondaryActionLabel={secondaryActionLabel}
    onSecondaryAction={onSecondaryAction}
    secondaryActionTo={secondaryActionTo}
    secondaryDisabled={secondaryDisabled}
    compact={compact}
    className={className}
  />
);

export const EmptyAccountsState: React.FC<DomainEmptyProps> = ({
  title = 'Your Ledger is Waiting',
  description = 'Start with 13 plain-language starter accounts, load the full accounting chart, or add a custom account.',
  actionLabel = 'Add a new account',
  onAction,
  onSecondaryAction,
  secondaryActionLabel = 'Seed simple starter accounts',
  secondaryDisabled,
  onExtraAction,
  extraActionLabel,
  extraDisabled,
  compact = false,
  className = '',
}) => (
  <EmptyState
    illustrationVariant="ledger"
    title={title}
    description={description}
    actionLabel={actionLabel}
    onAction={onAction}
    secondaryActionLabel={secondaryActionLabel}
    onSecondaryAction={onSecondaryAction}
    secondaryDisabled={secondaryDisabled}
    extraActionLabel={extraActionLabel}
    onExtraAction={onExtraAction}
    extraDisabled={extraDisabled}
    compact={compact}
    className={className}
  />
);

export const EmptyTrialBalanceState: React.FC<DomainEmptyProps> = ({
  title = 'Your Ledger is Waiting',
  description = 'Post your first balanced journal entry to verify debit and credit totals on the trial balance worksheet.',
  actionLabel = 'Create New Transaction',
  onAction,
  actionTo = '/journal',
  compact = false,
  className = '',
}) => (
  <EmptyState
    illustrationVariant="ledger"
    title={title}
    description={description}
    actionLabel={actionLabel}
    onAction={onAction}
    actionTo={onAction ? undefined : actionTo}
    compact={compact}
    className={className}
  />
);

export const EmptyFinancialHealthState: React.FC<DomainEmptyProps> = ({
  title = 'Your Ledger is Waiting',
  description = 'Once you open a book and record transactions, real-time profit margins, cash runway, and balance sheet health metrics appear here.',
  actionLabel = 'Create New Transaction',
  onAction,
  actionTo = '/journal',
  onSecondaryAction,
  secondaryActionLabel,
  secondaryActionTo,
  compact = false,
  className = '',
}) => (
  <EmptyState
    illustrationVariant="analytics"
    title={title}
    description={description}
    actionLabel={actionLabel}
    onAction={onAction}
    actionTo={onAction ? undefined : actionTo}
    secondaryActionLabel={secondaryActionLabel}
    onSecondaryAction={onSecondaryAction}
    secondaryActionTo={secondaryActionTo}
    compact={compact}
    className={className}
  />
);

export const EmptyReportsState: React.FC<DomainEmptyProps> = ({
  title = 'Your Ledger is Waiting',
  description = 'Record journal transactions to automatically generate Trial Balance, Profit & Loss, and Balance Sheet reports.',
  actionLabel = 'Create New Transaction',
  onAction,
  actionTo = '/journal',
  secondaryActionLabel = 'Add a new book',
  secondaryActionTo = '/shelf',
  compact = false,
  className = '',
}) => (
  <EmptyState
    illustrationVariant="analytics"
    title={title}
    description={description}
    actionLabel={actionLabel}
    onAction={onAction}
    actionTo={onAction ? undefined : actionTo}
    secondaryActionLabel={secondaryActionLabel}
    secondaryActionTo={secondaryActionTo}
    compact={compact}
    className={className}
  />
);

export const EmptyRecurringState: React.FC<DomainEmptyProps> = ({
  title = 'Your Ledger is Waiting',
  description = 'Automate monthly rent, depreciation, subscriptions, or accruals with optional next-period auto-reversals.',
  actionLabel = 'Create New Transaction',
  onAction,
  compact = false,
  className = '',
}) => (
  <EmptyState
    illustrationVariant="journal"
    title={title}
    description={description}
    actionLabel={actionLabel}
    onAction={onAction}
    compact={compact}
    className={className}
  />
);

export default EmptyState;
