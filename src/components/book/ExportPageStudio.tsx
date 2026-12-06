import React, { useState, useRef, useMemo } from 'react';
import {
  Printer,
  Image as ImageIcon,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  CheckSquare,
  Square,
  Paperclip,
} from 'lucide-react';
import { JournalEntry } from '../../types/journal';
import { Account } from '../../types/account';
import { BookReceipt } from '../../types/receipt';
import { EntityBook, JournalBook, CustomPageLayout } from '../../types/book';
import {
  ExportFormat,
  exportElementToImage,
  exportJournalToCSV,
  exportJournalToPDF,
  exportReceiptsToCSV,
  exportReceiptsToPDF,
  exportTrialBalanceToCSV,
  exportTrialBalanceToPDF,
} from '../../utils/exportUtils';
import { computeTrialBalance } from '../../utils/financialCalculations';
import { formatMoney } from '../../utils/formatMoney';
import { todayLocalISO } from '../../utils/dates';

type ExportDataSet = 'transactions' | 'receipts' | 'reports';
type ExportScope = 'selected' | 'filter' | 'date_range' | 'all';

interface ExportPageStudioProps {
  entity: EntityBook | null;
  book: JournalBook;
  entries: JournalEntry[];
  accounts?: Account[];
  receipts?: BookReceipt[];
  savedLayouts?: CustomPageLayout[];
  onSaveLayout?: (layout: Omit<CustomPageLayout, 'id' | 'updatedAt'> & { id?: string }) => Promise<void>;
  onCreateTransaction?: () => void;
  onExportToast?: (tone: 'success' | 'error', title: string, detail?: string) => void;
}

