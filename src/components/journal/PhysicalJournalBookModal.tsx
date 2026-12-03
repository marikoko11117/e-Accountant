import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  FileSpreadsheet,
  Plus,
  Trash2,
  Calendar,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Sparkles,
  Scale,
  ArrowLeftRight,
  Maximize2,
  Minimize2,
  Paperclip,
  Eye,
  Repeat,
  Camera,
} from 'lucide-react';
import { Account } from '../../types/account';
import { JournalEntry, JournalLine, JournalDraftState } from '../../types/journal';
import { CleanAccountPicker } from './CleanAccountPicker';
import { ExportDropdown } from '../common/ExportDropdown';
import { ExportFormat, exportElementToImage, exportJournalToPDF, exportJournalToCSV } from '../../utils/exportUtils';
import { ACCOUNTING_TEMPLATES, matchTemplateToAccounts } from '../../config/accountingTemplates';
import { ReceiptCameraCaptureModal } from './ReceiptCameraCaptureModal';
import { Modal } from '../common/Modal';
import {
  formatMoney,
  getCurrencySymbol,
  toCents,
  fromCents,
  usePreferredCurrency,
} from '../../utils/money';
import { todayLocalISO } from '../../utils/dates';

interface PhysicalJournalBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  initialDraft?: JournalDraftState | null;
  onSaveEntry: (data: {
    entryDate: string;
    referenceNumber: string;
    description: string;
    notes: string;
    lines: Omit<JournalLine, 'id'>[];
    attachmentUrl?: string | null;
    attachmentName?: string | null;
    isRecurring?: boolean;
    recurringFrequency?: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually';
    autoReversalDate?: string | null;
    currency?: string;
  }) => Promise<void>;
  defaultEntryNumber: string;
  existingEntries?: JournalEntry[];
  onSwitchToStandardMode?: (currentDraft: JournalDraftState) => void;
  currency?: string;
}

interface PhysicalRow {
  id: string;
  type: 'debit' | 'credit' | 'narration';
  date: string; // ISO date string YYYY-MM-DD
  accountId: string;
  accountRef: string;
  debit: string;
  credit: string;
  narration: string;
}

