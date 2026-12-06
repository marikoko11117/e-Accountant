import { JournalEntry, JournalLine } from '../types/journal';
import { Account } from '../types/account';
import { getJournalEntriesForAccount } from './journalService';
import { toCents, fromCents } from '../utils/money';
import { formatDisplayDate } from '../utils/dates';
import type { DateFormatPreference } from '../utils/userPreferences';

export interface LedgerLine {
  entryId: string;
  entryNumber: string;
  entryDate: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  lineDescription?: string;
}

export interface LedgerSummary {
  account: Account;
  lines: LedgerLine[];
  openingBalance: number;
  totalDebits: number;
  totalCredits: number;
  closingBalance: number;
}

/**
 * Calculate running balance for a sequence of ledger lines using integer-cent math,
 * applying normal balance rules.
 * - Debit-normal: opening + debits - credits
 * - Credit-normal: opening + credits - debits
 */
export function calculateRunningBalance(
  account: Account,
  lines: Pick<JournalLine, 'debit' | 'credit'>[],
  openingBalance = 0
): number[] {
  const balances: number[] = [];
  let runningCents = toCents(openingBalance);
  for (const line of lines) {
    const debitCents = toCents(line.debit);
    const creditCents = toCents(line.credit);
    if (account.normalBalance === 'debit') {
      runningCents += debitCents - creditCents;
    } else {
      runningCents += creditCents - debitCents;
    }
    balances.push(fromCents(runningCents));
  }
  return balances;
}

/**
 * Build the full ledger view for a specific account with running balances.
 * Accepts optional preloadedEntries to reuse cached session data.
 */
export async function getLedgerForAccount(
  userId: string,
  account: Account,
  dateFrom?: string,
  dateTo?: string,
  isDemo = false,
  preloadedEntries?: JournalEntry[]
): Promise<LedgerSummary> {
  // Fetch all posted entries affecting this account so we can accurately compute opening balance prior to dateFrom
  const allAccountEntries = await getJournalEntriesForAccount(
    userId,
    account.id,
    undefined,
    undefined,
    isDemo,
    preloadedEntries
  );

  let openingCents = 0;
  const entriesInRange: JournalEntry[] = [];

  for (const entry of allAccountEntries) {
    const entryDate = typeof entry.entryDate === 'string' ? entry.entryDate : '';
    if (dateFrom && entryDate < dateFrom) {
      for (const line of entry.lines || []) {
        if (line.accountId !== account.id) continue;
        const dr = toCents(line.debit);
        const cr = toCents(line.credit);
        openingCents += account.normalBalance === 'debit' ? dr - cr : cr - dr;
      }
      continue;
    }
    if (dateTo && entryDate > dateTo) {
      continue;
    }
    entriesInRange.push(entry);
  }

  const sortedEntries = [...entriesInRange].sort((a, b) => {
    const da = typeof a.entryDate === 'string' ? a.entryDate : '';
    const db2 = typeof b.entryDate === 'string' ? b.entryDate : '';
    return da.localeCompare(db2) || (a.entryNumber || '').localeCompare(b.entryNumber || '');
  });

  const rawLines: Array<{
    entryId: string;
    entryNumber: string;
    entryDate: string;
    description: string;
    lineDescription?: string;
    debit: number;
    credit: number;
  }> = [];

  for (const entry of sortedEntries) {
    if (!entry.lines) continue;
    for (const line of entry.lines) {
      if (line.accountId === account.id) {
        rawLines.push({
          entryId: entry.id,
          entryNumber: entry.entryNumber,
          entryDate: entry.entryDate,
          description: entry.description,
          lineDescription: line.lineDescription,
          debit: fromCents(toCents(line.debit)),
          credit: fromCents(toCents(line.credit)),
        });
      }
    }
  }

  const openingBalance = fromCents(openingCents);
  const runningBalances = calculateRunningBalance(account, rawLines, openingBalance);

  const ledgerLines: LedgerLine[] = rawLines.map((raw, i) => ({
    ...raw,
    runningBalance: runningBalances[i],
  }));

  const totalDebitsCents = ledgerLines.reduce((sum, l) => sum + toCents(l.debit), 0);
  const totalCreditsCents = ledgerLines.reduce((sum, l) => sum + toCents(l.credit), 0);
  const closingBalance =
    ledgerLines.length > 0
      ? ledgerLines[ledgerLines.length - 1].runningBalance
      : openingBalance;

  return {
    account,
    lines: ledgerLines,
    openingBalance,
    totalDebits: fromCents(totalDebitsCents),
    totalCredits: fromCents(totalCreditsCents),
    closingBalance: fromCents(toCents(closingBalance)),
  };
}

export interface TrialBalanceLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  debitBalance: number;
  creditBalance: number;
}

export function buildTrialBalance(accounts: Account[]): {
  lines: TrialBalanceLine[];
  totalDebits: number;
  totalCredits: number;
  isBalanced: boolean;
} {
  const lines: TrialBalanceLine[] = accounts
    .filter((acc) => toCents(acc.currentBalance) !== 0 || acc.status === 'active')
    .map((acc) => {
      const balanceCents = toCents(acc.currentBalance);
      let debitCents = 0;
      let creditCents = 0;
      if (acc.normalBalance === 'debit') {
        if (balanceCents >= 0) debitCents = balanceCents;
        else creditCents = Math.abs(balanceCents);
      } else {
        if (balanceCents >= 0) creditCents = balanceCents;
        else debitCents = Math.abs(balanceCents);
      }
      return {
        accountId: acc.id,
        accountCode: acc.code,
        accountName: acc.name,
        accountType: acc.type,
        debitBalance: fromCents(debitCents),
        creditBalance: fromCents(creditCents),
      };
    });

  const totalDebitsCents = lines.reduce((sum, l) => sum + toCents(l.debitBalance), 0);
  const totalCreditsCents = lines.reduce((sum, l) => sum + toCents(l.creditBalance), 0);

  return {
    lines,
    totalDebits: fromCents(totalDebitsCents),
    totalCredits: fromCents(totalCreditsCents),
    isBalanced: totalDebitsCents === totalCreditsCents,
  };
}

export { getJournalEntriesForAccount };

/**
 * Format a date string using the user's preferred date format for display in the ledger.
 */
export function formatLedgerDate(dateStr: string, format?: DateFormatPreference): string {
  return formatDisplayDate(dateStr, format);
}
