import {
  JournalEntry,
  JournalLine,
  AuditLogEntry,
  EntryNature,
  AuditStampStatus,
  JournalEntryStatus,
  TransactionType,
} from '../types/journal';
import { Account } from '../types/account';
import { isDateInLockedPeriod } from './closingService';
import { DEFAULT_BOOK_ID } from './bookService';
import { emitSearchDataChanged } from '../hooks/useSearchIndex';
import { toCents, fromCents, formatMoney } from '../utils/money';
import { extractEntryYear } from '../utils/dates';
import { fetchFirestoreCollection, saveFirestoreDocument, deleteFirestoreDocument } from './firestoreService';

const JOURNAL_STORAGE_KEY_PREFIX = 'e_accountant_journal_';
const ACCOUNTS_STORAGE_KEY_PREFIX = 'e_accountant_accounts_';

export interface CreateJournalEntryInput {
  bookId?: string;
  entityId?: string;
  entryNature?: EntryNature;
  reversedEntryId?: string | null;
  correctsEntryId?: string;
  templateId?: string;
  entryDate: string;
  referenceNumber?: string;
  payeeVendor?: string;
  description: string;
  notes?: string;
  transactionType?: TransactionType;
  categoryAccountId?: string;
  receiptIds?: string[];
  status?: Extract<JournalEntryStatus, 'draft' | 'posted'>;
  lines: Omit<JournalLine, 'id'>[];
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  isRecurring?: boolean;
  recurringFrequency?: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually';
  autoReversalDate?: string | null;
  currency?: string;
}

export interface JournalStatsSummary {
  total: number;
  posted: number;
  voided: number;
  nextEntryNumber: string;
}

function getJournalKey(userId: string): string {
  return `${JOURNAL_STORAGE_KEY_PREFIX}${userId}`;
}

function getAccountsKey(userId: string): string {
  return `${ACCOUNTS_STORAGE_KEY_PREFIX}${userId}`;
}

function loadLocalEntries(userId: string): JournalEntry[] {
  try {
    const raw = localStorage.getItem(getJournalKey(userId));
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to load journal entries:', err);
  }
  return [];
}

function saveLocalEntries(userId: string, entries: JournalEntry[]): void {
  try {
    localStorage.setItem(getJournalKey(userId), JSON.stringify(entries));
  } catch (err) {
    console.error('Failed to save journal entries:', err);
  }
}

/** Write only the changed entry to Firestore (avoids rewriting the whole collection). */
function persistEntryToCloud(userId: string, entry: JournalEntry): void {
  if (entry?.id) {
    void saveFirestoreDocument(userId, 'entries', entry.id, entry);
  }
}

function removeEntryFromCloud(userId: string, entryId: string): void {
  void deleteFirestoreDocument(userId, 'entries', entryId);
}

function loadLocalAccounts(userId: string): Account[] {
  try {
    const raw = localStorage.getItem(getAccountsKey(userId));
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to load accounts:', err);
  }
  return [];
}

function saveLocalAccounts(userId: string, accounts: Account[]): void {
  try {
    localStorage.setItem(getAccountsKey(userId), JSON.stringify(accounts));
  } catch (err) {
    console.error('Failed to save accounts:', err);
  }
}

function persistAccountToCloud(userId: string, account: Account): void {
  if (account?.id) {
    void saveFirestoreDocument(userId, 'accounts', account.id, account);
  }
}

