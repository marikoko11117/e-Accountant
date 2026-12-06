import { AccountType } from './account';

export type JournalEntryStatus = 'draft' | 'posted' | 'voided';
export type EntryNature = 'operating' | 'adjusting' | 'closing' | 'reversing';
export type AuditStampStatus = 'Pending' | 'Verified' | 'Locked';
export type TransactionType = 'money_in' | 'money_out' | 'transfer';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: 'created' | 'updated' | 'voided' | 'corrected' | 'reconciled' | 'locked' | 'audited';
  description: string;
  performedBy?: string;
}

export interface JournalLine {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  debit: number;
  credit: number;
  lineDescription?: string;
  accountRef?: string; // e.g. J100, J001, Ref #
  orderIndex: number;
  isReconciled?: boolean;
}

export interface JournalEntry {
  id: string;
  bookId?: string;
  entityId?: string;
  entryNature?: EntryNature;
  auditStatus?: AuditStampStatus;
  reversedEntryId?: string | null;
  entryNumber: string;
  referenceNumber?: string; // External or physical ledger reference e.g. J-2024-001, CHK-992, INV-104
  entryDate: string; // ISO date string YYYY-MM-DD
  payeeVendor?: string;
  description: string;
  notes?: string;
  transactionType?: TransactionType;
  categoryAccountId?: string;
  receiptIds?: string[];
  status: JournalEntryStatus;
  voidReason?: string;
  voidedAt?: string;
  correctsEntryId?: string;
  correctedByEntryId?: string;
  templateId?: string;
  totalDebit: number;
  totalCredit: number;
  lineCount: number;
  lines?: JournalLine[];
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  isRecurring?: boolean;
  recurringFrequency?: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually';
  autoReversalDate?: string | null;
  currency?: string;
  auditTrail?: AuditLogEntry[];
  isLocked?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JournalDraftState {
  id?: string;
  status?: JournalEntryStatus;
  bookId?: string;
  entryNature?: EntryNature;
  reversedEntryId?: string | null;
  entryNumber: string;
  referenceNumber: string;
  entryDate: string;
  payeeVendor?: string;
  description: string;
  notes: string;
  transactionType?: TransactionType;
  categoryAccountId?: string;
  receiptIds?: string[];
  amountHint?: number;
  lines: Array<{
    id?: string;
    accountId: string;
    accountCode?: string;
    accountName?: string;
    accountType?: AccountType;
    accountRef?: string;
    lineDescription: string;
    debit: number;
    credit: number;
  }>;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  isRecurring?: boolean;
  recurringFrequency?: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually';
  autoReversalDate?: string | null;
  currency?: string;
}