export const PhysicalJournalBookModal: React.FC<PhysicalJournalBookModalProps> = ({
  isOpen,
  onClose,
  accounts,
  initialDraft,
  onSaveEntry,
  defaultEntryNumber,
  existingEntries = [],
  onSwitchToStandardMode,
  currency,
}) => {
  const [preferredCurrency] = usePreferredCurrency();
  const activeCurrency = currency || preferredCurrency;
  const currencySymbol = getCurrencySymbol(activeCurrency);
  const todayIso = todayLocalISO();
  const ledgerContentRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Fullscreen / Space Maximization mode
  const [isMaximized, setIsMaximized] = useState(false);

  const [entryDate, setEntryDate] = useState(initialDraft?.entryDate || todayIso);
  const [entryNumber] = useState(initialDraft?.entryNumber || defaultEntryNumber);
  const [referenceNumber, setReferenceNumber] = useState(initialDraft?.referenceNumber || 'REF-101');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showBalancePopup, setShowBalancePopup] = useState(false);

  // Attachment state
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(initialDraft?.attachmentUrl || null);
  const [attachmentName, setAttachmentName] = useState<string | null>(initialDraft?.attachmentName || null);
  const [showAttachmentPreview, setShowAttachmentPreview] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);

  // Recurring & Accrual state
  const [isRecurring, setIsRecurring] = useState<boolean>(initialDraft?.isRecurring || false);
  const [recurringFrequency, setRecurringFrequency] = useState<'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually'>(
    initialDraft?.recurringFrequency || 'monthly'
  );
  const [autoReversalDate, setAutoReversalDate] = useState<string>(initialDraft?.autoReversalDate || '');

  // Initialize rows from initialDraft if provided, else default 3 rows
  const [rows, setRows] = useState<PhysicalRow[]>(() => {
    if (initialDraft?.lines && initialDraft.lines.length >= 2) {
      const generated: PhysicalRow[] = [];
      // Add debits first
      initialDraft.lines.filter((l) => (l.debit || 0) > 0).forEach((l, i) => {
        generated.push({
          id: `draft-dr-${i}`,
          type: 'debit',
          date: initialDraft.entryDate || todayIso,
          accountId: l.accountId,
          accountRef: l.accountRef || `J${(l.accountCode || '100').slice(-3)}`,
          debit: (l.debit || 0) > 0 ? String(l.debit) : '',
          credit: '',
          narration: l.lineDescription || '',
        });
      });
      // Add credits
      initialDraft.lines.filter((l) => (l.credit || 0) > 0).forEach((l, i) => {
        generated.push({
          id: `draft-cr-${i}`,
          type: 'credit',
          date: initialDraft.entryDate || todayIso,
          accountId: l.accountId,
          accountRef: l.accountRef || `J${(l.accountCode || '200').slice(-3)}`,
          debit: '',
          credit: (l.credit || 0) > 0 ? String(l.credit) : '',
          narration: l.lineDescription || '',
        });
      });
      // Add narration row
      generated.push({
        id: `draft-nar-0`,
        type: 'narration',
        date: initialDraft.entryDate || todayIso,
        accountId: '',
        accountRef: '',
        debit: '',
        credit: '',
        narration: initialDraft.description || '',
      });
      return generated;
    }

    return [
      {
        id: 'row-1',
        type: 'debit',
        date: todayIso,
        accountId: '',
        accountRef: 'J100',
        debit: '',
        credit: '',
        narration: '',
      },
      {
        id: 'row-2',
        type: 'credit',
        date: todayIso,
        accountId: '',
        accountRef: 'J001',
        debit: '',
        credit: '',
        narration: '',
      },
      {
        id: 'row-3',
        type: 'narration',
        date: todayIso,
        accountId: '',
        accountRef: '',
        debit: '',
        credit: '',
        narration: '',
      },
    ];
  });

  // Keep date synced across newly added rows
  useEffect(() => {
    if (initialDraft?.entryDate) {
      setEntryDate(initialDraft.entryDate);
    }
  }, [initialDraft]);

  // Running totals in integer cents
  const totalDebitCents = rows
    .filter((r) => r.type === 'debit')
    .reduce((sum, r) => sum + toCents(parseFloat(r.debit) || 0), 0);
  const totalCreditCents = rows
    .filter((r) => r.type === 'credit')
    .reduce((sum, r) => sum + toCents(parseFloat(r.credit) || 0), 0);
  const diffCents = Math.abs(totalDebitCents - totalCreditCents);
  const totalDebit = fromCents(totalDebitCents);
  const totalCredit = fromCents(totalCreditCents);
  const diff = fromCents(diffCents);
  const isBalanced = diffCents === 0 && totalDebitCents > 0;
  const unfilledSide = totalDebitCents > totalCreditCents ? 'Credit' : 'Debit';

  const handleUpdateRow = (id: string, field: keyof PhysicalRow, value: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === 'accountId') {
          const acc = accounts.find((a) => a.id === value);
          const autoRef = acc ? `J${acc.code.slice(-3)}` : r.accountRef;
          return { ...r, accountId: value, accountRef: autoRef };
        }
        return { ...r, [field]: value };
      })
    );
  };

  const handleAddTransactionBlock = () => {
    const newId = Date.now().toString();
    setRows((prev) => [
      ...prev,
      {
        id: `row-${newId}-1`,
        type: 'debit',
        date: entryDate,
        accountId: '',
        accountRef: 'J200',
        debit: '',
        credit: '',
        narration: '',
      },
      {
        id: `row-${newId}-2`,
        type: 'credit',
        date: entryDate,
        accountId: '',
        accountRef: 'J001',
        debit: '',
        credit: '',
        narration: '',
      },
      {
        id: `row-${newId}-3`,
        type: 'narration',
        date: entryDate,
        accountId: '',
        accountRef: '',
        debit: '',
        credit: '',
        narration: '',
      },
    ]);
  };

  const handleDeleteRow = (id: string) => {
    if (rows.length <= 3) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  // Quick Templates loader
  const handleApplyTemplate = (templateId: string) => {
    const tpl = ACCOUNTING_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const matchedLines = matchTemplateToAccounts(tpl, accounts);
    const newRows: PhysicalRow[] = [];

    matchedLines.forEach((ml, idx) => {
      const isDeb = tpl.lines[idx]?.isDebit ?? true;
      newRows.push({
        id: `tpl-${Date.now()}-${idx}`,
        type: isDeb ? 'debit' : 'credit',
        date: entryDate,
        accountId: ml.accountId,
        accountRef: ml.accountRef || (isDeb ? 'J100' : 'J001'),
        debit: isDeb ? '' : '',
        credit: !isDeb ? '' : '',
        narration: ml.lineDescription,
      });
    });

    newRows.push({
      id: `tpl-${Date.now()}-nar`,
      type: 'narration',
      date: entryDate,
      accountId: '',
      accountRef: '',
      debit: '',
      credit: '',
      narration: tpl.defaultNarration,
    });

    setRows(newRows);
  };

  // Auto-fill missing balance into unfilled row
  const handleAutoFillDifference = () => {
    setRows((prev) => {
      const updated = [...prev];
      const targetType = unfilledSide === 'Credit' ? 'credit' : 'debit';
      const oppositeType = unfilledSide === 'Credit' ? 'debit' : 'credit';

      const targetIndex = updated.findIndex((r) => r.type === targetType && !parseFloat(r[targetType]));
      if (targetIndex === -1) {
        const newId = Date.now().toString();
        updated.splice(updated.length - 1, 0, {
          id: `row-${newId}-auto`,
          type: targetType,
          date: entryDate,
          accountId: '',
          accountRef: targetType === 'credit' ? 'J001' : 'J100',
          debit: targetType === 'debit' ? diff.toFixed(2) : '',
          credit: targetType === 'credit' ? diff.toFixed(2) : '',
          narration: '',
        });
      } else {
        updated[targetIndex] = {
          ...updated[targetIndex],
          [targetType]: diff.toFixed(2),
          [oppositeType]: '',
        };
      }
      return updated;
    });
    setShowBalancePopup(false);
  };

  // Synchronized switch back to Standard Mode
  const handleSwitchToStandard = () => {
    if (onSwitchToStandardMode) {
      const activeDebits = rows.filter((r) => r.type === 'debit');
      const activeCredits = rows.filter((r) => r.type === 'credit');
      const narrations = rows.filter((r) => r.type === 'narration' && r.narration.trim()).map((r) => r.narration.trim());
      const desc = narrations[0] || initialDraft?.description || 'Physical Journal Entry';
      const remainingNotes = narrations.slice(1).join('; ') || initialDraft?.notes || '';

      const draftLines = [...activeDebits, ...activeCredits].map((r) => {
        const acc = accounts.find((a) => a.id === r.accountId);
        return {
          accountId: r.accountId,
          accountCode: acc?.code,
          accountName: acc?.name,
          accountType: acc?.type,
          accountRef: r.accountRef,
          lineDescription: r.narration,
          debit: parseFloat(r.debit) || 0,
          credit: parseFloat(r.credit) || 0,
        };
      });

      const currentDraft: JournalDraftState = {
        id: initialDraft?.id,
        entryNumber,
        referenceNumber,
        entryDate,
        description: desc,
        notes: remainingNotes,
        lines: draftLines.length >= 2 ? draftLines : [
          { accountId: '', lineDescription: '', debit: 0, credit: 0 },
          { accountId: '', lineDescription: '', debit: 0, credit: 0 },
        ],
        attachmentUrl,
        attachmentName,
        isRecurring,
        recurringFrequency,
        autoReversalDate: autoReversalDate || null,
      };

      onSwitchToStandardMode(currentDraft);
    }
  };

  // Format date display (e.g. "April 4")
  const formatDateDisplay = (isoStr: string) => {
    if (!isoStr) return '';
    const d = new Date(isoStr + 'T00:00:00');
    if (isNaN(d.getTime())) return isoStr;
    return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  };

  // Handle receipt upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('Attachment file size must be less than 5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setAttachmentUrl(base64);
      setAttachmentName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handlePostEntry = async () => {
    if (!isBalanced) {
      setShowBalancePopup(true);
      return;
    }

    const activeDebitRows = rows.filter((r) => r.type === 'debit' && r.accountId && parseFloat(r.debit) > 0);
    const activeCreditRows = rows.filter((r) => r.type === 'credit' && r.accountId && parseFloat(r.credit) > 0);

    if (activeDebitRows.length === 0 || activeCreditRows.length === 0) {
      setError('Please assign valid accounts to both Debit and Credit rows.');
      return;
    }

    const narrations = rows
      .filter((r) => r.type === 'narration' && r.narration.trim())
      .map((r) => r.narration.trim());
    const combinedNarration = narrations.join('; ') || 'Physical Journal Ledger Entry';

    const mappedLines: Omit<JournalLine, 'id'>[] = [];
    let order = 0;

    for (const r of activeDebitRows) {
      const acc = accounts.find((a) => a.id === r.accountId);
      mappedLines.push({
        accountId: r.accountId,
        accountCode: acc?.code || '',
        accountName: acc?.name || 'Debit Account',
        accountType: acc?.type || 'asset',
        accountRef: r.accountRef || undefined,
        debit: parseFloat(r.debit) || 0,
        credit: 0,
        lineDescription: r.narration || combinedNarration,
        orderIndex: order++,
      });
    }

    for (const r of activeCreditRows) {
      const acc = accounts.find((a) => a.id === r.accountId);
      mappedLines.push({
        accountId: r.accountId,
        accountCode: acc?.code || '',
        accountName: acc?.name || 'Credit Account',
        accountType: acc?.type || 'liability',
        accountRef: r.accountRef || undefined,
        debit: 0,
        credit: parseFloat(r.credit) || 0,
        lineDescription: r.narration || combinedNarration,
        orderIndex: order++,
      });
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSaveEntry({
        entryDate,
        referenceNumber: referenceNumber.trim() || 'REF-101',
        description: combinedNarration,
        notes: `Physical ledger record. Reference: ${referenceNumber}.`,
        lines: mappedLines,
        attachmentUrl,
        attachmentName,
        isRecurring,
        recurringFrequency: isRecurring ? recurringFrequency : undefined,
        autoReversalDate: autoReversalDate || undefined,
        currency: activeCurrency,
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to post entry.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Export handlers
  const handleExport = async (format: ExportFormat) => {
    const activeDebitRows = rows.filter((r) => r.type === 'debit' && r.accountId && parseFloat(r.debit) > 0);
    const activeCreditRows = rows.filter((r) => r.type === 'credit' && r.accountId && parseFloat(r.credit) > 0);
    const narrations = rows.filter((r) => r.type === 'narration' && r.narration.trim()).map((r) => r.narration.trim());
    const combinedNarration = narrations.join('; ') || 'Physical Journal Ledger Entry';

    const mappedLines: JournalLine[] = [];
    let order = 0;
    for (const r of [...activeDebitRows, ...activeCreditRows]) {
      const acc = accounts.find((a) => a.id === r.accountId);
      mappedLines.push({
        id: `line-${order}`,
        accountId: r.accountId,
        accountCode: acc?.code || '',
        accountName: acc?.name || '',
        accountType: acc?.type || 'asset',
        accountRef: r.accountRef,
        debit: parseFloat(r.debit) || 0,
        credit: parseFloat(r.credit) || 0,
        lineDescription: r.narration || combinedNarration,
        orderIndex: order++,
      });
    }

    const currentEntryObj: JournalEntry = {
      id: 'current-physical',
      entryNumber,
      referenceNumber,
      entryDate,
      description: combinedNarration,
      notes: `Physical ledger record. Reference: ${referenceNumber}`,
      status: 'posted',
      totalDebit,
      totalCredit,
      lineCount: mappedLines.length,
      lines: mappedLines,
      attachmentUrl,
      attachmentName,
      isRecurring,
      recurringFrequency,
    };

    const fileName = `Physical_Journal_${referenceNumber || entryNumber}`;
    const allEntriesToExport = [currentEntryObj, ...existingEntries.filter((e) => e.id !== currentEntryObj.id)];

    if (format === 'csv') {
      exportJournalToCSV(allEntriesToExport, `${fileName}.csv`);
    } else if (format === 'pdf') {
      exportJournalToPDF(allEntriesToExport, fileName);
    } else if (format === 'png' || format === 'jpeg') {
      if (ledgerContentRef.current) {
        await exportElementToImage(ledgerContentRef.current, format, fileName);
      }
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      titleId="physical-journal-modal-title"
      backdropClassName="bg-black/85 backdrop-blur-md"
      overlayClassName="!p-2 sm:!p-4"
      panelClassName={isMaximized ? 'w-full' : 'w-full max-w-6xl'}
      closeOnBackdrop={!isSubmitting}
      closeOnEscape={!isSubmitting}
    >
      {/* 3-Tier Locked Modal Architecture with Maximization Toggle */}
      <div
        ref={ledgerContentRef}
        className={`w-full bg-[#f8fafc] dark:bg-slate-950 border border-slate-300 dark:border-slate-800 shadow-2xl flex flex-col font-sans transition-all duration-200 ${
          isMaximized
            ? 'h-[98vh] max-h-[98vh] rounded-2xl'
            : 'h-[92vh] max-h-[92vh] rounded-3xl'
        }`}
      >
        {/* Tier 1: Fixed Sticky Header */}
        <div className="shrink-0 flex items-center justify-between px-6 py-3.5 border-b-2 border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-t-3xl">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 id="physical-journal-modal-title" className="text-base sm:text-lg font-bold font-serif text-slate-900 dark:text-white">
                  Physical Journal Book
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 font-bold">
                  LEDGER SYSTEM
                </span>
                {isRecurring && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 flex items-center space-x-1">
                    <Repeat className="w-3 h-3" />
                    <span>{recurringFrequency.toUpperCase()}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Traditional double-entry grid with synchronized live balance & account tracking
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* Quick Template Picker */}
            <div className="relative">
              <select
                aria-label="Load Quick Accounting Template"
                onChange={(e) => {
                  if (e.target.value) {
                    handleApplyTemplate(e.target.value);
                    e.target.value = '';
                  }
                }}
                defaultValue=""
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-brand-50 dark:bg-brand-950/70 border border-brand-300 dark:border-brand-700 text-brand-700 dark:text-brand-300 hover:bg-brand-100 transition-all shadow-sm cursor-pointer"
              >
                <option value="" disabled>⚡ Quick Templates…</option>
                {ACCOUNTING_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                    {tpl.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Cycle Back to Standard Mode (Passes draft synchronized) */}
            {onSwitchToStandardMode && (
              <button
                type="button"
                onClick={handleSwitchToStandard}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-all border border-slate-300 dark:border-slate-700 shadow-sm"
                title="Switch back to standard journal entry view (synchronizes all lines)"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                <span>Standard Mode</span>
              </button>
            )}

            {/* Multi-Format Export Dropdown */}
            <ExportDropdown onExport={handleExport} />

            {/* Space Maximization / Fullscreen Toggle */}
            <button
              type="button"
              onClick={() => setIsMaximized(!isMaximized)}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              title={isMaximized ? 'Minimize window' : 'Maximize window for full space'}
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tier 2: Scrollable Middle Container with generous padding */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 scrollbar-thin">
          {error && (
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Book Header Controls Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            {/* Calendar Date Chooser */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center space-x-1">
                <Calendar className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                <span>Primary Date Chooser</span>
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => {
                  setEntryDate(e.target.value);
                  setRows((prev) => prev.map((r) => ({ ...r, date: e.target.value })));
                }}
                className="w-full px-3 py-1.5 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            {/* Reference Number */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Reference Number (Ref #)
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="e.g. REF-101, CHK-4402"
                className="w-full px-3 py-1.5 text-xs font-mono font-bold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-brand-600 dark:text-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            {/* Attachment Buttons */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Receipt Document
              </label>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept="image/*,application/pdf"
                className="hidden"
              />
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 flex items-center justify-center space-x-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-brand-500 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all truncate"
                >
                  <Paperclip className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                  <span className="truncate">{attachmentName ? 'Change' : 'Upload'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCameraModal(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-950/70 border border-purple-300 dark:border-purple-700 hover:border-purple-500 text-purple-700 dark:text-purple-300 text-xs font-bold transition-all shrink-0 bubble-btn"
                  title="Direct camera receipt capture"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Entry Sequence */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                System Sequence ID
              </label>
              <div className="w-full px-3 py-1.5 text-xs font-mono font-bold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                {entryNumber}
              </div>
            </div>
          </div>

          {/* Recurring & Accrual Auto-Reversal Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs shadow-sm">
            <div className="flex items-center space-x-4 flex-wrap">
              <label className="flex items-center space-x-2 cursor-pointer font-bold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="rounded text-brand-600 focus:ring-brand-500 cursor-pointer"
                />
                <Repeat className="w-3.5 h-3.5 text-purple-600" />
                <span>Recurring Schedule</span>
              </label>

              {isRecurring && (
                <select
                  value={recurringFrequency}
                  onChange={(e) => setRecurringFrequency(e.target.value as any)}
                  className="px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Bi-weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="annually">Annually</option>
                </select>
              )}
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-slate-500 font-semibold text-[11px]">Auto-Reversal Date:</span>
              <input
                type="date"
                value={autoReversalDate}
                onChange={(e) => setAutoReversalDate(e.target.value)}
                className="px-2 py-1 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono"
              />
            </div>
          </div>

          {/* Attachment Preview Banner if attached */}
          {attachmentUrl && (
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-xs">
              <div className="flex items-center space-x-2">
                <Paperclip className="w-4 h-4 text-emerald-600" />
                <span className="font-bold text-emerald-900 dark:text-emerald-200">
                  {attachmentName || 'Receipt Attached'}
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAttachmentPreview(true)}
                  className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700"
                >
                  <Eye className="w-3 h-3" />
                  <span>View</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAttachmentUrl(null);
                    setAttachmentName(null);
                  }}
                  className="text-rose-600 hover:text-rose-800 font-bold"
                >
                  Remove
                </button>
              </div>
            </div>
          )}

          {/* Traditional Journal Sheet Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-slate-300 dark:border-slate-800 shadow-sm overflow-x-auto pb-44">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-sky-50/70 dark:bg-slate-800/80 border-b-2 border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  <th className="py-2.5 px-3 border-r border-slate-300 dark:border-slate-700 w-28 text-center">
                    Date
                  </th>
                  <th className="py-2.5 px-4 border-r border-slate-300 dark:border-slate-700">
                    Detail / Account Name
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-300 dark:border-slate-700 w-24 text-center font-mono">
                    Ref
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-300 dark:border-slate-700 w-32 text-right text-emerald-700 dark:text-emerald-400 font-mono">
                    Debit ({currencySymbol})
                  </th>
                  <th className="py-2.5 px-3 border-r border-slate-300 dark:border-slate-700 w-32 text-right text-blue-700 dark:text-blue-400 font-mono">
                    Credit ({currencySymbol})
                  </th>
                  <th className="py-2.5 px-2 w-10 text-center"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs font-serif">
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                      row.type === 'narration' ? 'bg-slate-50/40 dark:bg-slate-900/40 italic' : ''
                    }`}
                  >
                    {/* Date Column with Calendar Picker & Formatting */}
                    <td className="py-2 px-2 border-r border-slate-200 dark:border-slate-800 font-sans align-top">
                      <div className="flex flex-col space-y-1">
                        <span className="text-[11px] font-serif font-bold text-slate-800 dark:text-slate-200">
                          {formatDateDisplay(row.date)}
                        </span>
                        <input
                          type="date"
                          value={row.date}
                          onChange={(e) => handleUpdateRow(row.id, 'date', e.target.value)}
                          className="text-[10px] px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 focus:outline-none"
                        />
                      </div>
                    </td>

                    {/* Detail Column */}
                    <td className="py-2 px-3 border-r border-slate-200 dark:border-slate-800 font-sans align-top">
                      {row.type === 'narration' ? (
                        <div className="pl-6">
                          <input
                            type="text"
                            placeholder="(Enter transaction narration / explanation…)"
                            value={row.narration}
                            onChange={(e) => handleUpdateRow(row.id, 'narration', e.target.value)}
                            className="w-full px-2 py-1.5 text-xs font-serif italic text-slate-700 dark:text-slate-300 bg-transparent border-b border-dashed border-slate-300 dark:border-slate-700 focus:outline-none focus:border-brand-500 placeholder-slate-400"
                          />
                        </div>
                      ) : (
                        <div className={`space-y-1 ${row.type === 'credit' ? 'pl-8' : ''}`}>
                          <CleanAccountPicker
                            value={row.accountId}
                            accounts={accounts}
                            onChange={(accId) => handleUpdateRow(row.id, 'accountId', accId)}
                          />
                          <input
                            type="text"
                            placeholder="Line memo (optional)…"
                            value={row.narration}
                            onChange={(e) => handleUpdateRow(row.id, 'narration', e.target.value)}
                            className="w-full px-2 py-0.5 text-[11px] font-sans text-slate-500 bg-transparent border-b border-dotted border-slate-200 dark:border-slate-800 focus:outline-none"
                          />
                        </div>
                      )}
                    </td>

                    {/* Account Reference Column */}
                    <td className="py-2 px-2 border-r border-slate-200 dark:border-slate-800 font-mono text-center align-top">
                      {row.type !== 'narration' && (
                        <input
                          type="text"
                          value={row.accountRef}
                          onChange={(e) => handleUpdateRow(row.id, 'accountRef', e.target.value)}
                          placeholder="J100"
                          className="w-full text-center px-1.5 py-1 text-xs font-mono font-bold text-sky-700 dark:text-sky-400 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-300 dark:border-slate-700 focus:outline-none"
                        />
                      )}
                    </td>

                    {/* Debit Column */}
                    <td className="py-2 px-2 border-r border-slate-200 dark:border-slate-800 font-mono text-right align-top">
                      {row.type === 'debit' ? (
                        <input
                          type="number"
                          inputMode="decimal"
                          enterKeyHint="next"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                          value={row.debit}
                          onChange={(e) => handleUpdateRow(row.id, 'debit', e.target.value)}
                          className="w-full text-right px-2 py-1 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/30 rounded-lg border border-emerald-300 dark:border-emerald-700 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                      ) : null}
                    </td>

                    {/* Credit Column */}
                    <td className="py-2 px-2 border-r border-slate-200 dark:border-slate-800 font-mono text-right align-top">
                      {row.type === 'credit' ? (
                        <input
                          type="number"
                          inputMode="decimal"
                          enterKeyHint="next"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                          value={row.credit}
                          onChange={(e) => handleUpdateRow(row.id, 'credit', e.target.value)}
                          className="w-full text-right px-2 py-1 text-xs font-mono font-bold text-blue-700 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/30 rounded-lg border border-blue-300 dark:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      ) : null}
                    </td>

                    {/* Delete Action */}
                    <td className="py-2 px-1 text-center align-top">
                      {rows.length > 3 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          className="p-1 rounded-lg text-slate-400 hover:text-red-500 transition-colors"
                          title="Delete Row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Quick Row Buttons */}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddTransactionBlock}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold border border-slate-300 dark:border-slate-700 transition-all shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 text-brand-600" />
                <span>Add Entry Block (DR + CR + Narration)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Tier 3: Sticky Fixed Bottom Bar: Totals, Balance Status, and Submit Actions */}
        <div className="shrink-0 border-t-2 border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-4 space-y-3 rounded-b-3xl">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 shadow-sm">
            <div className="flex items-center space-x-3">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                isBalanced
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
              }`}>
                {isBalanced ? <CheckCircle2 className="w-4 h-4" /> : <Scale className="w-4 h-4" />}
              </div>
              <div className="text-xs">
                <span className="font-bold text-slate-900 dark:text-white">
                  {isBalanced
                    ? `Physical Ledger Balanced: Total Debits equal Total Credits (${formatMoney(totalDebit, activeCurrency)})`
                    : totalDebit === 0 && totalCredit === 0
                    ? `All amounts start at ${formatMoney(0, activeCurrency)}. Enter debit and credit values to balance.`
                    : `⚠️ Unbalanced: ${totalDebit > totalCredit ? 'Debit exceeds Credit' : 'Credit exceeds Debit'} by ${formatMoney(diff, activeCurrency)}. Please fill in the ${unfilledSide} (CR/DR) portion.`}
                </span>
                <div className="flex items-center gap-3 text-[11px] text-slate-500 font-mono mt-0.5">
                  <span>Total DR: <strong className="text-emerald-600 dark:text-emerald-400">{formatMoney(totalDebit, activeCurrency)}</strong></span>
                  <span>Total CR: <strong className="text-blue-600 dark:text-blue-400">{formatMoney(totalCredit, activeCurrency)}</strong></span>
                  <span>Diff: <strong className={isBalanced ? 'text-emerald-600' : 'text-amber-600'}>{formatMoney(diff, activeCurrency)}</strong></span>
                </div>
              </div>
            </div>

            {!isBalanced && diff > 0 && (
              <button
                type="button"
                onClick={() => setShowBalancePopup(true)}
                className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition-all bubble-btn shrink-0"
              >
                Auto-Balance ({formatMoney(diff, activeCurrency)})
              </button>
            )}
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-2xl text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handlePostEntry}
              disabled={isSubmitting}
              className={`inline-flex items-center space-x-2 px-6 py-2.5 rounded-2xl text-xs font-bold transition-all bubble-btn ${
                isBalanced && !isSubmitting
                  ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-500/25 border border-brand-400/40'
                  : 'bg-amber-600 hover:bg-amber-500 text-white shadow-md'
              }`}
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {isSubmitting
                  ? 'Posting Entry…'
                  : isBalanced
                  ? 'Post to General Ledger'
                  : `Balance & Post (Fill ${unfilledSide})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Attachment High-Res Preview Modal */}
      <Modal
        isOpen={Boolean(showAttachmentPreview && attachmentUrl)}
        onClose={() => setShowAttachmentPreview(false)}
        titleId="physical-journal-attachment-preview-title"
        zIndexClass="z-popover"
        backdropClassName="bg-black/90"
        panelClassName="max-w-3xl w-full"
      >
        {attachmentUrl && (
          <div className="w-full bg-white dark:bg-slate-900 rounded-3xl p-6 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 id="physical-journal-attachment-preview-title" className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Attachment: {attachmentName || 'Receipt Document'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAttachmentPreview(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto flex items-center justify-center bg-slate-50 dark:bg-slate-950 rounded-2xl p-4">
              {attachmentUrl.startsWith('data:application/pdf') ? (
                <iframe src={attachmentUrl} className="w-full h-[500px] rounded-xl" title="PDF Attachment" />
              ) : (
                <img src={attachmentUrl} alt="Receipt preview" className="max-w-full max-h-[500px] object-contain rounded-xl shadow-md" />
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAttachmentPreview(false)}
                className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
              >
                Close Preview
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Balance Popup Window when unbalanced */}
      <Modal
        isOpen={showBalancePopup}
        onClose={() => setShowBalancePopup(false)}
        titleId="physical-journal-balance-popup-title"
        zIndexClass="z-popover"
        backdropClassName="bg-black/85 backdrop-blur-md"
        panelClassName="w-full max-w-md"
      >
        <div className="w-full bg-white dark:bg-slate-900 border-2 border-amber-400 dark:border-amber-600 rounded-3xl shadow-2xl p-6 space-y-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h3 id="physical-journal-balance-popup-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Balance Required: Fill {unfilledSide}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total Debits must equal Total Credits
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Current Total Debits:</span>
              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{formatMoney(totalDebit, activeCurrency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Current Total Credits:</span>
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{formatMoney(totalCredit, activeCurrency)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 font-bold">
              <span className="text-amber-700 dark:text-amber-400">Unfilled {unfilledSide} Difference:</span>
              <span className="font-mono text-amber-700 dark:text-amber-400">{formatMoney(diff, activeCurrency)}</span>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Would you like to automatically fill the remaining <strong>{formatMoney(diff, activeCurrency)}</strong> into the <strong>{unfilledSide}</strong> section or fill it in manually?
          </p>

          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <button
              type="button"
              onClick={handleAutoFillDifference}
              className="flex-1 inline-flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-md transition-all bubble-btn"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Auto-Fill {formatMoney(diff, activeCurrency)} into {unfilledSide}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBalancePopup(false)}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors"
            >
              Fill Manually
            </button>
          </div>
        </div>
      </Modal>

      {/* Receipt Camera Capture Modal */}
      <ReceiptCameraCaptureModal
        isOpen={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        onCapture={(dataUrl, fileName) => {
          setAttachmentUrl(dataUrl);
          setAttachmentName(fileName);
        }}
      />
    </Modal>
  );
};

export default PhysicalJournalBookModal;
