import React, { useState, useMemo } from 'react';
import { Scale, Plus, CheckCircle2, Sparkles, Loader2 } from 'lucide-react';
import { Account, AccountType, ACCOUNT_TYPE_CONFIG } from '../../types/account';
import { JournalEntry } from '../../types/journal';
import { EmptyState, EmptyLedgerState } from '../common/EmptyState';
import { formatMoney } from '../../utils/formatMoney';

interface LedgerBookTabProps {
  accounts: Account[];
  entries: JournalEntry[];
  currency?: string;
  onCreateAccount: (data: {
    code: string;
    name: string;
    type: AccountType;
    description: string;
  }) => Promise<void>;
  onSeedStandardAccounts: () => Promise<void>;
  onGoToJournal?: () => void;
}

export const LedgerBookTab: React.FC<LedgerBookTabProps> = ({
  accounts,
  entries,
  currency = 'USD',
  onCreateAccount,
  onSeedStandardAccounts,
  onGoToJournal,
}) => {
  const [selectedAccountId, setSelectedAccountId] = useState<string>(accounts[0]?.id || '');
  const [viewMode, setViewMode] = useState<'t-account' | 'running'>('t-account');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<AccountType>('expense');
  const [newDesc, setNewDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const activeAccount =
    accounts.find((a) => a.id === selectedAccountId) || accounts[0] || null;

  const accountLines = useMemo(() => {
    if (!activeAccount) return [];
    const list: Array<{
      id: string;
      entryNumber: string;
      entryDate: string;
      description: string;
      debit: number;
      credit: number;
      runningBalance: number;
    }> = [];

    const chronological = [...entries]
      .filter((e) => e.status !== 'voided')
      .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.entryNumber.localeCompare(b.entryNumber));

    let running = 0;
    for (const entry of chronological) {
      for (const line of entry.lines || []) {
        if (line.accountId === activeAccount.id) {
          const delta =
            activeAccount.normalBalance === 'debit'
              ? line.debit - line.credit
              : line.credit - line.debit;
          running += delta;
          list.push({
            id: line.id,
            entryNumber: entry.entryNumber,
            entryDate: entry.entryDate,
            description: line.lineDescription || entry.description,
            debit: line.debit,
            credit: line.credit,
            runningBalance: Math.round(running * 100) / 100,
          });
        }
      }
    }
    return list;
  }, [activeAccount, entries]);

  const debitLines = accountLines.filter((l) => l.debit > 0);
  const creditLines = accountLines.filter((l) => l.credit > 0);
  const sumDr = debitLines.reduce((s, l) => s + l.debit, 0);
  const sumCr = creditLines.reduce((s, l) => s + l.credit, 0);

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newName.trim()) return;
    setSubmitting(true);
    try {
      await onCreateAccount({
        code: newCode.trim(),
        name: newName.trim(),
        type: newType,
        description: newDesc.trim(),
      });
      setNewCode('');
      setNewName('');
      setNewDesc('');
      setShowAddForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Slim Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            General Ledger & T-Accounts ({accounts.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Journal entries post automatically to each account in real time.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {accounts.length === 0 && (
            <button
              type="button"
              onClick={onSeedStandardAccounts}
              className="neo-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center space-x-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Seed Standard Accounts</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="neo-btn px-3.5 py-2 text-xs font-bold inline-flex items-center space-x-1.5"
          >
            <Plus className="w-3.5 h-3.5 text-brand-600" />
            <span>New Account</span>
          </button>
        </div>
      </div>

      {showAddForm && (
        <form onSubmit={handleAddAccount} className="neo-card p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold mb-1">Code</label>
            <input
              type="text"
              required
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="5080"
              className="w-full neo-inset px-3 py-2 text-xs font-mono"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-bold mb-1">Account Name</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Utilities Expense"
              className="w-full neo-inset px-3 py-2 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold mb-1">Type</label>
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as AccountType)}
              className="w-full neo-inset px-2.5 py-2 text-xs"
            >
              {Object.keys(ACCOUNT_TYPE_CONFIG).map((k) => (
                <option key={k} value={k}>
                  {k.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold mb-1">Notes</label>
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Optional"
              className="w-full neo-inset px-3 py-2 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="neo-btn-primary w-full py-2 text-xs font-bold inline-flex items-center justify-center space-x-1"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Add</span>
            </button>
          </div>
        </form>
      )}

      {/* Split Account List + T-Account View */}
      {accounts.length === 0 ? (
        <EmptyLedgerState
          hasAccounts={false}
          onAction={onGoToJournal}
          actionTo={onGoToJournal ? undefined : '/journal'}
          secondaryActionLabel="Seed Standard Accounts"
          onSecondaryAction={onSeedStandardAccounts}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 neo-card p-4 space-y-2 max-h-[560px] overflow-y-auto">
            <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 px-2 pb-1">
              Chart of Accounts
            </p>
            {accounts.map((acc) => {
              const selected = activeAccount?.id === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedAccountId(acc.id)}
                  className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-all ${
                    selected
                      ? 'neo-btn-primary text-white'
                      : 'neo-inset text-slate-800 dark:text-slate-200 hover:text-brand-600'
                  }`}
                >
                  <div className="min-w-0">
                    <span className={`font-mono font-bold mr-2 ${selected ? 'text-white/90' : 'text-brand-600 dark:text-brand-400'}`}>
                      {acc.code}
                    </span>
                    <span className="font-semibold truncate">{acc.name}</span>
                  </div>
                  <span className="font-mono font-bold tabular-nums shrink-0">
                    {formatMoney(acc.currentBalance, currency)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 neo-card p-5 space-y-4">
            {!activeAccount ? (
              <EmptyLedgerState
                compact
                hasAccounts
                onAction={onGoToJournal}
                actionTo={onGoToJournal ? undefined : '/journal'}
              />
            ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                <div>
                  <div className="flex items-center space-x-2">
                    <Scale className="w-4 h-4 text-brand-600" />
                    <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                      {activeAccount.code} · {activeAccount.name}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 capitalize">
                    {activeAccount.type} Account · Normal {activeAccount.normalBalance} balance · Ledger Closing:{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {formatMoney(activeAccount.currentBalance, currency)}
                    </strong>
                  </p>
                </div>

                <div className="neo-inset p-1 flex items-center space-x-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('t-account')}
                    className={`px-3 py-1.5 text-xs font-bold ${
                      viewMode === 't-account' ? 'neo-btn-primary text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    T-Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('running')}
                    className={`px-3 py-1.5 text-xs font-bold ${
                      viewMode === 'running' ? 'neo-btn-primary text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Running Sheet
                  </button>
                </div>
              </div>

              {accountLines.length === 0 ? (
                <EmptyState
                  compact
                  illustrationVariant="ledger"
                  title="Your Ledger is Waiting"
                  description={`No transactions posted to ${activeAccount.name} (${activeAccount.code}) yet. Create a new transaction in Stage 1 to populate this account.`}
                  actionLabel="Create New Transaction"
                  onAction={onGoToJournal}
                  actionTo={onGoToJournal ? undefined : '/journal'}
                />
              ) : viewMode === 't-account' ? (
                <div className="rounded-2xl border-2 border-slate-300 dark:border-slate-700 overflow-hidden">
                  <div className="bg-slate-100 dark:bg-slate-800/70 px-4 py-2.5 border-b-2 border-slate-400 dark:border-slate-600 text-center font-serif font-bold text-sm">
                    {activeAccount.name} ({activeAccount.code})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x-2 divide-slate-400 dark:divide-slate-600">
                    <div className="p-4 space-y-2">
                      <div className="flex justify-between text-[11px] font-mono font-bold uppercase text-emerald-700 dark:text-emerald-400 pb-1 border-b border-slate-200 dark:border-slate-800">
                        <span>Debit (DR)</span>
                        <span>{formatMoney(sumDr, currency)}</span>
                      </div>
                      {debitLines.length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 text-center">No debit postings</p>
                      ) : (
                        debitLines.map((l) => (
                          <div key={l.id} className="flex justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800/60">
                            <span className="truncate pr-2 text-slate-600 dark:text-slate-300">
                              <span className="font-mono text-slate-400 mr-1.5">{l.entryDate}</span>
                              {l.description}
                            </span>
                            <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatMoney(l.debit, currency)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="flex justify-between text-[11px] font-mono font-bold uppercase text-blue-700 dark:text-blue-400 pb-1 border-b border-slate-200 dark:border-slate-800">
                        <span>Credit (CR)</span>
                        <span>{formatMoney(sumCr, currency)}</span>
                      </div>
                      {creditLines.length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 text-center">No credit postings</p>
                      ) : (
                        creditLines.map((l) => (
                          <div key={l.id} className="flex justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800/60">
                            <span className="truncate pr-2 text-slate-600 dark:text-slate-300">
                              <span className="font-mono text-slate-400 mr-1.5">{l.entryDate}</span>
                              {l.description}
                            </span>
                            <span className="font-mono font-bold tabular-nums text-blue-700 dark:text-blue-400">
                              {formatMoney(l.credit, currency)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900 px-4 py-2.5 border-t border-slate-300 dark:border-slate-700 flex items-center justify-between text-xs font-mono font-bold">
                    <span className="inline-flex items-center space-x-1.5 text-slate-600 dark:text-slate-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Book Account Balance</span>
                    </span>
                    <span className="tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(activeAccount.currentBalance, currency)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-400">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Entry #</th>
                        <th className="py-2 px-3">Explanation</th>
                        <th className="py-2 px-3 text-right">Debit</th>
                        <th className="py-2 px-3 text-right">Credit</th>
                        <th className="py-2 px-3 text-right">Running</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                      {accountLines.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2 px-3 font-sans text-slate-500">{l.entryDate}</td>
                          <td className="py-2 px-3 font-bold text-brand-600">{l.entryNumber}</td>
                          <td className="py-2 px-3 font-sans text-slate-800 dark:text-slate-200">{l.description}</td>
                          <td className="py-2 px-3 text-right tabular-nums text-emerald-600">
                            {l.debit > 0 ? formatMoney(l.debit, currency) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums text-blue-600">
                            {l.credit > 0 ? formatMoney(l.credit, currency) : '—'}
                          </td>
                          <td className="py-2 px-3 text-right tabular-nums font-bold">
                            {formatMoney(l.runningBalance, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
