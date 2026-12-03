import { Account } from '../types/account';
import { JournalEntry } from '../types/journal';
import { BookReceipt } from '../types/receipt';
import { TrialBalanceItem } from './financialCalculations';
import { todayLocalISO } from './dates';
import { getPreferredCurrency } from './money';

function escapeCSV(val: unknown): string {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

function downloadCSVFile(csvContent: string, fileName: string) {
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

/**
 * Exports Chart of Accounts to a cleanly formatted CSV file
 */
export function exportAccountsToCSV(accounts: Account[], currency = getPreferredCurrency()): string {
  const headers = [
    'Account Code',
    'Account Name',
    'Category Type',
    'Normal Balance (DR/CR)',
    `Current Balance (${currency})`,
    'Status',
    'Description',
  ];

  const rows = accounts.map((a) => [
    escapeCSV(a.code),
    escapeCSV(a.name),
    escapeCSV(a.type.toUpperCase()),
    escapeCSV(a.normalBalance.toUpperCase()),
    escapeCSV((a.currentBalance || 0).toFixed(2)),
    escapeCSV(a.status.toUpperCase()),
    escapeCSV(a.description || ''),
  ]);

  const csvContent = [headers.map(escapeCSV).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const dateStr = todayLocalISO();
  const fileName = `Chart_of_Accounts_${dateStr}.csv`;
  downloadCSVFile(csvContent, fileName);
  return fileName;
}

/**
 * Exports General Journal Entries & Line Items (with Receipt References) to CSV
 */
export function exportJournalToCSV(
  entries: JournalEntry[],
  customFileName?: string,
  receiptLookup?: Map<string, BookReceipt>,
  currency = getPreferredCurrency()
): string {
  const headers = [
    'Entry Number',
    'Reference Number',
    'Date',
    'Description',
    'Payee / Merchant',
    'Account Code',
    'Account Name',
    'Account Reference',
    `Debit (${currency})`,
    `Credit (${currency})`,
    'Line Memo',
    'Receipt References',
    'Status',
  ];

  const rows: string[] = [];

  for (const entry of entries) {
    const receiptRefs: string[] = [];
    if (entry.attachmentName) receiptRefs.push(entry.attachmentName);
    (entry.receiptIds || []).forEach((id) => {
      const r = receiptLookup?.get(id);
      receiptRefs.push(r ? `${r.merchant || r.fileName} (${r.fileName})` : id);
    });
    const receiptCell = [...new Set(receiptRefs)].join('; ');

    if (entry.lines && entry.lines.length > 0) {
      for (const line of entry.lines) {
        rows.push(
          [
            escapeCSV(entry.entryNumber),
            escapeCSV(entry.referenceNumber || entry.entryNumber),
            escapeCSV(entry.entryDate),
            escapeCSV(entry.description),
            escapeCSV(entry.payeeVendor || ''),
            escapeCSV(line.accountCode),
            escapeCSV(line.accountName),
            escapeCSV(line.accountRef || line.accountCode),
            escapeCSV((line.debit || 0).toFixed(2)),
            escapeCSV((line.credit || 0).toFixed(2)),
            escapeCSV(line.lineDescription || ''),
            escapeCSV(receiptCell),
            escapeCSV(entry.status.toUpperCase()),
          ].join(',')
        );
      }
    } else {
      rows.push(
        [
          escapeCSV(entry.entryNumber),
          escapeCSV(entry.referenceNumber || entry.entryNumber),
          escapeCSV(entry.entryDate),
          escapeCSV(entry.description),
          escapeCSV(entry.payeeVendor || ''),
          escapeCSV(''),
          escapeCSV(''),
          escapeCSV(''),
          escapeCSV((entry.totalDebit || 0).toFixed(2)),
          escapeCSV((entry.totalCredit || 0).toFixed(2)),
          escapeCSV(entry.notes || ''),
          escapeCSV(receiptCell),
          escapeCSV(entry.status.toUpperCase()),
        ].join(',')
      );
    }
  }

  const csvContent = [headers.map(escapeCSV).join(','), ...rows].join('\r\n');
  const dateStr = todayLocalISO();
  const finalName = customFileName
    ? customFileName.endsWith('.csv')
      ? customFileName
      : `${customFileName}.csv`
    : `General_Journal_Book_${dateStr}.csv`;
  downloadCSVFile(csvContent, finalName);
  return finalName;
}

/**
 * Exports Receipt Tray Records to CSV
 */
export function exportReceiptsToCSV(
  receipts: BookReceipt[],
  customFileName?: string,
  currency = getPreferredCurrency()
): string {
  const headers = [
    'Receipt ID',
    'File Name',
    'Merchant / Source',
    'Description',
    'Receipt Date',
    `Amount (${currency})`,
    'Status',
    'Linked Entry ID',
  ];

  const rows = receipts.map((r) => [
    escapeCSV(r.id),
    escapeCSV(r.fileName),
    escapeCSV(r.merchant || ''),
    escapeCSV(r.description || ''),
    escapeCSV(r.receiptDate || ''),
    escapeCSV((r.amount || 0).toFixed(2)),
    escapeCSV(r.status.toUpperCase()),
    escapeCSV(r.linkedEntryId || ''),
  ]);

  const csvContent = [headers.map(escapeCSV).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const dateStr = todayLocalISO();
  const finalName = customFileName
    ? customFileName.endsWith('.csv')
      ? customFileName
      : `${customFileName}.csv`
    : `Receipts_Export_${dateStr}.csv`;
  downloadCSVFile(csvContent, finalName);
  return finalName;
}

/**
 * Exports Trial Balance Report Items to CSV
 */
export function exportTrialBalanceToCSV(
  items: TrialBalanceItem[],
  customFileName?: string,
  currency = getPreferredCurrency()
): string {
  const headers = ['Account Code', 'Account Name', 'Type', `Debit (${currency})`, `Credit (${currency})`];
  const rows = items.map((row) => [
    escapeCSV(row.account.code),
    escapeCSV(row.account.name),
    escapeCSV(row.account.type.toUpperCase()),
    escapeCSV(row.debit.toFixed(2)),
    escapeCSV(row.credit.toFixed(2)),
  ]);
  const csvContent = [headers.map(escapeCSV).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const dateStr = todayLocalISO();
  const finalName = customFileName
    ? customFileName.endsWith('.csv')
      ? customFileName
      : `${customFileName}.csv`
    : `Trial_Balance_${dateStr}.csv`;
  downloadCSVFile(csvContent, finalName);
  return finalName;
}
