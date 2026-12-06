import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Paperclip,
  Upload,
  TrendingUp,
  TrendingDown,
  ArrowLeftRight,
  Check,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { Account } from '../../types/account';
import { TransactionType } from '../../types/journal';
import { BookReceipt } from '../../types/receipt';
import { prepareReceiptFile } from '../../services/receiptService';
import { Modal } from '../common/Modal';
import { todayLocalISO } from '../../utils/dates';

export interface NewTransactionFormResult {
  entryDate: string;
  description: string;
  amount: number;
  transactionType: TransactionType;
  categoryAccountId: string;
  paymentAccountId?: string;
  payeeVendor?: string;
  receiptIds: string[];
}

interface NewTransactionModalProps {
  isOpen: boolean;
  accounts: Account[];
  receipts: BookReceipt[];
  initialReceipts?: BookReceipt[];
  onClose: () => void;
  onUploadInlineReceipt: (prepared: {
    fileName: string;
    mimeType: string;
    previewDataUrl: string;
    merchant: string;
    description: string;
    receiptDate: string;
    amount: number;
  }) => Promise<BookReceipt>;
  onSaveDraft: (data: NewTransactionFormResult) => Promise<void>;
  onContinueToJournalEntry: (data: NewTransactionFormResult) => void;
}

