import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Paperclip,
  CheckCircle2,
  Clock,
  Ban,
  X,
  ArrowRight,
  Trash2,
  Link2,
  Receipt,
  Edit3,
} from 'lucide-react';
import { JournalEntry } from '../../types/journal';
import { BookReceipt } from '../../types/receipt';
import { Account } from '../../types/account';
import { SwipeActionCard } from '../mobile/SwipeActionCard';
import { MobileBottomSheet } from '../mobile/MobileBottomSheet';
import { useMediaQuery } from '../layout/ResponsiveLayoutEngine';
import { formatMoney } from '../../utils/formatMoney';

type TransactionFilter = 'all' | 'drafts' | 'posted' | 'needs_receipt';

interface TransactionsViewProps {
  entries: JournalEntry[];
  receipts: BookReceipt[];
  accounts: Account[];
  currency?: string;
  readOnly?: boolean;
  onOpenNewTransaction: () => void;
  onOpenAddReceipts: () => void;
  onOpenInJournalEntry: (entry: JournalEntry) => void;
  onAttachReceiptToEntry: (receiptId: string, entryId: string) => Promise<void>;
  onDeleteDraft?: (entryId: string) => Promise<void>;
}

function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  entries,
  receipts,
  accounts,
  currency = 'USD',
  readOnly = false,
  onOpenNewTransaction,
  onOpenAddReceipts,
  onOpenInJournalEntry,
  onAttachReceiptToEntry,
  onDeleteDraft,
}) => {
  const isDesktopDrawer = useMediaQuery('(min-width: 1024px)');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<TransactionFilter>('all');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [attachReceiptChoice, setAttachReceiptChoice] = useState('');

  const receiptMap = useMemo(() => {
    const map = new Map<string, BookReceipt>();
    receipts.forEach((r) => map.set(r.id, r));
    return map;
  }, [receipts]);

  const getAttachedReceiptsForEntry = (entry: JournalEntry): BookReceipt[] => {
    const byId = (entry.receiptIds || [])
      .map((id) => receiptMap.get(id))
      .filter((r): r is BookReceipt => Boolean(r));
    const byLink = receipts.filter(
      (r) => r.linkedEntryId === entry.id && !byId.some((x) => x.id === r.id)
    );
    return [...byId, ...byLink];
  };

  const hasReceiptAttached = (entry: JournalEntry): boolean =>
    getAttachedReceiptsForEntry(entry).length > 0 || Boolean(entry.attachmentUrl);

  const visibleEntries = useMemo(() => {
    return entries
      .filter((entry) => {
        if (filter === 'drafts' && entry.status !== 'draft') return false;
        if (filter === 'posted' && entry.status !== 'posted') return false;
        if (filter === 'needs_receipt' && (hasReceiptAttached(entry) || entry.status === 'voided')) {
          return false;
        }
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            entry.description.toLowerCase().includes(q) ||
            entry.entryNumber.toLowerCase().includes(q) ||
            (entry.payeeVendor || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => (b.entryDate || '').localeCompare(a.entryDate || ''));
  }, [entries, filter, search, receipts]);

  const counts = useMemo(
    () => ({
      all: entries.length,
      drafts: entries.filter((e) => e.status === 'draft').length,
      posted: entries.filter((e) => e.status === 'posted').length,
      needs_receipt: entries.filter(
        (e) => !hasReceiptAttached(e) && e.status !== 'voided'
      ).length,
    }),
    [entries, receipts]
  );

  const activeEntry = entries.find((e) => e.id === selectedEntryId) || null;
  const activeEntryReceipts = activeEntry ? getAttachedReceiptsForEntry(activeEntry) : [];

  const filterTabs: Array<{ id: TransactionFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'drafts', label: 'Drafts', count: counts.drafts },
    { id: 'posted', label: 'Posted', count: counts.posted },
    { id: 'needs_receipt', label: 'Needs receipt', count: counts.needs_receipt },
  ];

  const handleDropReceiptOnRow = async (e: React.DragEvent, entryId: string) => {
    e.preventDefault();
    setDropTargetId(null);
    if (readOnly) return;
    const receiptId =
      e.dataTransfer.getData('application/x-eaccountant-receipt') ||
      e.dataTransfer.getData('text/plain');
    if (receiptId && receipts.some((r) => r.id === receiptId)) {
      await onAttachReceiptToEntry(receiptId, entryId);
    }
  };

  const renderEntryDetailBody = (entry: JournalEntry) => (
    <div className="space-y-4">
      {/* Category & Amount Summary */}
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="neo-inset p-3">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
            Total Amount
          </span>
          <span className="text-base font-mono font-bold tabular-nums text-slate-900 dark:text-white">
            {formatMoney(Math.max(entry.totalDebit || 0, entry.totalCredit || 0), entry.currency || currency)}
          </span>
        </div>
        <div className="neo-inset p-3">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
            Category / Primary Account
          </span>
          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate block mt-0.5">
            {accounts.find((a) => a.id === entry.categoryAccountId)?.name ||
              entry.lines?.[0]?.accountName ||
              'Unassigned'}
          </span>
        </div>
      </div>

      {/* Attached Receipts */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
          Receipts ({activeEntryReceipts.length + (entry.attachmentUrl && activeEntryReceipts.length === 0 ? 1 : 0)})
        </span>

        {activeEntryReceipts.length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            {activeEntryReceipts.map((r) => (
              <div key={r.id} className="neo-inset p-2 space-y-1 text-[11px]">
                {r.previewDataUrl && (
                  <img
                    src={r.previewDataUrl}
                    alt={r.merchant || r.fileName}
                    className="w-full h-24 object-contain rounded-lg bg-white dark:bg-slate-900"
                  />
                )}
                <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {r.merchant || r.fileName}
                </p>
              </div>
            ))}
          </div>
        ) : entry.attachmentUrl ? (
          <div className="neo-inset p-2 space-y-1 text-[11px]">
            <img
              src={entry.attachmentUrl}
              alt={entry.attachmentName || 'Receipt'}
              className="w-full h-28 object-contain rounded-lg bg-white dark:bg-slate-900"
            />
            <p className="font-semibold truncate">{entry.attachmentName || 'Attached file'}</p>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            No receipt linked yet.
          </p>
        )}

        {!readOnly && receipts.length > 0 && (
          <div className="flex items-center gap-1.5 pt-1">
            <select
              value={attachReceiptChoice}
              onChange={(e) => setAttachReceiptChoice(e.target.value)}
              aria-label="Choose a receipt to attach"
              className="flex-1 min-w-0 min-h-[40px] neo-inset px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="">Attach receipt from tray…</option>
              {receipts.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.merchant || r.fileName} {r.amount > 0 ? `(${formatMoney(r.amount, currency)})` : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!attachReceiptChoice}
              onClick={async () => {
                if (!attachReceiptChoice) return;
                await onAttachReceiptToEntry(attachReceiptChoice, entry.id);
                setAttachReceiptChoice('');
              }}
              className="neo-btn min-h-[40px] px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Attach</span>
            </button>
          </div>
        )}
      </div>

      {/* Journal Entry Line Breakdown */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
          Journal Entry Lines ({entry.lines?.length || 0})
        </span>
        {entry.lines && entry.lines.length > 0 ? (
          <div className="neo-inset p-3 space-y-1.5 text-xs">
            {entry.lines.map((line, i) => (
              <div key={line.id || i} className="flex items-center justify-between gap-2">
                <span className="text-slate-800 dark:text-slate-200 truncate">
                  {line.accountCode ? `${line.accountCode} · ` : ''}
                  {line.accountName || 'Select account in Journal Entry'}
                </span>
                <span
                  className={`font-mono font-bold tabular-nums shrink-0 ${
                    line.debit > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-blue-700 dark:text-blue-400'
                  }`}
                >
                  {line.debit > 0
                    ? `DR ${formatMoney(line.debit, entry.currency || currency)}`
                    : `CR ${formatMoney(line.credit, entry.currency || currency)}`}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            No accounting lines assigned yet.
          </p>
        )}
      </div>
    </div>
  );

  const renderEntryDetailFooter = (entry: JournalEntry) => (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {entry.status === 'draft' && onDeleteDraft && !readOnly ? (
        <button
          type="button"
          onClick={async () => {
            await onDeleteDraft(entry.id);
            setSelectedEntryId(null);
          }}
          className="min-h-[44px] px-2 text-xs font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 hover:underline"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete draft</span>
        </button>
      ) : (
        <span />
      )}

      {!readOnly && entry.status !== 'voided' && (
        <button
          type="button"
          onClick={() => {
            setSelectedEntryId(null);
            onOpenInJournalEntry(entry);
          }}
          className="neo-btn-primary min-h-[44px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <span>
            {entry.status === 'draft'
              ? 'Open in Journal Entry'
              : 'Review / Edit Entry'}
          </span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header Row: 1 Clear Primary CTA + Secondary Action */}
      <div className="neo-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Transactions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create transactions, attach optional receipts, and review drafts before posting to the Journal Book.
          </p>
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={onOpenAddReceipts}
              className="neo-btn min-h-[44px] px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5 text-brand-600" />
              <span>Add receipts</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewTransaction}
              className="neo-btn-primary min-h-[44px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>New transaction</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="neo-inset p-1 inline-flex flex-wrap gap-1 w-fit">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label} · {tab.count}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search description, payee, or entry #…"
            className="w-full min-h-[42px] neo-inset pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
      </div>

      {/* Main Content + Detail Drawer Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className={activeEntry && isDesktopDrawer ? 'lg:col-span-7 neo-card overflow-hidden' : 'lg:col-span-12 neo-card overflow-hidden'}>
          {visibleEntries.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-display font-bold text-slate-900 dark:text-white">
                {entries.length === 0 ? 'No transactions yet' : 'No matching transactions'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {entries.length === 0
                  ? 'Create your first transaction in plain language, or add receipts and turn them into transactions when ready.'
                  : 'Try clearing your search or switching the status filter.'}
              </p>
              {!readOnly && entries.length === 0 ? (
                <button
                  type="button"
                  onClick={onOpenNewTransaction}
                  className="neo-btn-primary min-h-[44px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>New transaction</span>
                </button>
              ) : (
                entries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setFilter('all');
                    }}
                    className="neo-btn min-h-[44px] px-4 py-2 text-xs font-semibold"
                  >
                    Reset filters
                  </button>
                )
              )}
            </div>
          ) : (
            <>
              {/* Mobile Swipe-to-Edit Cards (< 768px) */}
              <div className="md:hidden p-3 space-y-2.5">
                {visibleEntries.map((entry) => {
                  const attached = getAttachedReceiptsForEntry(entry);
                  const hasAttachment = attached.length > 0 || Boolean(entry.attachmentUrl);
                  const isSelected = activeEntry?.id === entry.id;
                  const displayAmount = Math.max(entry.totalDebit || 0, entry.totalCredit || 0);

                  const swipeActions = readOnly
                    ? []
                    : [
                        ...(entry.status !== 'voided'
                          ? [
                              {
                                label: 'Edit',
                                tone: 'primary' as const,
                                icon: <Edit3 className="w-4 h-4" />,
                                onClick: () => onOpenInJournalEntry(entry),
                              },
                            ]
                          : []),
                        {
                          label: hasAttachment ? 'Details' : 'Attach',
                          tone: 'neutral' as const,
                          icon: <Paperclip className="w-4 h-4" />,
                          onClick: () => setSelectedEntryId(entry.id),
                        },
                        ...(entry.status === 'draft' && onDeleteDraft
                          ? [
                              {
                                label: 'Delete',
                                tone: 'danger' as const,
                                icon: <Trash2 className="w-4 h-4" />,
                                onClick: () => void onDeleteDraft(entry.id),
                              },
                            ]
                          : []),
                      ];

                  return (
                    <SwipeActionCard key={entry.id} actions={swipeActions} disabled={readOnly}>
                      <div
                        onClick={() => setSelectedEntryId(isSelected ? null : entry.id)}
                        className={`neo-inset p-3.5 space-y-2 cursor-pointer border transition-colors ${
                          isSelected
                            ? 'border-brand-500 bg-brand-500/5'
                            : 'border-transparent'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {entry.description}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {formatShortDate(entry.entryDate)} · {entry.entryNumber}
                              {entry.payeeVendor ? ` · ${entry.payeeVendor}` : ''}
                            </p>
                          </div>
                          <span className="font-mono font-bold tabular-nums text-sm text-slate-900 dark:text-white shrink-0">
                            {formatMoney(displayAmount, entry.currency || currency)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-200/70 dark:border-slate-800">
                          {entry.status === 'posted' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Posted</span>
                            </span>
                          ) : entry.status === 'draft' ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Draft</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                              <Ban className="w-3.5 h-3.5" />
                              <span>Voided</span>
                            </span>
                          )}

                          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            {hasAttachment ? (
                              <span className="inline-flex items-center gap-1 text-brand-700 dark:text-brand-300 font-medium">
                                <Paperclip className="w-3 h-3" />
                                <span>{Math.max(1, attached.length)} receipt</span>
                              </span>
                            ) : (
                              <span>Swipe left to edit</span>
                            )}
                          </span>
                        </div>
                      </div>
                    </SwipeActionCard>
                  );
                })}
              </div>

              {/* Desktop Table (>= 768px) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/40">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Description</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {visibleEntries.map((entry) => {
                      const attached = getAttachedReceiptsForEntry(entry);
                      const hasAttachment = attached.length > 0 || Boolean(entry.attachmentUrl);
                      const isSelected = activeEntry?.id === entry.id;
                      const isDropHot = dropTargetId === entry.id;
                      const displayAmount = Math.max(entry.totalDebit || 0, entry.totalCredit || 0);

                      return (
                        <tr
                          key={entry.id}
                          onClick={() => setSelectedEntryId(isSelected ? null : entry.id)}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDropTargetId(entry.id);
                          }}
                          onDragLeave={() => setDropTargetId(null)}
                          onDrop={(e) => void handleDropReceiptOnRow(e, entry.id)}
                          className={`cursor-pointer transition-colors ${
                            isDropHot
                              ? 'bg-brand-500/15 ring-2 ring-inset ring-brand-500'
                              : isSelected
                              ? 'bg-brand-500/10'
                              : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatShortDate(entry.entryDate)}
                          </td>
                          <td className="py-3 px-4 min-w-[200px]">
                            <p className="font-semibold text-slate-900 dark:text-white truncate max-w-xs">
                              {entry.description}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {entry.entryNumber}
                              {entry.payeeVendor ? ` · ${entry.payeeVendor}` : ''}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                            {formatMoney(displayAmount, entry.currency || currency)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {entry.status === 'posted' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Posted</span>
                              </span>
                            ) : entry.status === 'draft' ? (
                              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                                <Clock className="w-3.5 h-3.5" />
                                <span>Draft</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                                <Ban className="w-3.5 h-3.5" />
                                <span>Voided</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {hasAttachment ? (
                              <span className="inline-flex items-center gap-1 text-brand-700 dark:text-brand-300 font-medium">
                                <Paperclip className="w-3.5 h-3.5" />
                                <span>{Math.max(1, attached.length)} attached</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">
                                Drop receipt or click
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Desktop Inline Detail Drawer (>= 1024px) */}
        {activeEntry && isDesktopDrawer && (
          <div className="lg:col-span-5 neo-card p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <p className="text-[11px] font-mono font-semibold text-brand-600 dark:text-brand-400">
                  {activeEntry.entryNumber} · {formatShortDate(activeEntry.entryDate)}
                </p>
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white mt-0.5">
                  {activeEntry.description}
                </h3>
                {activeEntry.payeeVendor && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Merchant / Payee: {activeEntry.payeeVendor}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntryId(null)}
                aria-label="Close transaction details"
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {renderEntryDetailBody(activeEntry)}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              {renderEntryDetailFooter(activeEntry)}
            </div>
          </div>
        )}
      </div>

      {/* Mobile / Tablet Bottom Sheet Detail Drawer (< 1024px) */}
      {!isDesktopDrawer && activeEntry && (
        <MobileBottomSheet
          isOpen={Boolean(activeEntry)}
          onClose={() => setSelectedEntryId(null)}
          title={activeEntry.description}
          subtitle={`${activeEntry.entryNumber} · ${formatShortDate(activeEntry.entryDate)}${activeEntry.payeeVendor ? ` · ${activeEntry.payeeVendor}` : ''}`}
          footer={renderEntryDetailFooter(activeEntry)}
        >
          {renderEntryDetailBody(activeEntry)}
        </MobileBottomSheet>
      )}
    </div>
  );
};
