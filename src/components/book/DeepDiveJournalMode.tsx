import React, { useState, useRef, useMemo } from 'react';
import {
  Camera,
  Upload,
  Plus,
  Trash2,
  Scale,
  CheckCircle2,
  Loader2,
  BookmarkPlus,
  Paperclip,
  Eye,
  X,
  AlertCircle,
  Repeat,
  ChevronDown,
  ChevronUp,
  ScanLine,
  Save,
  BookOpen,
  FileText,
} from 'lucide-react';
import { Account } from '../../types/account';
import { EntryNature } from '../../types/journal';
import { COARule, AiScanExtraction } from '../../types/book';
import { BookReceipt } from '../../types/receipt';
import { useJournalDraft } from '../../context/JournalDraftContext';
import { ACCOUNTING_TEMPLATES } from '../../config/accountingTemplates';
import { CleanAccountPicker } from '../journal/CleanAccountPicker';
import { ReceiptCameraCaptureModal } from '../journal/ReceiptCameraCaptureModal';
import { ResponsiveDualPane } from '../layout/ResponsiveLayoutEngine';
import { prepareReceiptFile } from '../../services/receiptService';
import { Modal } from '../common/Modal';
import { formatMoney } from '../../utils/formatMoney';
import { todayLocalISO } from '../../utils/dates';
import { resolveMobileApiUrl } from '../../config/mobileMode';

interface DeepDiveJournalModeProps {
  accounts: Account[];
  coaRules: COARule[];
  receipts?: BookReceipt[];
  currency?: string;
  onSaveCoaRule: (rule: {
    keyword: string;
    debitAccountId: string;
    debitAccountCode: string;
    debitAccountName: string;
    creditAccountId: string;
    creditAccountCode: string;
    creditAccountName: string;
    defaultMemo?: string;
  }) => Promise<void>;
  onDeleteCoaRule: (ruleId: string) => Promise<void>;
  onSaveDraft?: () => Promise<void>;
  onPostDraft: () => Promise<void>;
  onAttachReceiptId?: (receiptId: string) => void;
  onUploadInlineReceipt?: (prepared: {
    fileName: string;
    mimeType: string;
    previewDataUrl: string;
    merchant: string;
    description: string;
    receiptDate: string;
    amount: number;
  }) => Promise<BookReceipt>;
  isSavingDraft?: boolean;
  isPosting: boolean;
  postError: string | null;
  onSwitchToPhysical: () => void;
  compactSplit?: boolean;
}

