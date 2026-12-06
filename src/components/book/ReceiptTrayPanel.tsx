import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Link2,
  FilePlus2,
  GripVertical,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileCheck2,
  CheckSquare,
  Square,
} from 'lucide-react';
import { BookReceipt, ReceiptStatus } from '../../types/receipt';
import { JournalEntry } from '../../types/journal';
import { SwipeActionCard } from '../mobile/SwipeActionCard';
import { formatMoney } from '../../utils/formatMoney';

interface ReceiptTrayPanelProps {
  receipts: BookReceipt[];
  entries: JournalEntry[];
  currency?: string;
  readOnly?: boolean;
  onOpenUploadModal: () => void;
  onCreateTransactionFromReceipts: (selected: BookReceipt[]) => void;
  onAttachReceiptsToEntry: (receiptIds: string[], entryId: string) => Promise<void>;
  onUpdateReceiptMeta: (
    receiptId: string,
    patch: Partial<Pick<BookReceipt, 'merchant' | 'amount' | 'receiptDate' | 'status'>>
  ) => Promise<void>;
  onDeleteReceipts: (receiptIds: string[]) => Promise<void>;
}

const STATUS_META: Record<
  ReceiptStatus,
  { label: string; colorClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  unmatched: {
    label: 'Unmatched',
    colorClass: 'text-slate-600 dark:text-slate-300',
    Icon: Clock,
  },
  draft: {
    label: 'Draft',
    colorClass: 'text-brand-600 dark:text-brand-400',
    Icon: FilePlus2,
  },
  needs_review: {
    label: 'Needs review',
    colorClass: 'text-amber-600 dark:text-amber-400',
    Icon: AlertTriangle,
  },
  recorded: {
    label: 'Recorded',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
};

export const ReceiptTrayPanel: React.FC<ReceiptTrayPanelProps> = ({
  receipts,
  entries,
  currency = 'USD',
  readOnly = false,
  onOpenUploadModal,
  onCreateTransactionFromReceipts,
  onAttachReceiptsToEntry,
  onDeleteReceipts,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [attachTargetEntryId, setAttachTargetEntryId] = useState('');
  const [attaching, setAttaching] = useState(false);

  const selectableEntries = entries.filter((e) => e.status !== 'voided');
  const selectedReceipts = receipts.filter((r) => selectedIds.includes(r.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (selectedIds.length === receipts.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(receipts.map((r) => r.id));
    }
  };

  const handleAttachSelected = async () => {
    if (selectedIds.length === 0 || !attachTargetEntryId) return;
    setAttaching(true);
    try {
      await onAttachReceiptsToEntry(selectedIds, attachTargetEntryId);
      setSelectedIds([]);
      setAttachTargetEntryId('');
    } finally {
      setAttaching(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Always-available Add receipts CTA + select helper */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenUploadModal}
          disabled={readOnly}
          className="neo-btn-primary min-h-[38px] px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add receipts</span>
        </button>

        {receipts.length > 0 && (
          <button
            type="button"
            onClick={toggleAll}
            className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 inline-flex items-center gap-1 whitespace-nowrap"
          >
            {selectedIds.length === receipts.length ? (
              <CheckSquare className="w-3.5 h-3.5 text-brand-600" />
            ) : (
              <Square className="w-3.5 h-3.5" />
            )}
            <span>
              {selectedIds.length > 0
                ? `${selectedIds.length} selected`
                : 'Select'}
            </span>
          </button>
        )}
      </div>

      {/* Multi-select action bar */}
      {selectedReceipts.length > 0 && !readOnly && (
        <div className="neo-inset p-2.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onCreateTransactionFromReceipts(selectedReceipts);
                setSelectedIds([]);
              }}
              className="neo-btn-primary flex-1 py-1.5 px-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Create transaction ({selectedReceipts.length})</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await onDeleteReceipts(selectedIds);
                setSelectedIds([]);
              }}
              title="Remove selected receipts"
              aria-label="Remove selected receipts"
              className="neo-btn p-2 text-rose-600 dark:text-rose-400 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {selectableEntries.length > 0 && (
            <div className="flex items-center gap-1.5">
              <select
                value={attachTargetEntryId}
                onChange={(e) => setAttachTargetEntryId(e.target.value)}
                aria-label="Select existing transaction to attach receipt"
                className="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-slate-800 dark:text-slate-100"
              >
                <option value="">Attach to existing transaction…</option>
                {selectableEntries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.entryDate} · {entry.description.slice(0, 34)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!attachTargetEntryId || attaching}
                onClick={() => void handleAttachSelected()}
                className="neo-btn px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Link2 className="w-3 h-3" />
                <span>Attach</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Receipt list */}
      {receipts.length === 0 ? (
        <div className="neo-inset p-5 text-center space-y-2 text-xs">
          <FileCheck2 className="w-6 h-6 mx-auto text-slate-400" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">
            No receipts added yet
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Receipts are optional. Upload them here anytime or drag a receipt directly onto a transaction.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-0.5">
          {receipts.map((receipt) => {
            const isSelected = selectedIds.includes(receipt.id);
            const meta = STATUS_META[receipt.status] || STATUS_META.unmatched;
            const StatusIcon = meta.Icon;

            const swipeActions = readOnly
              ? []
              : [
                  {
                    label: 'Create Tx',
                    tone: 'primary' as const,
                    icon: <FilePlus2 className="w-4 h-4" />,
                    onClick: () => onCreateTransactionFromReceipts([receipt]),
                  },
                  {
                    label: 'Remove',
                    tone: 'danger' as const,
                    icon: <Trash2 className="w-4 h-4" />,
                    onClick: () => void onDeleteReceipts([receipt.id]),
                  },
                ];

            return (
              <SwipeActionCard key={receipt.id} actions={swipeActions} disabled={readOnly}>
                <div
                  draggable={!readOnly}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-eaccountant-receipt', receipt.id);
                    e.dataTransfer.setData('text/plain', receipt.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className={`neo-inset p-2.5 space-y-2 transition-colors border ${
                    isSelected
                      ? 'border-brand-500 bg-brand-500/5'
                      : 'border-transparent hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSelect(receipt.id)}
                      aria-label={`Select receipt ${receipt.merchant || receipt.fileName}`}
                      className="mt-0.5 text-slate-500 hover:text-brand-600 shrink-0 min-h-[32px] min-w-[32px] inline-flex items-center justify-center"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-brand-600" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    {/* Thumbnail preview */}
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
                      {receipt.previewDataUrl ? (
                        <img
                          src={receipt.previewDataUrl}
                          alt={receipt.merchant || receipt.fileName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <FileCheck2 className="w-5 h-5 text-slate-400" />
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="flex-1 min-w-0 text-xs">
                      <div className="flex items-start justify-between gap-1.5">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {receipt.merchant || receipt.fileName}
                        </p>
                        <span
                          title="Drag onto a transaction or Journal Entry"
                          className="text-slate-400 cursor-grab active:cursor-grabbing shrink-0"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {receipt.receiptDate || 'No date'}
                        {' · '}
                        <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                          {receipt.amount > 0 ? formatMoney(receipt.amount, currency) : 'Amount unset'}
                        </span>
                      </p>

                      <div className={`inline-flex items-center gap-1 text-[11px] font-medium mt-1 ${meta.colorClass}`}>
                        <StatusIcon className="w-3 h-3 shrink-0" />
                        <span>{meta.label}</span>
                      </div>
                    </div>
                  </div>

                  {!readOnly && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => onCreateTransactionFromReceipts([receipt])}
                        className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <FilePlus2 className="w-3 h-3" />
                        <span>Create transaction</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onDeleteReceipts([receipt.id])}
                        className="text-[11px] font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 whitespace-nowrap"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </SwipeActionCard>
            );
          })}
        </div>
      )}
    </div>
  );
};