export const ExportPageStudio: React.FC<ExportPageStudioProps> = ({
  entity,
  book,
  entries,
  accounts = [],
  receipts = [],
  onCreateTransaction,
  onExportToast,
}) => {
  const cleanSheetRef = useRef<HTMLDivElement | null>(null);
  const currency = entity?.baseCurrency || 'USD';

  const [dataset, setDataset] = useState<ExportDataSet>('transactions');
  const [scope, setScope] = useState<ExportScope>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'posted' | 'draft'>('posted');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [selectedReceiptIds, setSelectedReceiptIds] = useState<string[]>([]);
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('pdf');
  const [includeReceiptRefs, setIncludeReceiptRefs] = useState(true);
  const [exportTitle, setExportTitle] = useState(() => `${book.title} — Data Export`);

  const [exporting, setExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<{ fileName: string; format: ExportFormat } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const receiptMap = useMemo(() => {
    const map = new Map<string, BookReceipt>();
    receipts.forEach((r) => map.set(r.id, r));
    return map;
  }, [receipts]);

  const activeEntries = useMemo(
    () =>
      entries
        .filter((e) => e.status !== 'voided')
        .sort((a, b) => a.entryDate.localeCompare(b.entryDate)),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    if (scope === 'selected') {
      return activeEntries.filter((e) => selectedEntryIds.includes(e.id));
    }
    if (scope === 'filter') {
      if (statusFilter === 'all') return activeEntries;
      return activeEntries.filter((e) => e.status === statusFilter);
    }
    if (scope === 'date_range') {
      return activeEntries.filter((e) => {
        if (dateFrom && e.entryDate < dateFrom) return false;
        if (dateTo && e.entryDate > dateTo) return false;
        return true;
      });
    }
    return activeEntries;
  }, [activeEntries, scope, selectedEntryIds, statusFilter, dateFrom, dateTo]);

  const filteredReceipts = useMemo(() => {
    if (scope === 'selected') {
      return receipts.filter((r) => selectedReceiptIds.includes(r.id));
    }
    if (scope === 'date_range') {
      return receipts.filter((r) => {
        if (dateFrom && r.receiptDate && r.receiptDate < dateFrom) return false;
        if (dateTo && r.receiptDate && r.receiptDate > dateTo) return false;
        return true;
      });
    }
    return receipts;
  }, [receipts, scope, selectedReceiptIds, dateFrom, dateTo]);

  const trialBalance = useMemo(
    () => computeTrialBalance(accounts, activeEntries, 'adjusted'),
    [accounts, activeEntries]
  );

  const getReceiptLabelsForEntry = (entry: JournalEntry): string[] => {
    const labels: string[] = [];
    if (entry.attachmentName) labels.push(entry.attachmentName);
    (entry.receiptIds || []).forEach((id) => {
      const r = receiptMap.get(id);
      labels.push(r ? r.merchant || r.fileName : id);
    });
    return [...new Set(labels)];
  };

  const toggleEntrySelection = (id: string) => {
    setScope('selected');
    setSelectedEntryIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleReceiptSelection = (id: string) => {
    setScope('selected');
    setSelectedReceiptIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const recordCount =
    dataset === 'transactions'
      ? filteredEntries.length
      : dataset === 'receipts'
      ? filteredReceipts.length
      : trialBalance.items.length;

  const handleExport = async () => {
    setExportError(null);
    setExportSuccess(null);

    if (recordCount === 0) {
      const msg =
        scope === 'selected'
          ? 'Select at least one record before exporting.'
          : 'No matching records to export in the chosen filter or date range.';
      setExportError(msg);
      onExportToast?.('error', 'Nothing to export', msg);
      return;
    }

    setExporting(true);
    try {
      const safeBase = (exportTitle || book.title)
        .replace(/[^\w\-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60) || 'e-accountant-export';
      let exportedFileName = '';

      if (selectedFormat === 'csv') {
        const dateTag = todayLocalISO();
        if (dataset === 'transactions') {
          exportedFileName = exportJournalToCSV(
            filteredEntries,
            `${safeBase}_${dateTag}.csv`,
            includeReceiptRefs ? receiptMap : undefined,
            currency
          );
        } else if (dataset === 'receipts') {
          exportedFileName = exportReceiptsToCSV(
            filteredReceipts,
            `${safeBase}_Receipts_${dateTag}.csv`,
            currency
          );
        } else {
          exportedFileName = exportTrialBalanceToCSV(
            trialBalance.items,
            `${safeBase}_Trial_Balance_${dateTag}.csv`,
            currency
          );
        }
      } else if (selectedFormat === 'pdf') {
        if (dataset === 'transactions') {
          exportedFileName = exportJournalToPDF(
            filteredEntries,
            exportTitle,
            includeReceiptRefs ? receiptMap : undefined,
            currency
          );
        } else if (dataset === 'receipts') {
          exportedFileName = exportReceiptsToPDF(filteredReceipts, exportTitle, currency);
        } else {
          exportedFileName = exportTrialBalanceToPDF(
            trialBalance.items,
            trialBalance.totalDebit,
            trialBalance.totalCredit,
            exportTitle,
            currency
          );
        }
      } else {
        // Export ONLY the clean isolated data preview sheet element — zero UI chrome
        if (!cleanSheetRef.current) {
          throw new Error('Export preview sheet is not ready.');
        }
        exportedFileName = await exportElementToImage(
          cleanSheetRef.current,
          selectedFormat,
          safeBase
        );
      }

      setExportSuccess({ fileName: exportedFileName, format: selectedFormat });
      onExportToast?.(
        'success',
        `Exported ${selectedFormat.toUpperCase()}`,
        `Saved ${exportedFileName}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed. Please try again.';
      setExportError(msg);
      onExportToast?.('error', 'Export failed', msg);
    } finally {
      setExporting(false);
    }
  };

  if (activeEntries.length === 0 && receipts.length === 0 && accounts.length === 0) {
    return (
      <div className="neo-card p-10 text-center space-y-3">
        <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
          No records available to export yet
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Create a transaction or add receipts in this book first, then return here to export clean data files.
        </p>
        {onCreateTransaction && (
          <button
            type="button"
            onClick={onCreateTransaction}
            className="neo-btn-primary min-h-[42px] px-4 py-2 text-xs font-semibold"
          >
            Go to Transactions
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Configuration Column */}
      <div className="lg:col-span-5 neo-card p-5 space-y-5">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Export Studio
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Select specific transactions, receipts, or reports to export cleanly without workspace menus or panels.
          </p>
        </div>

        {/* 1. Data Set */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
            1. What to export
          </span>
          <div className="neo-inset p-1 grid grid-cols-3 gap-1">
            {(
              [
                { id: 'transactions', label: 'Transactions' },
                { id: 'receipts', label: 'Receipts' },
                { id: 'reports', label: 'Reports' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setDataset(opt.id);
                  setExportSuccess(null);
                  setExportError(null);
                }}
                className={`min-h-[38px] px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  dataset === opt.id
                    ? 'neo-btn-primary text-white'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Export Title */}
        <div>
          <label
            htmlFor="export-doc-title"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
          >
            Document title
          </label>
          <input
            id="export-doc-title"
            type="text"
            value={exportTitle}
            onChange={(e) => setExportTitle(e.target.value)}
            className="w-full min-h-[40px] neo-inset px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
          />
        </div>

        {/* 3. Scope */}
        {dataset !== 'reports' && (
          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              2. Records to include
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'selected', label: 'Selected items' },
                  { id: 'filter', label: 'Current filter' },
                  { id: 'date_range', label: 'Date range' },
                  { id: 'all', label: 'All records' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold text-left rounded-xl transition-colors ${
                    scope === opt.id
                      ? 'bg-brand-600 text-white'
                      : 'neo-inset text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {scope === 'filter' && dataset === 'transactions' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'posted' | 'draft')}
                aria-label="Filter transactions by status"
                className="w-full neo-inset px-3 py-2 text-xs font-medium text-slate-900 dark:text-white"
              >
                <option value="posted">Posted entries only</option>
                <option value="draft">Draft transactions only</option>
                <option value="all">All active entries (Posted + Drafts)</option>
              </select>
            )}

            {scope === 'date_range' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">From</label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full neo-inset px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">To</label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full neo-inset px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
            )}

            {/* Selection Checklist */}
            {dataset === 'transactions' && (
              <div className="neo-inset p-3 space-y-1.5 max-h-56 overflow-y-auto">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70 dark:border-slate-800 text-[11px]">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Pick transactions ({selectedEntryIds.length} selected)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setScope('selected');
                      setSelectedEntryIds(
                        selectedEntryIds.length === activeEntries.length
                          ? []
                          : activeEntries.map((e) => e.id)
                      );
                    }}
                    className="text-brand-600 dark:text-brand-400 font-semibold hover:underline"
                  >
                    {selectedEntryIds.length === activeEntries.length ? 'Clear all' : 'Select all'}
                  </button>
                </div>

                {activeEntries.map((entry) => {
                  const checked =
                    scope === 'selected'
                      ? selectedEntryIds.includes(entry.id)
                      : filteredEntries.some((x) => x.id === entry.id);
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => toggleEntrySelection(entry.id)}
                      className="w-full flex items-center justify-between gap-2 py-1.5 text-left text-xs hover:text-brand-600"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        {checked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {entry.entryDate} · {entry.description}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 shrink-0">
                        {formatMoney(Math.max(entry.totalDebit, entry.totalCredit), entry.currency || currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {dataset === 'receipts' && (
              <div className="neo-inset p-3 space-y-1.5 max-h-56 overflow-y-auto">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70 dark:border-slate-800 text-[11px]">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Pick receipts ({selectedReceiptIds.length} selected)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setScope('selected');
                      setSelectedReceiptIds(
                        selectedReceiptIds.length === receipts.length
                          ? []
                          : receipts.map((r) => r.id)
                      );
                    }}
                    className="text-brand-600 dark:text-brand-400 font-semibold hover:underline"
                  >
                    {selectedReceiptIds.length === receipts.length ? 'Clear all' : 'Select all'}
                  </button>
                </div>

                {receipts.map((r) => {
                  const checked =
                    scope === 'selected'
                      ? selectedReceiptIds.includes(r.id)
                      : filteredReceipts.some((x) => x.id === r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggleReceiptSelection(r.id)}
                      className="w-full flex items-center justify-between gap-2 py-1.5 text-left text-xs hover:text-brand-600"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        {checked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {r.merchant || r.fileName}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 shrink-0">
                        {formatMoney(r.amount || 0, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Receipt metadata toggle for transaction exports */}
        {dataset === 'transactions' && (
          <label className="neo-inset px-3 py-2.5 text-xs font-medium flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={includeReceiptRefs}
              onChange={(e) => setIncludeReceiptRefs(e.target.checked)}
              className="rounded text-brand-600"
            />
            <span>Include attached receipt references in export</span>
          </label>
        )}

        {/* 4. Supported Export Formats Only (PDF, CSV, PNG, JPEG) */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
            3. Format
          </span>
          <div className="grid grid-cols-4 gap-2">
            {(['pdf', 'csv', 'png', 'jpeg'] as ExportFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setSelectedFormat(fmt)}
                className={`min-h-[40px] px-2 py-2 text-xs font-bold uppercase rounded-xl transition-colors ${
                  selectedFormat === fmt
                    ? 'neo-btn-primary text-white'
                    : 'neo-btn text-slate-700 dark:text-slate-200'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>
        </div>

        {exportError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{exportError}</span>
          </div>
        )}

        {exportSuccess && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Exported <strong>{exportSuccess.fileName}</strong> ({exportSuccess.format.toUpperCase()})
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={exporting || recordCount === 0}
          className="neo-btn-primary min-h-[44px] w-full px-4 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {exporting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : selectedFormat === 'pdf' ? (
            <Printer className="w-4 h-4" />
          ) : selectedFormat === 'csv' ? (
            <Download className="w-4 h-4" />
          ) : (
            <ImageIcon className="w-4 h-4" />
          )}
          <span>
            {exporting
              ? 'Preparing export…'
              : `Export ${recordCount} ${recordCount === 1 ? 'record' : 'records'} as ${selectedFormat.toUpperCase()}`}
          </span>
        </button>
      </div>

      {/* Right Column: Clean Isolated Data-Only Preview Sheet (zero workspace chrome!) */}
      <div className="lg:col-span-7 space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
          <span>
            Export preview ({recordCount} {recordCount === 1 ? 'record' : 'records'} · {selectedFormat.toUpperCase()})
          </span>
          <span>Clean data only — no workspace navigation included</span>
        </div>

        <div className="neo-card p-3 sm:p-5 overflow-x-auto">
          <div
            ref={cleanSheetRef}
            className="bg-white text-slate-900 rounded-xl border border-slate-300 p-6 space-y-5 min-w-[540px]"
          >
            {/* Document Header */}
            <div className="flex items-end justify-between border-b-2 border-slate-900 pb-3 gap-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                  {entity?.name || 'e-Accountant'} · {book.title}
                </p>
                <h3 className="text-lg font-serif font-bold text-slate-900">
                  {exportTitle}
                </h3>
              </div>
              <div className="text-right text-[11px] font-mono text-slate-500 shrink-0">
                <p>{book.periodLabel}</p>
                <p>{todayLocalISO()}</p>
              </div>
            </div>

            {dataset === 'transactions' && (
              <div className="space-y-4">
                {filteredEntries.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    Select one or more transactions on the left to preview your export.
                  </p>
                ) : (
                  filteredEntries.map((entry) => {
                    const refs = includeReceiptRefs ? getReceiptLabelsForEntry(entry) : [];
                    return (
                      <div
                        key={entry.id}
                        className="border border-slate-200 rounded-lg overflow-hidden"
                      >
                        <div className="bg-slate-50 px-3.5 py-2 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-slate-800 mr-2">
                              {entry.entryNumber}
                            </span>
                            <span className="font-semibold text-slate-900">
                              {entry.description}
                            </span>
                            {entry.payeeVendor && (
                              <span className="text-slate-500 ml-2">· {entry.payeeVendor}</span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-slate-600 shrink-0">
                            {entry.entryDate} · {entry.status.toUpperCase()}
                          </span>
                        </div>

                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-[10px] font-mono uppercase text-slate-500">
                              <th className="py-1.5 px-3 text-left">Account</th>
                              <th className="py-1.5 px-3 text-left">Memo</th>
                              <th className="py-1.5 px-3 text-right">Debit</th>
                              <th className="py-1.5 px-3 text-right">Credit</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(entry.lines || []).map((line, idx) => (
                              <tr key={line.id || idx}>
                                <td className={`py-1.5 px-3 ${line.credit > 0 ? 'pl-8' : 'font-medium'}`}>
                                  {line.accountCode ? `${line.accountCode} · ` : ''}
                                  {line.accountName || 'Unassigned'}
                                </td>
                                <td className="py-1.5 px-3 text-slate-500">
                                  {line.lineDescription || '—'}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                                  {line.debit > 0 ? formatMoney(line.debit, entry.currency || currency) : ''}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                                  {line.credit > 0 ? formatMoney(line.credit, entry.currency || currency) : ''}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>

                        {refs.length > 0 && (
                          <div className="px-3.5 py-1.5 bg-slate-50/70 border-t border-slate-200 text-[11px] text-slate-600 flex items-center gap-1.5">
                            <Paperclip className="w-3 h-3 text-slate-500 shrink-0" />
                            <span>Receipts: {refs.join(', ')}</span>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {dataset === 'receipts' && (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-[10px] font-mono uppercase text-slate-500">
                    <th className="py-2 px-2 text-left">Date</th>
                    <th className="py-2 px-2 text-left">Merchant / File</th>
                    <th className="py-2 px-2 text-left">Description</th>
                    <th className="py-2 px-2 text-right">Amount</th>
                    <th className="py-2 px-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredReceipts.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 px-2 font-mono">{r.receiptDate || '—'}</td>
                      <td className="py-2 px-2 font-semibold">{r.merchant || r.fileName}</td>
                      <td className="py-2 px-2 text-slate-600">{r.description || '—'}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatMoney(r.amount || 0, currency)}
                      </td>
                      <td className="py-2 px-2 capitalize">{r.status.replace('_', ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {dataset === 'reports' && (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-[10px] font-mono uppercase text-slate-500">
                    <th className="py-2 px-2 text-left">Code</th>
                    <th className="py-2 px-2 text-left">Account Name</th>
                    <th className="py-2 px-2 text-right">Debit</th>
                    <th className="py-2 px-2 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {trialBalance.items.map((row) => (
                    <tr key={row.account.id}>
                      <td className="py-1.5 px-2 font-mono">{row.account.code}</td>
                      <td className="py-1.5 px-2">{row.account.name}</td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                        {row.debit > 0 ? formatMoney(row.debit, currency) : ''}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                        {row.credit > 0 ? formatMoney(row.credit, currency) : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-900 font-bold bg-slate-50">
                    <td colSpan={2} className="py-2 px-2 text-right">
                      Trial Balance Totals:
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      {formatMoney(trialBalance.totalDebit, currency)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      {formatMoney(trialBalance.totalCredit, currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