export const NewTransactionModal: React.FC<NewTransactionModalProps> = ({
  isOpen,
  accounts,
  receipts,
  initialReceipts = [],
  onClose,
  onUploadInlineReceipt,
  onSaveDraft,
  onContinueToJournalEntry,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.status === 'active')
        .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })),
    [accounts]
  );

  const [entryDate, setEntryDate] = useState(() => todayLocalISO());
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [transactionType, setTransactionType] = useState<TransactionType>('money_out');
  const [categoryAccountId, setCategoryAccountId] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [payeeVendor, setPayeeVendor] = useState('');
  const [selectedReceiptIds, setSelectedReceiptIds] = useState<string[]>([]);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const primaryReceipt = initialReceipts[0];
    setEntryDate(primaryReceipt?.receiptDate || todayLocalISO());
    setDescription(
      primaryReceipt
        ? primaryReceipt.description || primaryReceipt.merchant
        : ''
    );
    setAmountInput(
      primaryReceipt && primaryReceipt.amount > 0
        ? String(primaryReceipt.amount)
        : ''
    );
    setPayeeVendor(primaryReceipt?.merchant || '');
    setTransactionType('money_out');
    setSelectedReceiptIds(initialReceipts.map((r) => r.id));
    setError(null);

    const defaultCash =
      activeAccounts.find((a) => a.code === '1010') ||
      activeAccounts.find((a) => a.type === 'asset');
    setPaymentAccountId(defaultCash?.id || '');

    const defaultExpense =
      activeAccounts.find((a) => a.type === 'expense') || activeAccounts[0];
    setCategoryAccountId(defaultExpense?.id || '');
  }, [isOpen, initialReceipts, activeAccounts]);

  const suggestedCategories = useMemo(() => {
    if (transactionType === 'money_in') {
      const inc = activeAccounts.filter((a) => a.type === 'income' || a.type === 'equity' || a.type === 'liability');
      return inc.length > 0 ? inc : activeAccounts;
    }
    if (transactionType === 'money_out') {
      const exp = activeAccounts.filter((a) => a.type === 'expense' || a.type === 'liability' || a.type === 'asset');
      return exp.length > 0 ? exp : activeAccounts;
    }
    const assets = activeAccounts.filter((a) => a.type === 'asset' || a.type === 'liability');
    return assets.length > 0 ? assets : activeAccounts;
  }, [activeAccounts, transactionType]);

  const handleTypeChange = (nextType: TransactionType) => {
    setTransactionType(nextType);
    const list =
      nextType === 'money_in'
        ? activeAccounts.filter((a) => a.type === 'income')
        : nextType === 'money_out'
        ? activeAccounts.filter((a) => a.type === 'expense')
        : activeAccounts.filter((a) => a.type === 'asset' && a.id !== paymentAccountId);
    if (list[0]) {
      setCategoryAccountId(list[0].id);
    }
  };

  const parsedAmount = Math.max(0, parseFloat(amountInput) || 0);

  const buildPayload = (): NewTransactionFormResult => ({
    entryDate: entryDate || todayLocalISO(),
    description: description.trim() || payeeVendor.trim() || 'Untitled Transaction',
    amount: parsedAmount,
    transactionType,
    categoryAccountId,
    paymentAccountId: paymentAccountId || undefined,
    payeeVendor: payeeVendor.trim() || undefined,
    receiptIds: selectedReceiptIds,
  });

  const handleInlineUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    setError(null);
    try {
      const prepared = await prepareReceiptFile(file);
      const created = await onUploadInlineReceipt(prepared);
      setSelectedReceiptIds((prev) => [...prev, created.id]);
      if (!description.trim()) setDescription(created.description || created.merchant);
      if (!payeeVendor.trim()) setPayeeVendor(created.merchant);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn't attach that receipt. Upload a JPG, PNG, or PDF under 10 MB."
      );
    } finally {
      setUploadingReceipt(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveAsDraft = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSaveDraft(buildPayload());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save draft.');
    } finally {
      setSaving(false);
    }
  };

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() && !payeeVendor.trim()) {
      setError('Enter a short description so you can identify this transaction later.');
      return;
    }
    onContinueToJournalEntry(buildPayload());
    onClose();
  };

  const typeChoices: Array<{
    id: TransactionType;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'money_out', label: 'Debit', Icon: TrendingUp },
    { id: 'money_in', label: 'Credit', Icon: TrendingDown },
    { id: 'transfer', label: 'Transfer', Icon: ArrowLeftRight },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      titleId="new-transaction-title"
      backdropClassName="bg-slate-950/60"
      panelClassName="w-full max-w-xl"
    >
      <div className="neo-card w-full max-h-[92vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="new-transaction-title"
              className="text-lg font-display font-bold text-slate-900 dark:text-white"
            >
              New transaction
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Enter the basics in plain language. You can fine-tune lines in the Journal Entry view next.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close New transaction modal"
            className="neo-btn p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleContinue} className="space-y-4">
          {/* Type segmented choice */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              Type
            </span>
            <div className="neo-inset p-1 grid grid-cols-3 gap-1">
              {typeChoices.map(({ id, label, Icon }) => {
                const active = transactionType === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleTypeChange(id)}
                    className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      active
                        ? 'neo-btn-primary text-white'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date + Amount */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="tx-date"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
              >
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full min-h-[44px] neo-inset px-3 py-2 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="tx-amount"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
              >
                Amount
              </label>
              <input
                id="tx-amount"
                type="number"
                inputMode="decimal"
                enterKeyHint="next"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full min-h-[44px] neo-inset px-3 py-2 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="tx-description"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
            >
              Description
            </label>
            <input
              id="tx-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Office paper & toner from Staples"
              className="w-full min-h-[42px] neo-inset px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          {/* Account or category */}
          <div>
            <label
              htmlFor="tx-category"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
            >
              {transactionType === 'transfer'
                ? 'To account'
                : transactionType === 'money_out'
                ? 'Debit account'
                : 'Credit account'}
            </label>
            <select
              id="tx-category"
              value={categoryAccountId}
              onChange={(e) => setCategoryAccountId(e.target.value)}
              className="w-full min-h-[42px] neo-inset px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none"
            >
              <option value="">Choose an account or category…</option>
              {suggestedCategories.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.code} · {acc.name}
                </option>
              ))}
            </select>
          </div>

          {/* Progressive disclosure: optional payment account & payee */}
          <div>
            <button
              type="button"
              onClick={() => setShowMoreOptions((v) => !v)}
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              {showMoreOptions
                ? 'Hide payment account & payee'
                : '+ Add payment account or merchant name'}
            </button>

            {showMoreOptions && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200/70 dark:border-slate-800">
                <div>
                  <label
                    htmlFor="tx-payment-acc"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    {transactionType === 'transfer'
                      ? 'From account'
                      : transactionType === 'money_out'
                      ? 'Credit account (Paid via / Bank)'
                      : 'Debit account (Deposited to / Bank)'}
                  </label>
                  <select
                    id="tx-payment-acc"
                    value={paymentAccountId}
                    onChange={(e) => setPaymentAccountId(e.target.value)}
                    className="w-full min-h-[40px] neo-inset px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="">Default Cash / Checking</option>
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.code} · {acc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tx-payee"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    Merchant / Customer
                  </label>
                  <input
                    id="tx-payee"
                    type="text"
                    value={payeeVendor}
                    onChange={(e) => setPayeeVendor(e.target.value)}
                    placeholder="e.g., Staples, Acme Client"
                    className="w-full min-h-[40px] neo-inset px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Attach receipt section */}
          <div className="neo-inset p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-brand-600" />
                <span>Attach receipt (optional)</span>
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleInlineUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingReceipt}
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                {uploadingReceipt ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>Upload receipt</span>
              </button>
            </div>

            {receipts.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                No receipts in this book yet. You can create this transaction now and attach a receipt later.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                {receipts.map((r) => {
                  const chosen = selectedReceiptIds.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        setSelectedReceiptIds((prev) =>
                          prev.includes(r.id)
                            ? prev.filter((id) => id !== r.id)
                            : [...prev, r.id]
                        )
                      }
                      className={`px-2.5 py-1.5 text-[11px] font-medium inline-flex items-center gap-1.5 rounded-lg border transition-colors ${
                        chosen
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {chosen && <Check className="w-3 h-3 shrink-0" />}
                      <span className="truncate max-w-[160px]">{r.merchant || r.fileName}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Actions: Clear Secondary + One Primary */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white px-2 py-2"
            >
              Cancel
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSaveAsDraft()}
                disabled={saving}
                className="neo-btn min-h-[42px] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save draft</span>
              </button>

              <button
                type="submit"
                disabled={saving}
                className="neo-btn-primary min-h-[42px] px-5 py-2 text-xs font-semibold whitespace-nowrap"
              >
                Continue to journal entry
              </button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
};
