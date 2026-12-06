import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useBooksData } from '../../hooks/useBooksData';
import { computeTrialBalance } from '../../utils/financialCalculations';
import { signedAssetCents } from '../../utils/financialHealth';
import { todayLocalISO } from '../../utils/dates';
import { formatMoney, toCents, usePreferredCurrency } from '../../utils/money';
import { Modal } from './Modal';

interface BooksCheckPanelProps {
  asModal?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
}

interface CheckItem {
  id: string;
  title: string;
  passed: boolean;
  detail: string;
  actionTo?: string;
  isBalanceSync?: boolean;
}

export const BooksCheckPanel: React.FC<BooksCheckPanelProps> = ({
  asModal = false,
  isOpen = true,
  onClose,
}) => {
  const { t } = useLanguage();
  const [currency] = usePreferredCurrency();
  const { accounts, entries, refresh, repairAccountBalances } = useBooksData();

  const [isRepairing, setIsRepairing] = useState(false);
  const [repairFeedback, setRepairFeedback] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const checks = useMemo<CheckItem[]>(() => {
    const today = todayLocalISO();
    const accountById = new Map(accounts.map((a) => [a.id, a]));
    const postedEntries = entries.filter((e) => e.status === 'posted');

    // 1. Trial balance totals match
    const tb = computeTrialBalance(accounts, entries, 'all');

    // 2. Every posted entry has 2+ lines and balances in cents
    const badEntries = postedEntries.filter((entry) => {
      const lines = entry.lines || [];
      if (lines.length < 2) return true;
      const dr = lines.reduce((sum, l) => sum + toCents(l.debit), 0);
      const cr = lines.reduce((sum, l) => sum + toCents(l.credit), 0);
      return dr !== cr || dr <= 0;
    });

    // 3. All entry lines point to existing accounts
    let orphanLines = 0;
    for (const entry of postedEntries) {
      for (const line of entry.lines || []) {
        if (!accountById.has(line.accountId)) {
          orphanLines += 1;
        }
      }
    }

    // 4. Account stored balances match recomputed entry balances
    const computedCents = new Map<string, number>();
    for (const acc of accounts) {
      computedCents.set(acc.id, 0);
    }
    for (const entry of postedEntries) {
      for (const line of entry.lines || []) {
        const acc = accountById.get(line.accountId);
        if (!acc) continue;
        const dr = toCents(line.debit);
        const cr = toCents(line.credit);
        const delta = acc.normalBalance === 'debit' ? dr - cr : cr - dr;
        computedCents.set(acc.id, (computedCents.get(acc.id) ?? 0) + delta);
      }
    }
    const driftedAccounts = accounts.filter(
      (acc) => toCents(acc.currentBalance) !== (computedCents.get(acc.id) ?? 0)
    );

    // 5. No future-dated posted entries
    const futureEntries = postedEntries.filter((e) => e.entryDate > today);

    // 6. No negative cash or abnormal balances
    const abnormalAccounts = accounts.filter((acc) => {
      if (acc.status !== 'active') return false;
      if (acc.subtype === 'cash' && signedAssetCents(acc) < 0) return true;
      return toCents(acc.currentBalance) < 0;
    });
    const sampleAbnormal = abnormalAccounts[0]
      ? `${abnormalAccounts[0].code} ${abnormalAccounts[0].name}`
      : '';

    return [
      {
        id: 'trial-balance',
        title: t('booksCheck.check1Title'),
        passed: tb.isBalanced,
        detail: tb.isBalanced
          ? t('booksCheck.check1Pass')
          : t('booksCheck.check1Fail').replace('{amount}', formatMoney(tb.difference, currency)),
        actionTo: '/reports?tab=trial-balance',
      },
      {
        id: 'entry-integrity',
        title: t('booksCheck.check2Title'),
        passed: badEntries.length === 0,
        detail:
          badEntries.length === 0
            ? t('booksCheck.check2Pass')
            : t('booksCheck.check2Fail').replace('{count}', String(badEntries.length)),
        actionTo: '/journal',
      },
      {
        id: 'valid-accounts',
        title: t('booksCheck.check3Title'),
        passed: orphanLines === 0,
        detail:
          orphanLines === 0
            ? t('booksCheck.check3Pass')
            : t('booksCheck.check3Fail').replace('{count}', String(orphanLines)),
        actionTo: '/journal',
      },
      {
        id: 'cached-balances',
        title: t('booksCheck.check4Title'),
        passed: driftedAccounts.length === 0,
        detail:
          driftedAccounts.length === 0
            ? t('booksCheck.check4Pass')
            : t('booksCheck.check4Fail').replace('{count}', String(driftedAccounts.length)),
        isBalanceSync: true,
      },
      {
        id: 'future-dates',
        title: t('booksCheck.check5Title'),
        passed: futureEntries.length === 0,
        detail:
          futureEntries.length === 0
            ? t('booksCheck.check5Pass').replace('{today}', today)
            : t('booksCheck.check5Fail')
                .replace('{count}', String(futureEntries.length))
                .replace('{today}', today),
        actionTo: '/journal',
      },
      {
        id: 'abnormal-balances',
        title: t('booksCheck.check6Title'),
        passed: abnormalAccounts.length === 0,
        detail:
          abnormalAccounts.length === 0
            ? t('booksCheck.check6Pass')
            : t('booksCheck.check6Fail')
                .replace('{count}', String(abnormalAccounts.length))
                .replace('{sample}', sampleAbnormal),
        actionTo: abnormalAccounts[0]
          ? `/ledger?accountId=${encodeURIComponent(abnormalAccounts[0].id)}`
          : '/accounts',
      },
    ];
  }, [accounts, entries, currency, t]);

  const issueCount = checks.filter((c) => !c.passed).length;

  const handleRerun = async () => {
    setIsRefreshing(true);
    setRepairFeedback(null);
    try {
      await refresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleRecalculateBalances = async () => {
    setIsRepairing(true);
    setRepairFeedback(null);
    try {
      const changes = await repairAccountBalances();
      setRepairFeedback(t('booksCheck.fixedCount').replace('{count}', String(changes.length)));
    } finally {
      setIsRepairing(false);
    }
  };

  const bodyContent = (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id={asModal ? 'books-check-modal-title' : undefined}
              className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white"
            >
              {t('booksCheck.title')}
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                issueCount === 0
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
              }`}
            >
              {issueCount === 0 ? (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {issueCount === 0
                  ? t('booksCheck.allPassed')
                  : t('booksCheck.issuesFound').replace('{count}', String(issueCount))}
              </span>
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('booksCheck.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleRerun()}
            disabled={isRefreshing}
            className="neo-btn min-h-[40px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-bold"
          >
            {isRefreshing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{t('booksCheck.runAgain')}</span>
          </button>

          {asModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="neo-btn min-h-[40px] min-w-[40px] p-2 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {repairFeedback && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {repairFeedback}
        </div>
      )}

      {/* 6 Checks List */}
      <ul className="space-y-3">
        {checks.map((item) => (
          <li
            key={item.id}
            className="neo-inset p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  item.passed
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                }`}
              >
                {item.passed ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
              </div>

              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-semibold ${
                      item.passed
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {item.passed ? t('booksCheck.passed') : t('booksCheck.attention')}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{item.detail}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {item.isBalanceSync && !item.passed && (
                <button
                  type="button"
                  onClick={() => void handleRecalculateBalances()}
                  disabled={isRepairing}
                  className="neo-btn-primary min-h-[40px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-bold"
                >
                  {isRepairing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wrench className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isRepairing ? t('booksCheck.fixingBalances') : t('booksCheck.fixBalances')}
                  </span>
                </button>
              )}

              {!item.passed && item.actionTo && (
                <Link
                  to={item.actionTo}
                  onClick={() => {
                    if (asModal && onClose) onClose();
                  }}
                  className="neo-btn min-h-[40px] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 dark:text-brand-400"
                >
                  <span>{t('booksCheck.openPage')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );

  if (asModal) {
    return (
      <Modal
        isOpen={isOpen}
        onClose={onClose || (() => undefined)}
        titleId="books-check-modal-title"
        panelClassName="w-full max-w-3xl"
      >
        <div className="neo-card p-5 sm:p-6 max-h-[88vh] overflow-y-auto">{bodyContent}</div>
      </Modal>
    );
  }

  return <div>{bodyContent}</div>;
};
