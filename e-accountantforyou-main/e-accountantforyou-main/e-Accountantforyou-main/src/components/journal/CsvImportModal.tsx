import React, { useState, useRef } from 'react';
import {
  X,
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  Loader2,
  Check,
} from 'lucide-react';
import { Account } from '../../types/account';
import { JournalLine } from '../../types/journal';
import { Modal } from '../common/Modal';
import { formatMoney, toCents, fromCents, usePreferredCurrency } from '../../utils/money';
import { todayLocalISO } from '../../utils/dates';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  currency?: string;
  onImport: (entries: Array<{
    entryDate: string;
    referenceNumber?: string;
    description: string;
    notes?: string;
    lines: Omit<JournalLine, 'id'>[];
  }>) => Promise<void>;
}

interface ParsedRow {
  entryNumber: string;
  date: string;
  reference: string;
  description: string;
  accountCode: string;
  accountName: string;
  memo: string;
  debit: number;
  credit: number;
  rawLineNumber: number;
}

interface GroupedEntry {
  entryNumber: string;
  entryDate: string;
  referenceNumber: string;
  description: string;
  lines: Array<{
    accountId: string;
    accountCode: string;
    accountName: string;
    accountType: any;
    accountRef?: string;
    debit: number;
    credit: number;
    lineDescription: string;
    orderIndex: number;
    isValidAccount: boolean;
  }>;
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
  errors: string[];
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  accounts,
  currency,
  onImport,
}) => {
  const [preferredCurrency] = usePreferredCurrency();
  const activeCurrency = currency || preferredCurrency;
  const [file, setFile] = useState<File | null>(null);
  const [parsedEntries, setParsedEntries] = useState<GroupedEntry[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<{ total: number; valid: number; invalid: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const downloadSampleTemplate = () => {
    const headers = 'EntryNumber,Date,Reference,Description,AccountCode,AccountName,LineMemo,Debit,Credit\n';
    const sampleRows = [
      'JE-2026-0091,2026-11-05,INV-101,Office Computer Equipment,1500,Office Equipment,MacBook Pro purchase,2400.00,0.00',
      'JE-2026-0091,2026-11-05,INV-101,Office Computer Equipment,1000,Operating Cash,Disbursement via wire,0.00,2400.00',
      'JE-2026-0092,2026-11-06,BILL-402,Monthly Office Rent,5200,Rent Expense,Commercial space lease,1850.00,0.00',
      'JE-2026-0092,2026-11-06,BILL-402,Monthly Office Rent,1000,Operating Cash,Bank transfer,0.00,1850.00',
    ].join('\n');

    const blob = new Blob([headers + sampleRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'journal_import_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const parseCsvText = (text: string) => {
    const rawLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (rawLines.length < 2) {
      throw new Error('CSV file is empty or missing data rows.');
    }

    const headerParts = rawLines[0].split(',').map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
    
    // Find column indexes
    const idxEntryNumber = headerParts.findIndex((h) => h.includes('entry') || h.includes('num'));
    const idxDate = headerParts.findIndex((h) => h.includes('date'));
    const idxRef = headerParts.findIndex((h) => h.includes('ref'));
    const idxDesc = headerParts.findIndex((h) => h.includes('desc'));
    const idxCode = headerParts.findIndex((h) => h.includes('code') || h.includes('acc'));
    const idxName = headerParts.findIndex((h) => h.includes('name'));
    const idxMemo = headerParts.findIndex((h) => h.includes('memo') || h.includes('line'));
    const idxDebit = headerParts.findIndex((h) => h.includes('debit') || h === 'dr');
    const idxCredit = headerParts.findIndex((h) => h.includes('credit') || h === 'cr');

    const rows: ParsedRow[] = [];

    for (let i = 1; i < rawLines.length; i++) {
      const line = rawLines[i];
      // Regex CSV splitter handling commas inside quotes
      const cells = line.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map((c) => c.replace(/^"|"$/g, '').trim());
      if (cells.length < 2) continue;

      const entryNumber = idxEntryNumber !== -1 ? cells[idxEntryNumber] || '' : '';
      const date = idxDate !== -1 ? cells[idxDate] || '' : '';
      const reference = idxRef !== -1 ? cells[idxRef] || '' : '';
      const description = idxDesc !== -1 ? cells[idxDesc] || '' : 'Imported Entry';
      const accountCode = idxCode !== -1 ? cells[idxCode] || '' : '';
      const accountName = idxName !== -1 ? cells[idxName] || '' : '';
      const memo = idxMemo !== -1 ? cells[idxMemo] || '' : '';
      const debit = idxDebit !== -1 ? parseFloat(cells[idxDebit]?.replace(/[$,]/g, '')) || 0 : 0;
      const credit = idxCredit !== -1 ? parseFloat(cells[idxCredit]?.replace(/[$,]/g, '')) || 0 : 0;

      rows.push({
        entryNumber: entryNumber || `TEMP-${date || i}`,
        date: date || todayLocalISO(),
        reference,
        description,
        accountCode,
        accountName,
        memo,
        debit,
        credit,
        rawLineNumber: i + 1,
      });
    }

    // Group rows by EntryNumber (or Date + Description if EntryNumber repeats/empty)
    const groups = new Map<string, ParsedRow[]>();
    for (const r of rows) {
      const key = r.entryNumber || `${r.date}_${r.description}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(r);
    }

    const groupedEntries: GroupedEntry[] = [];

    groups.forEach((groupRows, key) => {
      const first = groupRows[0];
      const errors: string[] = [];

      let totalDebit = 0;
      let totalCredit = 0;

      const lines = groupRows.map((r, orderIdx) => {
        totalDebit += r.debit;
        totalCredit += r.credit;

        // Account matching: 1. Code match, 2. Name match
        const matched = accounts.find(
          (a) =>
            (r.accountCode && a.code.toLowerCase() === r.accountCode.toLowerCase()) ||
            (r.accountName && a.name.toLowerCase() === r.accountName.toLowerCase())
        );

        const isValidAccount = !!matched;
        if (!isValidAccount) {
          errors.push(`Row ${r.rawLineNumber}: Account "${r.accountCode || r.accountName}" not found in Chart of Accounts.`);
        }
        if (r.debit === 0 && r.credit === 0) {
          errors.push(`Row ${r.rawLineNumber}: Line must have either debit or credit amount.`);
        }

        return {
          accountId: matched?.id || '',
          accountCode: matched?.code || r.accountCode || 'UNKNOWN',
          accountName: matched?.name || r.accountName || 'Unknown Account',
          accountType: matched?.type || 'expense',
          accountRef: r.reference || (matched ? `J${matched.code.slice(-3)}` : undefined),
          debit: r.debit,
          credit: r.credit,
          lineDescription: r.memo || r.description,
          orderIndex: orderIdx,
          isValidAccount,
        };
      });

      const diffCents = Math.abs(toCents(totalDebit) - toCents(totalCredit));
      const isBalanced = diffCents === 0 && toCents(totalDebit) > 0;
      const diff = fromCents(diffCents);
      if (!isBalanced) {
        errors.push(`Entry is not balanced: DR ${formatMoney(totalDebit, activeCurrency)} ≠ CR ${formatMoney(totalCredit, activeCurrency)} (Diff: ${formatMoney(diff, activeCurrency)}).`);
      }
      if (lines.length < 2) {
        errors.push('Journal entry must have at least 2 lines.');
      }

      groupedEntries.push({
        entryNumber: key.startsWith('TEMP-') ? '' : key,
        entryDate: first.date,
        referenceNumber: first.reference,
        description: first.description,
        lines,
        totalDebit: fromCents(toCents(totalDebit)),
        totalCredit: fromCents(toCents(totalCredit)),
        isBalanced,
        errors,
      });
    });

    setParsedEntries(groupedEntries);
    const validCount = groupedEntries.filter((e) => e.errors.length === 0).length;
    setImportSummary({
      total: groupedEntries.length,
      valid: validCount,
      invalid: groupedEntries.length - validCount,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setParseError(null);
    setIsProcessing(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        parseCsvText(text);
      } catch (err: unknown) {
        setParseError(err instanceof Error ? err.message : 'Failed to parse CSV file.');
      } finally {
        setIsProcessing(false);
      }
    };
    reader.readAsText(f);
  };

  const handleCommitImport = async () => {
    const validOnes = parsedEntries.filter((e) => e.errors.length === 0);
    if (validOnes.length === 0) return;

    setIsImporting(true);
    setParseError(null);
    try {
      const payload = validOnes.map((e) => ({
        entryDate: e.entryDate,
        referenceNumber: e.referenceNumber || undefined,
        description: e.description,
        notes: `Imported via CSV batch on ${todayLocalISO()}.`,
        currency: activeCurrency,
        lines: e.lines.map((l) => ({
          accountId: l.accountId,
          accountCode: l.accountCode,
          accountName: l.accountName,
          accountType: l.accountType,
          accountRef: l.accountRef,
          debit: l.debit,
          credit: l.credit,
          lineDescription: l.lineDescription,
          orderIndex: l.orderIndex,
        })),
      }));

      await onImport(payload);
      onClose();
    } catch (err: unknown) {
      setParseError(err instanceof Error ? err.message : 'Failed to import journal entries.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      titleId="csv-import-modal-title"
      backdropClassName="bg-black/80 backdrop-blur-md"
      panelClassName="w-full max-w-4xl"
    >
      <div className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Header */}
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div>
              <h2 id="csv-import-modal-title" className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Batch CSV Journal Import
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload and validate multi-line journal transactions against your Chart of Accounts
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={downloadSampleTemplate}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all border border-slate-200 dark:border-slate-700"
            >
              <Download className="w-3.5 h-3.5 text-brand-600" />
              <span>Sample Template</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close CSV import modal"
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 scrollbar-thin">
          {parseError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-semibold">
              {parseError}
            </div>
          )}
          {/* File Upload Zone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-brand-500 dark:hover:border-brand-500 rounded-3xl p-8 text-center cursor-pointer transition-colors bg-slate-50/50 dark:bg-slate-800/30 group"
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".csv,text/csv"
              className="hidden"
            />
            <div className="w-12 h-12 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {isProcessing ? 'Parsing and validating CSV entries...' : file ? file.name : 'Click or drag a CSV file here to upload'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Supports standard double-entry formats with account codes or account names
            </p>
          </div>

          {/* Validation Summary Strip */}
          {importSummary && (
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Total Entries</span>
                <p className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1">
                  {importSummary.total}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-center">
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">Ready to Import</span>
                <p className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-300 mt-1">
                  {importSummary.valid}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-center">
                <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase">Requires Fixes</span>
                <p className="text-xl font-bold font-mono text-rose-700 dark:text-rose-300 mt-1">
                  {importSummary.invalid}
                </p>
              </div>
            </div>
          )}

          {/* Parsed Entries List */}
          {parsedEntries.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Validation Preview ({parsedEntries.length} entries parsed)
              </h3>

              <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                {parsedEntries.map((entry, idx) => {
                  const isValid = entry.errors.length === 0;
                  return (
                    <div
                      key={idx}
                      className={`p-4 rounded-2xl border transition-all ${
                        isValid
                          ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm'
                          : 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center space-x-2">
                          {isValid ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                          )}
                          <span className="font-mono font-bold text-xs text-brand-600 dark:text-brand-400">
                            {entry.entryNumber || `Entry #${idx + 1}`}
                          </span>
                          <span className="text-xs text-slate-400">{entry.entryDate}</span>
                          <span className="font-semibold text-xs text-slate-800 dark:text-slate-200 truncate max-w-xs">
                            {entry.description}
                          </span>
                        </div>

                        <div className="flex items-center space-x-3 text-xs font-mono">
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                            DR {formatMoney(entry.totalDebit, activeCurrency)}
                          </span>
                          <span className="text-blue-600 dark:text-blue-400 font-bold">
                            CR {formatMoney(entry.totalCredit, activeCurrency)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              isValid
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            }`}
                          >
                            {isValid ? 'Valid' : 'Errors'}
                          </span>
                        </div>
                      </div>

                      {/* Error Messages */}
                      {entry.errors.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-rose-100/70 dark:bg-rose-950/60 text-xs text-rose-800 dark:text-rose-300 space-y-1 my-2">
                          {entry.errors.map((err, eIdx) => (
                            <div key={eIdx} className="flex items-center space-x-1.5">
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{err}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Line Items Mini Table */}
                      <div className="overflow-x-auto text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800">
                        <table className="w-full text-left">
                          <thead>
                            <tr className="text-slate-400">
                              <th className="py-1">Account</th>
                              <th className="py-1">Memo</th>
                              <th className="py-1 text-right">Debit</th>
                              <th className="py-1 text-right">Credit</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 font-mono">
                            {entry.lines.map((l, lIdx) => (
                              <tr key={lIdx}>
                                <td className="py-1 font-sans">
                                  <span className={`font-bold mr-1.5 ${l.isValidAccount ? 'text-brand-600' : 'text-red-500'}`}>
                                    {l.accountCode}
                                  </span>
                                  <span className="text-slate-700 dark:text-slate-300">{l.accountName}</span>
                                </td>
                                <td className="py-1 text-slate-400 font-sans">{l.lineDescription || '—'}</td>
                                <td className="py-1 text-right text-emerald-600 font-semibold">
                                  {l.debit > 0 ? formatMoney(l.debit, activeCurrency) : '—'}
                                </td>
                                <td className="py-1 text-right text-blue-600 font-semibold">
                                  {l.credit > 0 ? formatMoney(l.credit, activeCurrency) : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleCommitImport}
            disabled={!importSummary || importSummary.valid === 0 || isImporting}
            className={`inline-flex items-center space-x-2 px-6 py-2.5 rounded-2xl text-xs font-bold transition-all bubble-btn ${
              importSummary && importSummary.valid > 0 && !isImporting
                ? 'bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-500/25'
                : 'bg-slate-300 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {isImporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Importing Entries…</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>
                  Import {importSummary?.valid || 0} Valid {importSummary?.valid === 1 ? 'Entry' : 'Entries'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default CsvImportModal;
