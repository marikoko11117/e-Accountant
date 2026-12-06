import html2canvas from 'html2canvas';
import {
  exportJournalToCSV,
  exportAccountsToCSV,
  exportReceiptsToCSV,
  exportTrialBalanceToCSV,
} from './csvExport';
import { JournalEntry } from '../types/journal';
import { BookReceipt } from '../types/receipt';
import { TrialBalanceItem } from './financialCalculations';
import { formatMoney } from './formatMoney';
import { getPreferredCurrency } from './money';
import { todayLocalISO } from './dates';

export type ExportFormat = 'csv' | 'pdf' | 'png' | 'jpeg';

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function printHtmlDocument(title: string, bodyHtml: string): void {
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${escapeHtml(title)}</title>
        <meta charset="utf-8" />
        <style>
          body { font-family: Georgia, "Times New Roman", serif; color: #0f172a; margin: 24px; }
          h1 { margin: 0 0 4px 0; font-size: 20px; font-weight: bold; }
          .header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 20px; padding-bottom: 12px; border-bottom: 2px solid #0f172a; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          th, td { padding: 6px 10px; border-bottom: 1px solid #cbd5e1; }
          th { background: #f1f5f9; text-align: left; text-transform: uppercase; font-size: 10px; letter-spacing: 0.4px; }
          @media print { body { margin: 12mm; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1>e-Accountant — ${escapeHtml(title)}</h1>
            <p style="margin: 0; color: #64748b; font-size: 12px;">Generated ${escapeHtml(new Date().toLocaleString())}</p>
          </div>
        </div>
        ${bodyHtml}
      </body>
    </html>
  `;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }, 250);
  }
}

/**
 * Downloads a Blob or data URL as a file
 */
export function downloadFile(dataUrlOrBlob: string | Blob, filename: string) {
  const link = document.createElement('a');
  if (typeof dataUrlOrBlob === 'string') {
    link.href = dataUrlOrBlob;
  } else {
    link.href = URL.createObjectURL(dataUrlOrBlob);
  }
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (typeof dataUrlOrBlob !== 'string') {
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}

/**
 * Exports an isolated data sheet HTMLElement to PNG or JPEG using html2canvas.
 * Returns the exported file name.
 */
export async function exportElementToImage(
  element: HTMLElement,
  format: 'png' | 'jpeg',
  filenamePrefix = 'e-accountant-export'
): Promise<string> {
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
  } as Record<string, unknown>);

  const timestamp = todayLocalISO();
  const finalName = `${filenamePrefix}-${timestamp}.${format}`;
  const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const dataUrl = canvas.toDataURL(mimeType, 0.95);
  downloadFile(dataUrl, finalName);
  return finalName;
}

/**
 * Exports selected Journal Entries (including receipt references) to PDF via isolated print iframe.
 */
export function exportJournalToPDF(
  entries: JournalEntry[],
  title = 'General Journal Ledger',
  receiptLookup?: Map<string, BookReceipt>,
  currency = getPreferredCurrency()
): string {
  const rowsHtml = entries
    .map((e) => {
      const receiptRefs: string[] = [];
      if (e.attachmentName) receiptRefs.push(e.attachmentName);
      (e.receiptIds || []).forEach((id) => {
        const r = receiptLookup?.get(id);
        receiptRefs.push(r ? r.merchant || r.fileName : id);
      });
      const uniqueReceipts = [...new Set(receiptRefs)];
      const entryCurrency = e.currency || currency;

      const lineRows = (e.lines || [])
        .map(
          (l) => `
        <tr style="border-bottom: 1px dashed #cbd5e1;">
          <td style="padding: 6px 10px; font-family: monospace; ${l.credit > 0 ? 'padding-left: 28px;' : ''}">
            <strong style="color: #1e293b;">${escapeHtml(l.accountCode)}</strong> - ${escapeHtml(l.accountName)}
            ${l.accountRef ? `<span style="color: #0284c7; margin-left: 6px;">[${escapeHtml(l.accountRef)}]</span>` : ''}
          </td>
          <td style="padding: 6px 10px; color: #64748b; font-size: 11px;">${escapeHtml(l.lineDescription || '—')}</td>
          <td style="padding: 6px 10px; text-align: right; font-family: monospace; color: #047857; font-weight: bold;">
            ${l.debit > 0 ? escapeHtml(formatMoney(l.debit, entryCurrency)) : ''}
          </td>
          <td style="padding: 6px 10px; text-align: right; font-family: monospace; color: #2563eb; font-weight: bold;">
            ${l.credit > 0 ? escapeHtml(formatMoney(l.credit, entryCurrency)) : ''}
          </td>
        </tr>
      `
        )
        .join('');

      return `
        <div style="margin-bottom: 20px; page-break-inside: avoid; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden;">
          <div style="background-color: #f8fafc; padding: 10px 14px; border-bottom: 1px solid #cbd5e1; display: flex; justify-content: space-between; align-items: center;">
            <div>
              <span style="font-family: monospace; font-weight: bold; color: #3730a3; font-size: 12px;">${escapeHtml(e.entryNumber)}</span>
              ${e.referenceNumber ? `<span style="margin-left: 8px; font-family: monospace; color: #64748b; font-size: 11px;">Ref: ${escapeHtml(e.referenceNumber)}</span>` : ''}
              <span style="margin-left: 10px; font-weight: 600; font-size: 13px; color: #0f172a;">${escapeHtml(e.description)}</span>
            </div>
            <div style="font-size: 12px; color: #475569;">
              Date: <strong>${escapeHtml(e.entryDate)}</strong> · Status: <strong>${escapeHtml(e.status.toUpperCase())}</strong>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Account</th>
                <th>Memo</th>
                <th style="text-align: right;">Debit (${escapeHtml(entryCurrency)})</th>
                <th style="text-align: right;">Credit (${escapeHtml(entryCurrency)})</th>
              </tr>
            </thead>
            <tbody>${lineRows}</tbody>
            <tfoot>
              <tr style="background: #f8fafc; font-weight: bold;">
                <td colspan="2" style="text-align: right; color: #475569;">Totals:</td>
                <td style="text-align: right; font-family: monospace; color: #047857;">${escapeHtml(formatMoney(e.totalDebit || 0, entryCurrency))}</td>
                <td style="text-align: right; font-family: monospace; color: #2563eb;">${escapeHtml(formatMoney(e.totalCredit || 0, entryCurrency))}</td>
              </tr>
            </tfoot>
          </table>
          ${
            uniqueReceipts.length > 0
              ? `<div style="padding: 6px 12px; font-size: 11px; color: #475569; background: #fff;">Receipts: ${escapeHtml(uniqueReceipts.join(', '))}</div>`
              : ''
          }
          ${
            e.notes
              ? `<div style="padding: 6px 12px; font-style: italic; font-size: 11px; color: #64748b; background: #fff;">Note: ${escapeHtml(e.notes)}</div>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  const fileName = `${title.replace(/[^\w\-]+/g, '_')}_${todayLocalISO()}.pdf`;
  printHtmlDocument(title, rowsHtml);
  return fileName;
}

/**
 * Exports selected Receipts to clean printable PDF.
 */
export function exportReceiptsToPDF(
  receipts: BookReceipt[],
  title = 'Receipts Summary',
  currency = getPreferredCurrency()
): string {
  const rows = receipts
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.receiptDate || '—')}</td>
        <td><strong>${escapeHtml(r.merchant || r.fileName)}</strong><br/><span style="color:#64748b;font-size:11px;">${escapeHtml(r.fileName)}</span></td>
        <td>${escapeHtml(r.description || '—')}</td>
        <td style="text-align:right;font-family:monospace;">${escapeHtml(formatMoney(r.amount || 0, currency))}</td>
        <td>${escapeHtml(r.status.replace('_', ' ').toUpperCase())}</td>
      </tr>
    `
    )
    .join('');

  const bodyHtml = `
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Merchant / File</th>
          <th>Description</th>
          <th style="text-align:right;">Amount</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
  const fileName = `${title.replace(/[^\w\-]+/g, '_')}_${todayLocalISO()}.pdf`;
  printHtmlDocument(title, bodyHtml);
  return fileName;
}

/**
 * Exports Trial Balance Report to clean printable PDF.
 */
export function exportTrialBalanceToPDF(
  items: TrialBalanceItem[],
  totalDebit: number,
  totalCredit: number,
  title = 'Trial Balance Report',
  currency = getPreferredCurrency()
): string {
  const rows = items
    .map(
      (row) => `
      <tr>
        <td style="font-family:monospace;">${escapeHtml(row.account.code)}</td>
        <td>${escapeHtml(row.account.name)}</td>
        <td>${escapeHtml(row.account.type.toUpperCase())}</td>
        <td style="text-align:right;font-family:monospace;">${row.debit > 0 ? escapeHtml(formatMoney(row.debit, currency)) : ''}</td>
        <td style="text-align:right;font-family:monospace;">${row.credit > 0 ? escapeHtml(formatMoney(row.credit, currency)) : ''}</td>
      </tr>
    `
    )
    .join('');

  const bodyHtml = `
    <table>
      <thead>
        <tr>
          <th>Code</th>
          <th>Account Name</th>
          <th>Category</th>
          <th style="text-align:right;">Debit (${escapeHtml(currency)})</th>
          <th style="text-align:right;">Credit (${escapeHtml(currency)})</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr style="font-weight:bold;background:#f8fafc;">
          <td colspan="3" style="text-align:right;">Totals:</td>
          <td style="text-align:right;font-family:monospace;">${escapeHtml(formatMoney(totalDebit, currency))}</td>
          <td style="text-align:right;font-family:monospace;">${escapeHtml(formatMoney(totalCredit, currency))}</td>
        </tr>
      </tfoot>
    </table>
  `;
  const fileName = `${title.replace(/[^\w\-]+/g, '_')}_${todayLocalISO()}.pdf`;
  printHtmlDocument(title, bodyHtml);
  return fileName;
}

export {
  exportJournalToCSV,
  exportAccountsToCSV,
  exportReceiptsToCSV,
  exportTrialBalanceToCSV,
};