export function generateEntryNumber(existingEntries: JournalEntry[], entryYear?: number): string {
  const year = entryYear ?? new Date().getFullYear();
  const prefix = `JE-${year}-`;
  let maxNum = 0;
  for (const entry of existingEntries) {
    if (entry.entryNumber && entry.entryNumber.startsWith(prefix)) {
      const num = parseInt(entry.entryNumber.slice(prefix.length), 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }
  }
  const next = maxNum + 1;
  return `${prefix}${String(next).padStart(4, '0')}`;
}

export function computeJournalStats(entries: JournalEntry[], entryDate?: string): JournalStatsSummary {
  const posted = entries.filter((e) => e.status === 'posted').length;
  const voided = entries.filter((e) => e.status === 'voided').length;
  const year = entryDate ? extractEntryYear(entryDate) : new Date().getFullYear();
  const nextEntryNumber = generateEntryNumber(entries, year);
  return { total: entries.length, posted, voided, nextEntryNumber };
}

function computeBalanceDeltaCents(
  account: Pick<Account, 'normalBalance'>,
  line: Pick<JournalLine, 'debit' | 'credit'>
): number {
  const debitCents = toCents(line.debit);
  const creditCents = toCents(line.credit);
  if (account.normalBalance === 'debit') {
    return debitCents - creditCents;
  }
  return creditCents - debitCents;
}

function normalizeLines(entryId: string, rawLines: Omit<JournalLine, 'id'>[]): JournalLine[] {
  return rawLines.map((l, i) => ({
    ...l,
    debit: fromCents(toCents(l.debit)),
    credit: fromCents(toCents(l.credit)),
    id: `jl_${entryId}_${i}`,
    orderIndex: i,
    accountRef: l.accountRef || '',
    lineDescription: l.lineDescription || '',
    isReconciled: l.isReconciled || false,
  }));
}

function sanitizeDescription(desc: string | undefined, fallback = 'Journal Entry'): string {
  const trimmed = (desc || '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, 300);
}

export async function getJournalEntries(
  userId: string,
  _isDemo = false,
  bookId?: string
): Promise<JournalEntry[]> {
  let entries: JournalEntry[] = [];
  const remote = await fetchFirestoreCollection<JournalEntry>(userId, 'entries');
  if (remote && remote.length > 0) {
    entries = remote;
    saveLocalEntries(userId, entries);
  } else {
    entries = loadLocalEntries(userId);
    // First cloud session with local data: upload once so other devices can see it
    if (remote !== null && entries.length > 0) {
      for (const entry of entries) {
        if (entry.id) persistEntryToCloud(userId, entry);
      }
    }
  }
  const scoped = bookId
    ? entries.filter((e) => (e.bookId || DEFAULT_BOOK_ID) === bookId)
    : entries;
  return scoped.sort((a, b) => {
    const dateA = typeof a.entryDate === 'string' ? a.entryDate : '';
    const dateB = typeof b.entryDate === 'string' ? b.entryDate : '';
    return dateB.localeCompare(dateA);
  });
}

export async function getJournalEntriesForAccount(
  userId: string,
  accountId: string,
  dateFrom?: string,
  dateTo?: string,
  isDemo = false,
  preloadedEntries?: JournalEntry[]
): Promise<JournalEntry[]> {
  const allEntries = preloadedEntries ?? (await getJournalEntries(userId, isDemo));
  return allEntries.filter((entry) => {
    if (entry.status !== 'posted') return false;
    const hasAccount = entry.lines?.some((l) => l.accountId === accountId);
    if (!hasAccount) return false;
    if (dateFrom && entry.entryDate < dateFrom) return false;
    if (dateTo && entry.entryDate > dateTo) return false;
    return true;
  });
}

function validatePostedTotals(lines: Omit<JournalLine, 'id'>[]): { totalDebitCents: number; totalCreditCents: number } {
  const totalDebitCents = lines.reduce((sum, l) => sum + toCents(l.debit), 0);
  const totalCreditCents = lines.reduce((sum, l) => sum + toCents(l.credit), 0);

  if (totalDebitCents !== totalCreditCents) {
    throw new Error(
      `Journal entry is not balanced: Debits (${fromCents(totalDebitCents).toFixed(2)}) ≠ Credits (${fromCents(totalCreditCents).toFixed(2)})`
    );
  }
  if (totalDebitCents <= 0) {
    throw new Error('Posted entry must have a total greater than 0.');
  }
  if (lines.length < 2) {
    throw new Error('Journal entry must have at least 2 lines.');
  }
  return { totalDebitCents, totalCreditCents };
}

export async function createJournalEntry(
  userId: string,
  entryData: CreateJournalEntryInput,
  _isDemo = false
): Promise<JournalEntry> {
  const targetStatus: 'draft' | 'posted' = entryData.status === 'draft' ? 'draft' : 'posted';

  const lockCheck = isDateInLockedPeriod(userId, entryData.entryDate);
  if (lockCheck.locked) {
    throw new Error(lockCheck.reason || `Date ${entryData.entryDate} falls into a locked fiscal period.`);
  }

  let totalDebitCents = entryData.lines.reduce((sum, l) => sum + toCents(l.debit), 0);
  let totalCreditCents = entryData.lines.reduce((sum, l) => sum + toCents(l.credit), 0);

  if (targetStatus === 'posted') {
    ({ totalDebitCents, totalCreditCents } = validatePostedTotals(entryData.lines));
  }

  const now = new Date().toISOString();
  const targetBookId = entryData.bookId || DEFAULT_BOOK_ID;
  const entryYear = extractEntryYear(entryData.entryDate);
  const entryId = `je_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const fullLines = normalizeLines(entryId, entryData.lines);
  const safeDescription = sanitizeDescription(
    entryData.description,
    targetStatus === 'draft' ? 'Draft Transaction' : 'Journal Entry'
  );
  const currency = entryData.currency || 'USD';
  const boundedReceiptIds = (entryData.receiptIds || []).slice(0, 10);

  const allEntries = loadLocalEntries(userId);
  const entryNumber = generateEntryNumber(allEntries, entryYear);
  const totalDebit = fromCents(totalDebitCents);
  const totalCredit = fromCents(totalCreditCents);

  const initialAudit: AuditLogEntry[] = [
    {
      id: `audit_${Date.now()}_1`,
      timestamp: now,
      action: 'created',
      description:
        targetStatus === 'draft'
          ? `Draft ${entryNumber} saved (${fullLines.length} lines).`
          : `Entry ${entryNumber} posted with ${fullLines.length} lines. Total ${formatMoney(totalDebit, currency)}.`,
      performedBy: 'Current User',
    },
  ];

  const newEntry: JournalEntry = {
    id: entryId,
    bookId: targetBookId,
    entityId: entryData.entityId,
    entryNature: entryData.entryNature || 'operating',
    auditStatus: 'Pending',
    reversedEntryId: entryData.reversedEntryId || null,
    correctsEntryId: entryData.correctsEntryId,
    templateId: entryData.templateId,
    entryNumber,
    referenceNumber: entryData.referenceNumber || '',
    entryDate: entryData.entryDate,
    payeeVendor: entryData.payeeVendor || '',
    description: safeDescription,
    notes: entryData.notes || '',
    transactionType: entryData.transactionType,
    categoryAccountId: entryData.categoryAccountId,
    receiptIds: boundedReceiptIds,
    status: targetStatus,
    totalDebit,
    totalCredit,
    lineCount: fullLines.length,
    lines: fullLines,
    attachmentUrl: entryData.attachmentUrl || null,
    attachmentName: entryData.attachmentName || null,
    isRecurring: entryData.isRecurring || false,
    recurringFrequency: entryData.recurringFrequency,
    autoReversalDate: entryData.autoReversalDate || null,
    currency,
    auditTrail: initialAudit,
    isLocked: false,
    createdAt: now,
    updatedAt: now,
  };

  saveLocalEntries(userId, [newEntry, ...allEntries]);
  persistEntryToCloud(userId, newEntry);

  if (targetStatus === 'posted') {
    const accounts = loadLocalAccounts(userId);
    const updatedAccounts = accounts.map((acc) => {
      let balanceCents = toCents(acc.currentBalance);
      for (const line of fullLines) {
        if (line.accountId === acc.id) {
          balanceCents += computeBalanceDeltaCents(acc, line);
        }
      }
      return { ...acc, currentBalance: fromCents(balanceCents), updatedAt: now };
    });
    saveLocalAccounts(userId, updatedAccounts);
    // Persist only accounts whose balances changed
    for (const acc of updatedAccounts) {
      if (fullLines.some((l) => l.accountId === acc.id)) {
        persistAccountToCloud(userId, acc);
      }
    }
  }

  emitSearchDataChanged();
  return newEntry;
}

export async function voidJournalEntry(
  userId: string,
  entryId: string,
  reason: string,
  _isDemo = false
): Promise<void> {
  const trimmedReason = (reason || '').trim();
  if (!trimmedReason) {
    throw new Error('A void reason is required.');
  }

  const now = new Date().toISOString();
  const entries = loadLocalEntries(userId);
  const entry = entries.find((e) => e.id === entryId);
  if (!entry) throw new Error('Journal entry not found.');
  if (entry.status === 'voided') return;
  if (entry.isLocked || entry.auditStatus === 'Locked') {
    throw new Error(
      `Entry ${entry.entryNumber} is stamped LOCKED and cannot be voided directly. Post an Adjusting or Reversing entry instead.`
    );
  }

  const lockCheck = isDateInLockedPeriod(userId, entry.entryDate);
  if (lockCheck.locked) {
    throw new Error(lockCheck.reason || `Cannot void entry: date ${entry.entryDate} is in a locked period.`);
  }

  const voidAudit: AuditLogEntry = {
    id: `audit_${Date.now()}_v`,
    timestamp: now,
    action: 'voided',
    description: `Entry ${entry.entryNumber} marked as VOIDED (${trimmedReason}). Account balances reversed.`,
    performedBy: 'Current User',
  };

  if (entry.status === 'posted') {
    const accounts = loadLocalAccounts(userId);
    const updatedAccounts = accounts.map((acc) => {
      let balanceCents = toCents(acc.currentBalance);
      if (entry.lines) {
        for (const line of entry.lines) {
          if (line.accountId === acc.id) {
            balanceCents -= computeBalanceDeltaCents(acc, line);
          }
        }
      }
      return { ...acc, currentBalance: fromCents(balanceCents), updatedAt: now };
    });
    saveLocalAccounts(userId, updatedAccounts);
    for (const acc of updatedAccounts) {
      if (entry.lines?.some((l) => l.accountId === acc.id)) {
        persistAccountToCloud(userId, acc);
      }
    }
  }

  const voidedEntry: JournalEntry = {
    ...entry,
    status: 'voided' as const,
    voidReason: trimmedReason,
    voidedAt: now,
    auditTrail: [...(entry.auditTrail || []), voidAudit],
    updatedAt: now,
  };
  const updatedEntries = entries.map((e) => (e.id === entryId ? voidedEntry : e));
  saveLocalEntries(userId, updatedEntries);
  persistEntryToCloud(userId, voidedEntry);
  emitSearchDataChanged();
}

export async function updateJournalEntryMeta(
  userId: string,
  entryId: string,
  updates: { description: string; notes?: string },
  _isDemo = false
): Promise<JournalEntry> {
  const safeDescription = sanitizeDescription(updates.description);
  const safeNotes = (updates.notes ?? '').slice(0, 1000);
  const now = new Date().toISOString();

  const entries = loadLocalEntries(userId);
  const existing = entries.find((e) => e.id === entryId);
  if (!existing) throw new Error('Journal entry not found.');
  if (existing.status === 'voided') throw new Error('Cannot edit a voided journal entry.');
  if (existing.isLocked || existing.auditStatus === 'Locked') {
    throw new Error(`Entry ${existing.entryNumber} is stamped LOCKED.`);
  }

  const lockCheck = isDateInLockedPeriod(userId, existing.entryDate);
  if (lockCheck.locked) {
    throw new Error(lockCheck.reason || `Cannot edit entry in locked period (${existing.entryDate}).`);
  }

  const editAudit: AuditLogEntry = {
    id: `audit_${Date.now()}_meta`,
    timestamp: now,
    action: 'updated',
    description: `Entry description/notes updated.`,
    performedBy: 'Current User',
  };

  const updatedEntry: JournalEntry = {
    ...existing,
    description: safeDescription,
    notes: safeNotes,
    auditTrail: [...(existing.auditTrail || []), editAudit],
    updatedAt: now,
  };

  saveLocalEntries(
    userId,
    entries.map((e) => (e.id === entryId ? updatedEntry : e))
  );
  persistEntryToCloud(userId, updatedEntry);
  emitSearchDataChanged();
  return updatedEntry;
}

export async function correctJournalEntry(
  userId: string,
  entryId: string,
  newData: Omit<CreateJournalEntryInput, 'status' | 'correctsEntryId'>,
  _isDemo = false
): Promise<JournalEntry> {
  const newLockCheck = isDateInLockedPeriod(userId, newData.entryDate);
  if (newLockCheck.locked) {
    throw new Error(newLockCheck.reason || `Date ${newData.entryDate} falls into a locked fiscal period.`);
  }

  const { totalDebitCents, totalCreditCents } = validatePostedTotals(newData.lines);
  const now = new Date().toISOString();
  const newEntryId = `je_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const fullLines = normalizeLines(newEntryId, newData.lines);
  const newYear = extractEntryYear(newData.entryDate);
  const safeDescription = sanitizeDescription(newData.description);
  const currency = newData.currency || 'USD';
  const boundedReceiptIds = (newData.receiptIds || []).slice(0, 10);

  const entries = loadLocalEntries(userId);
  const existing = entries.find((e) => e.id === entryId);
  if (!existing) throw new Error('Journal entry not found.');
  if (existing.status !== 'posted') {
    throw new Error('Only posted entries can be corrected via void-and-replace.');
  }
  if (existing.isLocked || existing.auditStatus === 'Locked') {
    throw new Error(`Entry ${existing.entryNumber} is stamped LOCKED.`);
  }

  const oldLockCheck = isDateInLockedPeriod(userId, existing.entryDate);
  if (oldLockCheck.locked) {
    throw new Error(oldLockCheck.reason || `Cannot void entry in locked period (${existing.entryDate}).`);
  }

  const newEntryNumber = generateEntryNumber(entries, newYear);
  const totalDebit = fromCents(totalDebitCents);
  const totalCredit = fromCents(totalCreditCents);

  const voidAudit: AuditLogEntry = {
    id: `audit_${Date.now()}_cv`,
    timestamp: now,
    action: 'voided',
    description: `Entry ${existing.entryNumber} voided and corrected by ${newEntryNumber}.`,
    performedBy: 'Current User',
  };

  const createAudit: AuditLogEntry = {
    id: `audit_${Date.now()}_cc`,
    timestamp: now,
    action: 'corrected',
    description: `Replacement entry ${newEntryNumber} corrects ${existing.entryNumber} (${formatMoney(totalDebit, currency)}).`,
    performedBy: 'Current User',
  };

  const replacementEntry: JournalEntry = {
    id: newEntryId,
    bookId: newData.bookId || existing.bookId || DEFAULT_BOOK_ID,
    entityId: newData.entityId ?? existing.entityId,
    entryNature: newData.entryNature || existing.entryNature || 'operating',
    auditStatus: 'Pending',
    reversedEntryId: newData.reversedEntryId ?? existing.reversedEntryId ?? null,
    correctsEntryId: entryId,
    templateId: newData.templateId ?? existing.templateId,
    entryNumber: newEntryNumber,
    referenceNumber: newData.referenceNumber ?? '',
    entryDate: newData.entryDate,
    payeeVendor: newData.payeeVendor ?? existing.payeeVendor ?? '',
    description: safeDescription,
    notes: newData.notes ?? '',
    transactionType: newData.transactionType ?? existing.transactionType,
    categoryAccountId: newData.categoryAccountId ?? existing.categoryAccountId,
    receiptIds: boundedReceiptIds,
    status: 'posted',
    totalDebit,
    totalCredit,
    lineCount: fullLines.length,
    lines: fullLines,
    attachmentUrl: newData.attachmentUrl !== undefined ? newData.attachmentUrl : (existing.attachmentUrl ?? null),
    attachmentName: newData.attachmentName !== undefined ? newData.attachmentName : (existing.attachmentName ?? null),
    isRecurring: newData.isRecurring ?? false,
    recurringFrequency: newData.recurringFrequency,
    autoReversalDate: newData.autoReversalDate ?? null,
    currency,
    auditTrail: [createAudit],
    isLocked: false,
    createdAt: now,
    updatedAt: now,
  };

  const updatedEntries = [
    replacementEntry,
    ...entries.map((e) =>
      e.id === entryId
        ? {
            ...e,
            status: 'voided' as const,
            voidReason: 'Corrected',
            voidedAt: now,
            correctedByEntryId: newEntryId,
            auditTrail: [...(e.auditTrail || []), voidAudit],
            updatedAt: now,
          }
        : e
    ),
  ];

  const accounts = loadLocalAccounts(userId);
  const oldLines = existing.lines || [];
  const updatedAccounts = accounts.map((acc) => {
    let balanceCents = toCents(acc.currentBalance);
    for (const l of oldLines) {
      if (l.accountId === acc.id) balanceCents -= computeBalanceDeltaCents(acc, l);
    }
    for (const l of fullLines) {
      if (l.accountId === acc.id) balanceCents += computeBalanceDeltaCents(acc, l);
    }
    return { ...acc, currentBalance: fromCents(balanceCents), updatedAt: now };
  });

  saveLocalAccounts(userId, updatedAccounts);
  saveLocalEntries(userId, updatedEntries);
  persistEntryToCloud(userId, replacementEntry);
  const voidedOriginal = updatedEntries.find((e) => e.id === entryId);
  if (voidedOriginal) persistEntryToCloud(userId, voidedOriginal);
  const touchedIds = new Set(
    [...oldLines, ...fullLines].map((l) => l.accountId).filter(Boolean)
  );
  for (const acc of updatedAccounts) {
    if (touchedIds.has(acc.id)) persistAccountToCloud(userId, acc);
  }
  emitSearchDataChanged();
  return replacementEntry;
}

export async function updateDraftJournalEntry(
  userId: string,
  entryId: string,
  updates: Partial<CreateJournalEntryInput>,
  isDemo = false
): Promise<JournalEntry> {
  const now = new Date().toISOString();
  const entries = await getJournalEntries(userId, isDemo);
  const existing = entries.find((e) => e.id === entryId);
  if (!existing) throw new Error('Journal entry not found.');
  if (existing.status !== 'draft') {
    throw new Error('Posted entries cannot be modified in place. Use metadata update or void-and-correct.');
  }

  const checkDate = updates.entryDate || existing.entryDate;
  const lockCheck = isDateInLockedPeriod(userId, checkDate);
  if (lockCheck.locked) {
    throw new Error(lockCheck.reason || `Cannot edit draft in locked period (${checkDate}).`);
  }

  const nextStatus: 'draft' | 'posted' = updates.status === 'posted' ? 'posted' : 'draft';
  const fullLines = updates.lines ? normalizeLines(entryId, updates.lines) : (existing.lines || []);

  let totalDebitCents = fullLines.reduce((sum, l) => sum + toCents(l.debit), 0);
  let totalCreditCents = fullLines.reduce((sum, l) => sum + toCents(l.credit), 0);

  if (nextStatus === 'posted') {
    ({ totalDebitCents, totalCreditCents } = validatePostedTotals(fullLines));
  }

  const totalDebit = fromCents(totalDebitCents);
  const totalCredit = fromCents(totalCreditCents);
  const currency = updates.currency ?? existing.currency ?? 'USD';
  const safeDescription = sanitizeDescription(updates.description ?? existing.description, 'Draft Transaction');
  const boundedReceiptIds = (updates.receiptIds ?? existing.receiptIds ?? []).slice(0, 10);

  const editAudit: AuditLogEntry = {
    id: `audit_${Date.now()}_draft`,
    timestamp: now,
    action: 'updated',
    description:
      nextStatus === 'posted'
        ? `Draft promoted to POSTED (${fullLines.length} lines, ${formatMoney(totalDebit, currency)}).`
        : `Draft updated (${fullLines.length} lines).`,
    performedBy: 'Current User',
  };

  const entryYear = extractEntryYear(checkDate);
  const entryNumber =
    nextStatus === 'posted' && !existing.entryNumber.startsWith(`JE-${entryYear}-`)
      ? generateEntryNumber(entries, entryYear)
      : existing.entryNumber;

  const updatedEntry: JournalEntry = {
    ...existing,
    entryNumber,
    entryNature: updates.entryNature ?? existing.entryNature ?? 'operating',
    entryDate: checkDate,
    referenceNumber: updates.referenceNumber !== undefined ? updates.referenceNumber : (existing.referenceNumber || ''),
    payeeVendor: updates.payeeVendor !== undefined ? updates.payeeVendor : (existing.payeeVendor || ''),
    description: safeDescription,
    notes: updates.notes ?? existing.notes ?? '',
    transactionType: updates.transactionType !== undefined ? updates.transactionType : existing.transactionType,
    categoryAccountId: updates.categoryAccountId !== undefined ? updates.categoryAccountId : existing.categoryAccountId,
    receiptIds: boundedReceiptIds,
    status: nextStatus,
    totalDebit,
    totalCredit,
    lineCount: fullLines.length,
    lines: fullLines,
    attachmentUrl: updates.attachmentUrl !== undefined ? updates.attachmentUrl : (existing.attachmentUrl ?? null),
    attachmentName: updates.attachmentName !== undefined ? updates.attachmentName : (existing.attachmentName ?? null),
    isRecurring: updates.isRecurring !== undefined ? updates.isRecurring : Boolean(existing.isRecurring),
    recurringFrequency: updates.recurringFrequency !== undefined ? updates.recurringFrequency : existing.recurringFrequency,
    autoReversalDate: updates.autoReversalDate !== undefined ? updates.autoReversalDate : (existing.autoReversalDate ?? null),
    currency,
    auditTrail: [...(existing.auditTrail || []), editAudit],
    updatedAt: now,
  };

  if (nextStatus === 'posted') {
    const accounts = loadLocalAccounts(userId);
    const updatedAccounts = accounts.map((acc) => {
      let balanceCents = toCents(acc.currentBalance);
      for (const line of fullLines) {
        if (line.accountId === acc.id) {
          balanceCents += computeBalanceDeltaCents(acc, line);
        }
      }
      return { ...acc, currentBalance: fromCents(balanceCents), updatedAt: now };
    });
    saveLocalAccounts(userId, updatedAccounts);
    for (const acc of updatedAccounts) {
      if (fullLines.some((l) => l.accountId === acc.id)) {
        persistAccountToCloud(userId, acc);
      }
    }
  }

  saveLocalEntries(
    userId,
    entries.map((e) => (e.id === entryId ? updatedEntry : e))
  );
  persistEntryToCloud(userId, updatedEntry);
  emitSearchDataChanged();
  return updatedEntry;
}

export async function attachReceiptsToJournalEntry(
  userId: string,
  entryId: string,
  payload: { receiptIds: string[]; attachmentUrl?: string | null; attachmentName?: string | null },
  _isDemo = false
): Promise<void> {
  const now = new Date().toISOString();
  const entries = loadLocalEntries(userId);
  const updated = entries.map((e) =>
    e.id === entryId
      ? {
          ...e,
          receiptIds: payload.receiptIds.slice(0, 10),
          attachmentUrl: payload.attachmentUrl ?? e.attachmentUrl ?? null,
          attachmentName: payload.attachmentName ?? e.attachmentName ?? null,
          updatedAt: now,
        }
      : e
  );
  saveLocalEntries(userId, updated);
  const attached = updated.find((e) => e.id === entryId);
  if (attached) persistEntryToCloud(userId, attached);
  emitSearchDataChanged();
}

export async function deleteDraftJournalEntry(
  userId: string,
  entryId: string,
  isDemo = false
): Promise<void> {
  const entries = await getJournalEntries(userId, isDemo);
  const existing = entries.find((e) => e.id === entryId);
  if (!existing) return;
  if (existing.status !== 'draft') {
    throw new Error('Only draft entries can be deleted. Posted entries must be voided to preserve the audit trail.');
  }

  saveLocalEntries(
    userId,
    entries.filter((e) => e.id !== entryId)
  );
  removeEntryFromCloud(userId, entryId);
  emitSearchDataChanged();
}

export async function updateEntryAuditStatus(
  userId: string,
  entryId: string,
  auditStatus: AuditStampStatus,
  performedBy = 'Bookkeeper',
  isDemo = false
): Promise<JournalEntry | null> {
  const entries = await getJournalEntries(userId, isDemo);
  const existing = entries.find((e) => e.id === entryId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const auditNote: AuditLogEntry = {
    id: `audit_${Date.now()}_st`,
    timestamp: now,
    action: auditStatus === 'Locked' ? 'locked' : 'audited',
    description: `Audit stamp changed to ${auditStatus.toUpperCase()} by ${performedBy}.`,
    performedBy,
  };

  const nextAuditTrail = [...(existing.auditTrail || []), auditNote];
  const updatedEntry: JournalEntry = {
    ...existing,
    auditStatus,
    isLocked: auditStatus === 'Locked',
    auditTrail: nextAuditTrail,
    updatedAt: now,
  };

  saveLocalEntries(
    userId,
    entries.map((e) => (e.id === entryId ? updatedEntry : e))
  );
  persistEntryToCloud(userId, updatedEntry);
  emitSearchDataChanged();
  return updatedEntry;
}

export async function lockHistoricalBookEntries(
  userId: string,
  bookId: string,
  signedBy: string,
  isDemo = false
): Promise<number> {
  const allEntries = await getJournalEntries(userId, isDemo);
  const now = new Date().toISOString();
  let lockedCount = 0;

  const updatedEntries = allEntries.map((entry) => {
    const matchesBook = (entry.bookId || DEFAULT_BOOK_ID) === bookId;
    if (!matchesBook || entry.status === 'voided' || entry.isLocked) {
      return entry;
    }
    lockedCount += 1;
    const lockAudit: AuditLogEntry = {
      id: `audit_${Date.now()}_close_${lockedCount}`,
      timestamp: now,
      action: 'locked',
      description: `Historical entry stamped LOCKED during Close Book & Sign ritual by ${signedBy}.`,
      performedBy: signedBy,
    };
    return {
      ...entry,
      isLocked: true,
      auditStatus: 'Locked' as AuditStampStatus,
      auditTrail: [...(entry.auditTrail || []), lockAudit],
      updatedAt: now,
    };
  });

  if (lockedCount === 0) return 0;

  saveLocalEntries(userId, updatedEntries);
  for (const entry of updatedEntries) {
    if (entry.isLocked && entry.updatedAt === now) {
      persistEntryToCloud(userId, entry);
    }
  }
  emitSearchDataChanged();
  return lockedCount;
}

export async function getEntriesReferencingAccount(
  userId: string,
  accountId: string,
  _isDemo = false
): Promise<JournalEntry[]> {
  const entries = loadLocalEntries(userId);
  return entries.filter(
    (e) => e.lines && e.lines.some((l) => l.accountId === accountId)
  );
}