export const DeepDiveJournalMode: React.FC<DeepDiveJournalModeProps> = ({
  accounts,
  coaRules,
  receipts = [],
  currency = 'USD',
  onSaveCoaRule,
  onDeleteCoaRule,
  onSaveDraft,
  onPostDraft,
  onAttachReceiptId,
  onUploadInlineReceipt,
  isSavingDraft = false,
  isPosting,
  postError,
  onSwitchToPhysical,
  compactSplit = false,
}) => {
  const {
    draft,
    aiExtraction,
    totalDebit,
    totalCredit,
    difference,
    isBalanced,
    updateField,
    updateLine,
    addLine,
    removeLine,
    autoBalanceDraft,
    applyTemplate,
    applyAiExtraction,
    applyCoaRuleMatch,
    attachReceiptToDraft,
  } = useJournalDraft();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawNoteInput, setRawNoteInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [ruleBanner, setRuleBanner] = useState<string | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [showAttachmentModal, setShowAttachmentModal] = useState(false);
  const [savingRule, setSavingRule] = useState(false);
  const [showAdvancedTools, setShowAdvancedTools] = useState(false);
  const [activeReceiptIdx, setActiveReceiptIdx] = useState(0);
  const [dropZoneHot, setDropZoneHot] = useState(false);

  const attachedReceipts = useMemo(() => {
    const ids = draft.receiptIds || [];
    return receipts.filter((r) => ids.includes(r.id));
  }, [receipts, draft.receiptIds]);

  const activeReceipt = attachedReceipts[activeReceiptIdx] || attachedReceipts[0] || null;
  const activePreviewUrl = activeReceipt?.previewDataUrl || draft.attachmentUrl || null;
  const activePreviewName = activeReceipt?.fileName || draft.attachmentName || 'Source Receipt';

  const selectedCategory = accounts.find((a) => a.id === draft.categoryAccountId);
  const contextAmount = Math.max(
    draft.amountHint || 0,
    totalDebit,
    totalCredit
  );

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError(null);
    try {
      if (onUploadInlineReceipt) {
        const prepared = await prepareReceiptFile(file);
        const created = await onUploadInlineReceipt(prepared);
        attachReceiptToDraft(created);
        onAttachReceiptId?.(created.id);
      } else {
        if (file.size > 10 * 1024 * 1024) {
          setScanError('Uploaded file must be under 10 MB.');
          return;
        }
        const reader = new FileReader();
        reader.onload = (ev) => {
          updateField('attachmentUrl', ev.target?.result as string);
          updateField('attachmentName', file.name);
        };
        reader.readAsDataURL(file);
      }
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : "Couldn't read that file. Upload a JPG, PNG, or PDF under 10 MB."
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDropReceipt = (e: React.DragEvent) => {
    e.preventDefault();
    setDropZoneHot(false);
    const receiptId =
      e.dataTransfer.getData('application/x-eaccountant-receipt') ||
      e.dataTransfer.getData('text/plain');
    const found = receipts.find((r) => r.id === receiptId);
    if (found) {
      attachReceiptToDraft(found);
      onAttachReceiptId?.(found.id);
    }
  };

  const handleReadReceiptDetails = async () => {
    const targetDataUrl = activePreviewUrl;
    if (!targetDataUrl && !rawNoteInput.trim()) {
      setScanError('Attach a receipt or paste transaction details first.');
      return;
    }
    setScanning(true);
    setScanError(null);
    setRuleBanner(null);

    try {
      const candidateText = [rawNoteInput.trim(), draft.payeeVendor, activeReceipt?.merchant]
        .filter(Boolean)
        .join(' ');
      if (window.location.hostname === 'appassets.androidplatform.net') {
        const hit = candidateText ? applyCoaRuleMatch(candidateText, accounts, coaRules) : null;
        if (hit) {
          setRuleBanner(
            `Applied local COA rule "${hit.keyword}" -> DR ${hit.debitAccountCode} / CR ${hit.creditAccountCode}`
          );
        } else {
          setScanError(
            'Running 100% offline on device: assign Debit/Credit accounts below or save a reusable COA keyword rule.'
          );
        }
        return;
      }

      const scanUrl = resolveMobileApiUrl('/api/ai/scan-document');
      if (!scanUrl) {
        throw new Error('AI scanning is not available here: apply a saved COA keyword rule or pick accounts manually.');
      }
      const res = await fetch(scanUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileDataUrl: targetDataUrl || undefined,
          rawText: rawNoteInput.trim() || undefined,
          accounts: accounts
            .filter((a) => a.status === 'active')
            .map((a) => ({
              id: a.id,
              code: a.code,
              name: a.name,
              type: a.type,
              normalBalance: a.normalBalance,
            })),
          coaRules: coaRules.map((r) => ({
            keyword: r.keyword,
            debitAccountCode: r.debitAccountCode,
            creditAccountCode: r.creditAccountCode,
            defaultMemo: r.defaultMemo,
          })),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('AI scanning is not available on this site (no scanning server reachable): apply a saved COA keyword rule or pick accounts manually.');
      }

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Document scan failed.');
      }

      const extraction = json.extraction as AiScanExtraction;
      applyAiExtraction(extraction, accounts, coaRules);
    } catch (err: unknown) {
      const candidateText = [rawNoteInput.trim(), draft.payeeVendor, activeReceipt?.merchant]
        .filter(Boolean)
        .join(' ');
      const hit = candidateText ? applyCoaRuleMatch(candidateText, accounts, coaRules) : null;
      if (hit) {
        setRuleBanner(
          `Applied vendor rule "${hit.keyword}" -> DR ${hit.debitAccountCode} / CR ${hit.creditAccountCode}`
        );
      } else {
        const message = err instanceof Error ? err.message : 'Unable to read receipt details offline.';
        setScanError(message);
      }
    } finally {
      setScanning(false);
    }
  };

  const handleSaveCurrentAsRule = async () => {
    const firstDr = draft.lines.find((l) => Number(l.debit) > 0 && l.accountId);
    const firstCr = draft.lines.find((l) => Number(l.credit) > 0 && l.accountId);
    const drAcc = accounts.find((a) => a.id === firstDr?.accountId);
    const crAcc = accounts.find((a) => a.id === firstCr?.accountId);
    const keyword =
      aiExtraction?.suggestedRuleKeyword ||
      draft.payeeVendor?.toLowerCase().trim() ||
      draft.description.split(' ')[0]?.toLowerCase().trim();

    if (!keyword || !drAcc || !crAcc) {
      setScanError('Assign both Debit and Credit accounts plus a Merchant/Payee before saving a rule.');
      return;
    }

    setSavingRule(true);
    try {
      await onSaveCoaRule({
        keyword,
        debitAccountId: drAcc.id,
        debitAccountCode: drAcc.code,
        debitAccountName: drAcc.name,
        creditAccountId: crAcc.id,
        creditAccountCode: crAcc.code,
        creditAccountName: crAcc.name,
        defaultMemo: draft.description,
      });
      setRuleBanner(`Saved auto-fill rule for "${keyword}".`);
    } finally {
      setSavingRule(false);
    }
  };

  // Group indices cleanly into Debits and Credits while keeping original line indices for updates
  const debitIndices: number[] = [];
  const creditIndices: number[] = [];
  draft.lines.forEach((line, idx) => {
    if (Number(line.credit) > 0 && Number(line.debit) === 0) {
      creditIndices.push(idx);
    } else if (Number(line.debit) > 0) {
      debitIndices.push(idx);
    } else if (idx === 0) {
      debitIndices.push(idx);
    } else {
      creditIndices.push(idx);
    }
  });

  // LEFT COLUMN: Receipt Preview + Transaction Context + Attached Documents
  const leftContextColumn = (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDropZoneHot(true);
      }}
      onDragLeave={() => setDropZoneHot(false)}
      onDrop={handleDropReceipt}
      className={`neo-card p-5 space-y-4 transition-all ${
        dropZoneHot ? 'ring-2 ring-brand-500 bg-brand-500/5' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Transaction context &amp; receipts
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Keep your supporting receipt visible beside the debit and credit lines.
          </p>
        </div>
        {draft.status === 'draft' && (
          <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 shrink-0">
            Draft
          </span>
        )}
      </div>

      {/* Transaction Context Summary */}
      <div className="neo-inset p-3.5 space-y-2 text-xs">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">Vendor / Description</span>
          <span className="font-semibold text-slate-900 dark:text-white text-right truncate max-w-[60%]">
            {draft.payeeVendor || draft.description || 'Not specified yet'}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">Amount</span>
          <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
            {formatMoney(contextAmount, currency)}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-slate-500 dark:text-slate-400">Selected category</span>
          <span className="font-medium text-slate-800 dark:text-slate-200 text-right truncate max-w-[60%]">
            {selectedCategory ? `${selectedCategory.code} · ${selectedCategory.name}` : 'Assigned per line'}
          </span>
        </div>
      </div>

      {/* Receipt Preview Area */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Receipt preview ({attachedReceipts.length + (draft.attachmentUrl && attachedReceipts.length === 0 ? 1 : 0)})
          </span>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => void handleFileSelected(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="neo-btn px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Upload className="w-3 h-3 text-brand-600" />
              <span>Upload</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCamera(true)}
              className="neo-btn px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Camera className="w-3 h-3 text-brand-600" />
              <span>Camera</span>
            </button>
          </div>
        </div>

        {activePreviewUrl ? (
          <div className="neo-inset p-3 space-y-2.5">
            <div
              onClick={() => setShowAttachmentModal(true)}
              className="cursor-zoom-in rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2 flex items-center justify-center max-h-64 overflow-hidden"
            >
              <img
                src={activePreviewUrl}
                alt={activePreviewName}
                className="max-h-56 w-auto object-contain rounded-lg"
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                <span className="truncate">{activePreviewName}</span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAttachmentModal(true)}
                  className="text-xs font-semibold text-brand-600 dark:text-brand-400 inline-flex items-center gap-1 hover:underline"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Zoom</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeReceipt) {
                      updateField(
                        'receiptIds',
                        (draft.receiptIds || []).filter((id) => id !== activeReceipt.id)
                      );
                      setActiveReceiptIdx(0);
                    } else {
                      updateField('attachmentUrl', null);
                      updateField('attachmentName', null);
                    }
                  }}
                  className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                >
                  Detach
                </button>
              </div>
            </div>

            {attachedReceipts.length > 1 && (
              <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-200/70 dark:border-slate-800">
                {attachedReceipts.map((r, idx) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setActiveReceiptIdx(idx)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-lg ${
                      idx === activeReceiptIdx
                        ? 'bg-brand-600 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {r.merchant || `Receipt ${idx + 1}`}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="neo-inset p-6 text-center space-y-2 border border-dashed border-slate-300 dark:border-slate-700">
            <Paperclip className="w-5 h-5 mx-auto text-slate-400" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              No receipt attached to this entry
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Drag a receipt from the Receipt Tray or choose one below.
            </p>
          </div>
        )}

        {/* Quick pick from Receipt Tray */}
        {receipts.length > 0 && (
          <select
            value=""
            onChange={(e) => {
              const found = receipts.find((r) => r.id === e.target.value);
              if (found) {
                attachReceiptToDraft(found);
                onAttachReceiptId?.(found.id);
              }
            }}
            aria-label="Attach an existing receipt from the Receipt Tray"
            className="w-full min-h-[38px] neo-inset px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="">Attach a receipt from Receipt Tray…</option>
            {receipts
              .filter((r) => !(draft.receiptIds || []).includes(r.id))
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.merchant || r.fileName} {r.amount > 0 ? `(${formatMoney(r.amount, currency)})` : ''}
                </option>
              ))}
          </select>
        )}
      </div>

      {/* Optional Receipt Auto-Read Helper */}
      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
        <textarea
          rows={2}
          value={rawNoteInput}
          onChange={(e) => setRawNoteInput(e.target.value)}
          placeholder="Optional memo or statement text to pre-fill lines…"
          className="w-full neo-inset p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none resize-none"
        />
        <button
          type="button"
          onClick={() => void handleReadReceiptDetails()}
          disabled={scanning}
          className="neo-btn min-h-[38px] w-full py-2 px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
        >
          {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanLine className="w-3.5 h-3.5 text-brand-600" />}
          <span>{scanning ? 'Reading details…' : 'Pre-fill from receipt or note'}</span>
        </button>

        {scanError && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{scanError}</span>
          </div>
        )}

        {ruleBanner && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
            {ruleBanner}
          </div>
        )}

        {aiExtraction && (
          <div className="neo-inset p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {aiExtraction.vendorName}
              </span>
              <span className="font-mono font-bold tabular-nums text-brand-600">
                {formatMoney(aiExtraction.totalAmount, currency)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {aiExtraction.reasoning}
            </p>
          </div>
        )}
      </div>
    </div>
  );

  const renderLineRow = (index: number, side: 'debit' | 'credit') => {
    const line = draft.lines[index];
    if (!line) return null;
    return (
      <div
        key={index}
        className="py-2.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
      >
        <div className="md:col-span-5">
          <CleanAccountPicker
            value={line.accountId}
            accounts={accounts}
            onChange={(accId) => updateLine(index, { accountId: accId }, accounts)}
          />
        </div>
        <div className="md:col-span-4">
          <input
            type="text"
            value={line.lineDescription}
            onChange={(e) => updateLine(index, { lineDescription: e.target.value })}
            placeholder="Line memo…"
            className="w-full min-h-[40px] neo-inset rounded-xl px-2.5 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
          />
        </div>
        <div className="md:col-span-3 flex items-center gap-1.5">
          <input
            type="number"
            inputMode="decimal"
            enterKeyHint="next"
            step="0.01"
            min="0"
            aria-label={`${side === 'debit' ? 'Debit' : 'Credit'} amount line ${index + 1}`}
            placeholder="0.00"
            value={
              side === 'debit'
                ? line.debit > 0
                  ? line.debit
                  : ''
                : line.credit > 0
                ? line.credit
                : ''
            }
            onChange={(e) => {
              const num = parseFloat(e.target.value) || 0;
              updateLine(
                index,
                side === 'debit' ? { debit: num, credit: 0 } : { credit: num, debit: 0 }
              );
            }}
            className={`w-full min-h-[40px] text-right font-mono font-bold tabular-nums rounded-xl px-2.5 py-2 text-xs border focus:outline-none ${
              side === 'debit'
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800'
                : 'bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800'
            }`}
          />
          {draft.lines.length > 2 && (
            <button
              type="button"
              onClick={() => removeLine(index)}
              className="min-h-[40px] min-w-[34px] inline-flex items-center justify-center p-1 text-slate-400 hover:text-rose-600 shrink-0"
              title="Remove line"
              aria-label="Remove line"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  // RIGHT COLUMN: Date, Description, Grouped Debit/Credit Lines, Balance Bar, Save Draft & Post Entry
  const rightEntryColumn = (
    <div className={compactSplit ? 'neo-card p-5 space-y-5' : 'neo-card p-5 sm:p-6 space-y-5'}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
        <div>
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            Journal entry · {draft.entryNumber}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Save incomplete work as a draft anytime, or balance debits and credits to post.
          </p>
        </div>

        <select
          aria-label="Apply Quick Preset Template"
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) {
              applyTemplate(e.target.value, accounts);
              e.target.value = '';
            }
          }}
          className="neo-inset px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none w-fit"
        >
          <option value="" disabled>
            Quick presets…
          </option>
          {ACCOUNTING_TEMPLATES.map((tpl) => (
            <option key={tpl.id} value={tpl.id}>
              {tpl.name}
            </option>
          ))}
        </select>
      </div>

      {/* Essential Fields: Date + Description */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-4">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
            Date
          </label>
          <input
            type="date"
            value={draft.entryDate}
            onChange={(e) => updateField('entryDate', e.target.value)}
            className="w-full min-h-[42px] neo-inset px-3 py-2 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none"
          />
        </div>

        <div className="sm:col-span-8">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
            Description
          </label>
          <input
            type="text"
            value={draft.description}
            onChange={(e) => updateField('description', e.target.value)}
            placeholder="Describe this entry clearly…"
            className="w-full min-h-[42px] neo-inset px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
      </div>

      {/* Grouped Debit Lines */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
            Debits ({debitIndices.length})
          </span>
          <button
            type="button"
            onClick={() => addLine(false)}
            className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add debit line</span>
          </button>
        </div>
        <div className="neo-inset px-3.5 divide-y divide-slate-200/70 dark:divide-slate-800">
          {debitIndices.map((idx) => renderLineRow(idx, 'debit'))}
        </div>
      </div>

      {/* Grouped Credit Lines */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-blue-700 dark:text-blue-400">
            Credits ({creditIndices.length})
          </span>
          <button
            type="button"
            onClick={() => addLine(true)}
            className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add credit line</span>
          </button>
        </div>
        <div className="neo-inset px-3.5 divide-y divide-slate-200/70 dark:divide-slate-800">
          {creditIndices.map((idx) => renderLineRow(idx, 'credit'))}
        </div>
      </div>

      {/* Progressive Disclosure for Reference, Payee, Cycle Nature, Recurring, & Rules */}
      <div>
        <button
          type="button"
          onClick={() => setShowAdvancedTools((v) => !v)}
          className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-brand-600 inline-flex items-center gap-1.5"
        >
          {showAdvancedTools ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
          <span>More options (Payee, Reference #, Adjusting nature, Recurring, Rules)</span>
        </button>

        {showAdvancedTools && (
          <div className="mt-3 space-y-3 pt-3 border-t border-slate-200/70 dark:border-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Payee / Customer
                </label>
                <input
                  type="text"
                  value={draft.payeeVendor || ''}
                  onChange={(e) => updateField('payeeVendor', e.target.value)}
                  onBlur={() => {
                    if (draft.payeeVendor) {
                      applyCoaRuleMatch(draft.payeeVendor, accounts, coaRules);
                    }
                  }}
                  placeholder="Merchant or customer"
                  className="w-full neo-inset px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Reference / Invoice #
                </label>
                <input
                  type="text"
                  value={draft.referenceNumber}
                  onChange={(e) => updateField('referenceNumber', e.target.value)}
                  placeholder="INV-1042"
                  className="w-full neo-inset px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Entry nature
                </label>
                <select
                  value={draft.entryNature || 'operating'}
                  onChange={(e) => updateField('entryNature', e.target.value as EntryNature)}
                  className="w-full neo-inset px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none"
                >
                  <option value="operating">Operating</option>
                  <option value="adjusting">Adjusting</option>
                  <option value="closing">Closing</option>
                  <option value="reversing">Reversing</option>
                </select>
              </div>
            </div>

            <div className="neo-inset p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.isRecurring)}
                    onChange={(e) => updateField('isRecurring', e.target.checked)}
                    className="rounded text-brand-600"
                  />
                  <Repeat className="w-3.5 h-3.5 text-brand-600" />
                  <span>Recurring</span>
                </label>

                {draft.isRecurring && (
                  <select
                    value={draft.recurringFrequency || 'monthly'}
                    onChange={(e) =>
                      updateField(
                        'recurringFrequency',
                        e.target.value as 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually'
                      )
                    }
                    className="bg-white dark:bg-slate-900 rounded-lg px-2 py-1 text-xs border border-slate-200 dark:border-slate-700"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="biweekly">Bi-weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="annually">Annually</option>
                  </select>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleSaveCurrentAsRule()}
                disabled={savingRule}
                className="neo-btn px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <BookmarkPlus className="w-3.5 h-3.5 text-brand-600" />
                <span>Save vendor rule ({coaRules.length})</span>
              </button>
            </div>

            {coaRules.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {coaRules.slice(0, 6).map((rule) => (
                  <div
                    key={rule.id}
                    className="neo-inset px-2.5 py-1 text-[11px] inline-flex items-center gap-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => applyCoaRuleMatch(rule.keyword, accounts, coaRules)}
                      className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                    >
                      {rule.keyword} ({rule.debitAccountCode}/{rule.creditAccountCode})
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteCoaRule(rule.id)}
                      aria-label={`Remove rule ${rule.keyword}`}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {postError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{postError}</span>
        </div>
      )}

      {/* Live Balance Status & Primary/Secondary Actions */}
      <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          {isBalanced ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Balanced</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
              <Scale className="w-4 h-4 shrink-0" />
              <span>
                Difference: {difference > 0 ? formatMoney(difference, currency) : 'Enter amounts'}
              </span>
            </span>
          )}
          <span className="text-slate-400">·</span>
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
            DR {formatMoney(totalDebit, currency)} / CR {formatMoney(totalCredit, currency)}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isBalanced && difference > 0 && (
            <button
              type="button"
              onClick={autoBalanceDraft}
              className="neo-btn min-h-[40px] px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap"
            >
              Auto-balance
            </button>
          )}

          <button
            type="button"
            onClick={onSwitchToPhysical}
            title="Inspect in Physical Book"
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-brand-600 inline-flex items-center gap-1 px-2 py-2 whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Physical Book</span>
          </button>

          {onSaveDraft && (
            <button
              type="button"
              onClick={() => void onSaveDraft()}
              disabled={isSavingDraft || isPosting}
              className="neo-btn min-h-[42px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {isSavingDraft ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Save draft</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onPostDraft()}
            disabled={isPosting || isSavingDraft || !isBalanced}
            className="neo-btn-primary min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
          >
            {isPosting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{draft.id && draft.status === 'posted' ? 'Update entry' : 'Post entry'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {compactSplit ? (
        <div className="space-y-5">
          {leftContextColumn}
          {rightEntryColumn}
        </div>
      ) : (
        <ResponsiveDualPane
          breakpoint="lg"
          defaultMobileTab="right"
          allowStackToggle
          leftPane={{
            label: 'Receipt Preview & Context',
            shortLabel: 'Receipt',
            badge: attachedReceipts.length > 0 ? attachedReceipts.length : undefined,
            icon: <Paperclip className="w-3.5 h-3.5" />,
            spanClass: 'lg:col-span-5',
            content: leftContextColumn,
          }}
          rightPane={{
            label: `Journal Entry (${draft.entryNumber})`,
            shortLabel: 'Entry',
            badge: draft.lines.length,
            icon: <FileText className="w-3.5 h-3.5" />,
            spanClass: 'lg:col-span-7',
            content: rightEntryColumn,
          }}
        />
      )}

      <ReceiptCameraCaptureModal
        isOpen={showCamera}
        onClose={() => setShowCamera(false)}
        onCapture={async (dataUrl, fileName) => {
          if (onUploadInlineReceipt) {
            const created = await onUploadInlineReceipt({
              fileName,
              mimeType: 'image/jpeg',
              previewDataUrl: dataUrl,
              merchant: fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ') || 'Captured Receipt',
              description: 'Camera receipt photo',
              receiptDate: todayLocalISO(),
              amount: 0,
            });
            attachReceiptToDraft(created);
            onAttachReceiptId?.(created.id);
          } else {
            updateField('attachmentUrl', dataUrl);
            updateField('attachmentName', fileName);
          }
        }}
      />

      <Modal
        isOpen={Boolean(showAttachmentModal && activePreviewUrl)}
        onClose={() => setShowAttachmentModal(false)}
        titleId="deep-dive-receipt-preview-title"
        zIndexClass="z-popover"
        backdropClassName="bg-black/80"
        panelClassName="w-full max-w-2xl"
      >
        {activePreviewUrl && (
          <div className="neo-card w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 id="deep-dive-receipt-preview-title" className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {activePreviewName}
              </h4>
              <button
                type="button"
                onClick={() => setShowAttachmentModal(false)}
                aria-label="Close receipt preview"
                className="neo-btn p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto flex justify-center bg-slate-100 dark:bg-slate-900 rounded-2xl p-3">
              <img
                src={activePreviewUrl}
                alt={activePreviewName}
                className="max-h-[65vh] object-contain rounded-lg"
              />
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};

export const JournalEntryWorkspace = DeepDiveJournalMode;
