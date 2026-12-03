import {
  collection,
  doc,
  getDocs,
  updateDoc,
  writeBatch,
  runTransaction,
  query,
  orderBy,
  where,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured, handleFirestoreError, OperationType } from '../config/firebase';
import { isLocalOnlyMode } from '../config/demoMode';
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

const DEMO_JOURNAL_STORAGE_KEY_PREFIX = 'e_accountant_journal_';
const DEMO_ACCOUNTS_STORAGE_KEY_PREFIX = 'e_accountant_accounts_';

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

function getDemoJournalKey(userId: string): string {
  return `${DEMO_JOURNAL_STORAGE_KEY_PREFIX}${userId}`;
}

function getDemoAccountsKey(userId: string): string {
  return `${DEMO_ACCOUNTS_STORAGE_KEY_PREFIX}${userId}`;
}

function loadDemoEntries(userId: string): JournalEntry[] {
  try {
    const raw = localStorage.getItem(getDemoJournalKey(userId));
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to load demo journal entries:', err);
  }
  return [];
}

function saveDemoEntries(userId: string, entries: JournalEntry[]): void {
  try {
    localStorage.setItem(getDemoJournalKey(userId), JSON.stringify(entries));
  } catch (err) {
    console.error('Failed to save demo journal entries:', err);
  }
}

function loadDemoAccounts(userId: string): Account[] {
  try {
    const raw = localStorage.getItem(getDemoAccountsKey(userId));
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to load demo accounts:', err);
  }
  return [];
}

function saveDemoAccounts(userId: string, accounts: Account[]): void {
  try {
    localStorage.setItem(getDemoAccountsKey(userId), JSON.stringify(accounts));
  } catch (err) {
    console.error('Failed to save demo accounts:', err);
  }
}

/**
 * Generate a sequential entry number in JE-YYYY-NNNN format for a given year.
 * Scans existing entries for that year to find max + 1.
 */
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

/**
 * Pure computation of journal stats from already-fetched entries (zero extra network calls).
 */
export function computeJournalStats(entries: JournalEntry[], entryDate?: string): JournalStatsSummary {
  const posted = entries.filter((e) => e.status === 'posted').length;
  const voided = entries.filter((e) => e.status === 'voided').length;
  const year = entryDate ? extractEntryYear(entryDate) : new Date().getFullYear();
  const nextEntryNumber = generateEntryNumber(entries, year);
  return { total: entries.length, posted, voided, nextEntryNumber };
}

/**
 * Compute integer-cent balance change for an account given a journal line.
 * - Debit-normal accounts: debit increases balance, credit decreases it.
 * - Credit-normal accounts: credit increases balance, debit decreases it.
 */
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

function toIsoString(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'object') {
    const maybeTs = val as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      return maybeTs.toDate().toISOString();
    }
    if (typeof maybeTs.seconds === 'number') {
      return new Date(maybeTs.seconds * 1000).toISOString();
    }
  }
  return String(val);
}

function sanitizeDescription(desc: string | undefined, fallback = 'Journal Entry'): string {
  const trimmed = (desc || '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, 300);
}

function mapFirestoreDocToEntry(id: string, data: Record<string, any>): JournalEntry {
  return {
    id,
    bookId: data.bookId || DEFAULT_BOOK_ID,
    entityId: data.entityId || undefined,
    entryNature: (data.entryNature as EntryNature) || 'operating',
    auditStatus: (data.auditStatus as AuditStampStatus) || (data.isLocked ? 'Locked' : 'Pending'),
    reversedEntryId: data.reversedEntryId || null,
    entryNumber: data.entryNumber || '',
    referenceNumber: data.referenceNumber || '',
    entryDate: toIsoString(data.entryDate).slice(0, 10) || String(data.entryDate || ''),
    payeeVendor: data.payeeVendor || '',
    description: data.description || '',
    notes: data.notes || '',
    transactionType: (data.transactionType as TransactionType) || undefined,
    categoryAccountId: data.categoryAccountId || undefined,
    receiptIds: Array.isArray(data.receiptIds) ? data.receiptIds : [],
    status: data.status,
    voidReason: data.voidReason || undefined,
    voidedAt: data.voidedAt ? toIsoString(data.voidedAt) : undefined,
    correctsEntryId: data.correctsEntryId || undefined,
    correctedByEntryId: data.correctedByEntryId || undefined,
    templateId: data.templateId || undefined,
    totalDebit: fromCents(toCents(data.totalDebit)),
    totalCredit: fromCents(toCents(data.totalCredit)),
    lineCount: data.lineCount || (Array.isArray(data.lines) ? data.lines.length : 0),
    lines: data.lines || [],
    attachmentUrl: data.attachmentUrl || null,
    attachmentName: data.attachmentName || null,
    isRecurring: data.isRecurring || false,
    recurringFrequency: data.recurringFrequency || undefined,
    autoReversalDate: data.autoReversalDate || null,
    currency: data.currency || 'USD',
    auditTrail: data.auditTrail || [],
    isLocked: data.isLocked || false,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

/**
 * Fetch all journal entries for a user, sorted by entryDate descending.
 * Never silently falls back to demo storage when Firestore reads fail.
 */
export async function getJournalEntries(
  userId: string,
  isDemo = false,
  bookId?: string
): Promise<JournalEntry[]> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const entries = loadDemoEntries(userId);
    const scoped = bookId
      ? entries.filter((e) => (e.bookId || DEFAULT_BOOK_ID) === bookId)
      : entries;
    return scoped.sort((a, b) => {
      const dateA = typeof a.entryDate === 'string' ? a.entryDate : '';
      const dateB = typeof b.entryDate === 'string' ? b.entryDate : '';
      return dateB.localeCompare(dateA);
    });
  }

  const path = `users/${userId}/journalEntries`;
  try {
    const journalRef = collection(db, 'users', userId, 'journalEntries');
    const q = query(journalRef, orderBy('entryDate', 'desc'));
    const snapshot = await getDocs(q);
    const entries: JournalEntry[] = [];
    snapshot.forEach((docSnap) => {
      entries.push(mapFirestoreDocToEntry(docSnap.id, docSnap.data()));
    });
    return bookId
      ? entries.filter((e) => (e.bookId || DEFAULT_BOOK_ID) === bookId)
      : entries;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Fetch journal entries affecting a specific account, filtered by optional date range.
 * Accepts optional preloadedEntries so callers using useBooksData avoid extra fetches.
 */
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

/**
 * Create a new journal entry with server-safe sequential numbering (by entryDate year)
 * and atomic integer-cent account balance updates inside a single transaction.
 */
export async function createJournalEntry(
  userId: string,
  entryData: CreateJournalEntryInput,
  isDemo = false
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

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const allEntries = loadDemoEntries(userId);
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

    const updatedEntries = [newEntry, ...allEntries];
    saveDemoEntries(userId, updatedEntries);

    if (targetStatus === 'posted') {
      const accounts = loadDemoAccounts(userId);
      const updatedAccounts = accounts.map((acc) => {
        let balanceCents = toCents(acc.currentBalance);
        for (const line of fullLines) {
          if (line.accountId === acc.id) {
            balanceCents += computeBalanceDeltaCents(acc, line);
          }
        }
        return { ...acc, currentBalance: fromCents(balanceCents), updatedAt: now };
      });
      saveDemoAccounts(userId, updatedAccounts);
    }

    emitSearchDataChanged();
    return newEntry;
  }

  const path = `users/${userId}/journalEntries/${entryId}`;
  try {
    const firestore = db;
    const totalDebit = fromCents(totalDebitCents);
    const totalCredit = fromCents(totalCreditCents);
    const uniqueAccountIds =
      targetStatus === 'posted'
        ? [...new Set(fullLines.map((l) => l.accountId).filter(Boolean))]
        : [];

    const createdEntry = await runTransaction(firestore, async (tx) => {
      // Phase 1: ALL reads before writes
      const counterRef = doc(firestore, 'users', userId, 'meta', `journalCounter-${entryYear}`);
      const counterSnap = await tx.get(counterRef);

      const accountSnaps = await Promise.all(
        uniqueAccountIds.map((accId) =>
          tx.get(doc(firestore, 'users', userId, 'accounts', accId))
        )
      );

      const nextSeq = counterSnap.exists()
        ? Math.max(1, Number(counterSnap.data()?.next || 1))
        : 1;
      const entryNumber = `JE-${entryYear}-${String(nextSeq).padStart(4, '0')}`;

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

      // Phase 2: ALL writes
      tx.set(
        counterRef,
        {
          next: nextSeq + 1,
          year: entryYear,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      const entryRef = doc(firestore, 'users', userId, 'journalEntries', entryId);
      const firestorePayload: Record<string, unknown> = {
        bookId: targetBookId,
        entityId: entryData.entityId || null,
        entryNature: entryData.entryNature || 'operating',
        auditStatus: 'Pending',
        reversedEntryId: entryData.reversedEntryId || null,
        entryNumber,
        referenceNumber: entryData.referenceNumber || '',
        entryDate: entryData.entryDate,
        payeeVendor: entryData.payeeVendor || '',
        description: safeDescription,
        notes: entryData.notes || '',
        transactionType: entryData.transactionType || null,
        categoryAccountId: entryData.categoryAccountId || null,
        receiptIds: boundedReceiptIds,
        status: targetStatus,
        totalDebit,
        totalCredit,
        lineCount: fullLines.length,
        lines: fullLines,
        accountIds: [...new Set(fullLines.map((l) => l.accountId).filter(Boolean))],
        attachmentUrl: entryData.attachmentUrl || null,
        attachmentName: entryData.attachmentName || null,
        isRecurring: entryData.isRecurring || false,
        recurringFrequency: entryData.recurringFrequency || null,
        autoReversalDate: entryData.autoReversalDate || null,
        currency,
        auditTrail: initialAudit,
        isLocked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (entryData.correctsEntryId) firestorePayload.correctsEntryId = entryData.correctsEntryId;
      if (entryData.templateId) firestorePayload.templateId = entryData.templateId;

      tx.set(entryRef, firestorePayload);

      if (targetStatus === 'posted') {
        accountSnaps.forEach((accSnap, idx) => {
          if (!accSnap.exists()) return;
          const accId = uniqueAccountIds[idx];
          const accData = accSnap.data() as Account;
          let balanceCents = toCents(typeof accData.currentBalance === 'number' ? accData.currentBalance : 0);
          for (const line of fullLines) {
            if (line.accountId === accId) {
              balanceCents += computeBalanceDeltaCents(accData, line);
            }
          }
          tx.update(accSnap.ref, {
            currentBalance: fromCents(balanceCents),
            updatedAt: serverTimestamp(),
          });
        });
      }

      const resultEntry: JournalEntry = {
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
      return resultEntry;
    });

    emitSearchDataChanged();
    return createdEntry;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Void a journal entry with a required reason.
 * Preserves the record, records voidReason + voidedAt, and reverses posted account balances in one transaction.
 */
export async function voidJournalEntry(
  userId: string,
  entryId: string,
  reason: string,
  isDemo = false
): Promise<void> {
  const trimmedReason = (reason || '').trim();
  if (!trimmedReason) {
    throw new Error('A void reason is required.');
  }

  const now = new Date().toISOString();

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const entries = loadDemoEntries(userId);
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
      const accounts = loadDemoAccounts(userId);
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
      saveDemoAccounts(userId, updatedAccounts);
    }

    const updatedEntries = entries.map((e) =>
      e.id === entryId
        ? {
            ...e,
            status: 'voided' as const,
            voidReason: trimmedReason,
            voidedAt: now,
            auditTrail: [...(e.auditTrail || []), voidAudit],
            updatedAt: now,
          }
        : e
    );
    saveDemoEntries(userId, updatedEntries);
    emitSearchDataChanged();
    return;
  }

  const path = `users/${userId}/journalEntries/${entryId}`;
  try {
    const firestore = db;
    await runTransaction(firestore, async (tx) => {
      const entryRef = doc(firestore, 'users', userId, 'journalEntries', entryId);
      const entrySnap = await tx.get(entryRef);
      if (!entrySnap.exists()) {
        throw new Error('Journal entry not found.');
      }

      const data = entrySnap.data();
      const entry = mapFirestoreDocToEntry(entrySnap.id, data);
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

      const entryLines = entry.lines || [];
      const uniqueAccountIds =
        entry.status === 'posted'
          ? [...new Set(entryLines.map((l) => l.accountId).filter(Boolean))]
          : [];

      const accSnaps = await Promise.all(
        uniqueAccountIds.map((accId) =>
          tx.get(doc(firestore, 'users', userId, 'accounts', accId))
        )
      );

      // Write phase
      tx.update(entryRef, {
        status: 'voided',
        voidReason: trimmedReason,
        voidedAt: now,
        updatedAt: serverTimestamp(),
      });

      if (entry.status === 'posted') {
        accSnaps.forEach((accSnap, idx) => {
          if (!accSnap.exists()) return;
          const accId = uniqueAccountIds[idx];
          const accData = accSnap.data() as Account;
          let balanceCents = toCents(typeof accData.currentBalance === 'number' ? accData.currentBalance : 0);
          for (const line of entryLines) {
            if (line.accountId === accId) {
              balanceCents -= computeBalanceDeltaCents(accData, line);
            }
          }
          tx.update(accSnap.ref, {
            currentBalance: fromCents(balanceCents),
            updatedAt: serverTimestamp(),
          });
        });
      }
    });

    emitSearchDataChanged();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Update ONLY non-financial metadata (description and notes) on a posted entry.
 * Posted amounts, accounts, and dates cannot be mutated in place.
 */
export async function updateJournalEntryMeta(
  userId: string,
  entryId: string,
  updates: { description: string; notes?: string },
  isDemo = false
): Promise<JournalEntry> {
  const safeDescription = sanitizeDescription(updates.description);
  const safeNotes = (updates.notes ?? '').slice(0, 1000);
  const now = new Date().toISOString();

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const entries = loadDemoEntries(userId);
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

    saveDemoEntries(
      userId,
      entries.map((e) => (e.id === entryId ? updatedEntry : e))
    );
    emitSearchDataChanged();
    return updatedEntry;
  }

  const path = `users/${userId}/journalEntries/${entryId}`;
  try {
    const firestore = db;
    const result = await runTransaction(firestore, async (tx) => {
      const entryRef = doc(firestore, 'users', userId, 'journalEntries', entryId);
      const entrySnap = await tx.get(entryRef);
      if (!entrySnap.exists()) throw new Error('Journal entry not found.');
      const existing = mapFirestoreDocToEntry(entrySnap.id, entrySnap.data());
      if (existing.status === 'voided') throw new Error('Cannot edit a voided journal entry.');
      if (existing.isLocked || existing.auditStatus === 'Locked') {
        throw new Error(`Entry ${existing.entryNumber} is stamped LOCKED.`);
      }

      const lockCheck = isDateInLockedPeriod(userId, existing.entryDate);
      if (lockCheck.locked) {
        throw new Error(lockCheck.reason || `Cannot edit entry in locked period (${existing.entryDate}).`);
      }

      tx.update(entryRef, {
        description: safeDescription,
        notes: safeNotes,
        updatedAt: serverTimestamp(),
      });

      return {
        ...existing,
        description: safeDescription,
        notes: safeNotes,
        updatedAt: now,
      };
    });

    emitSearchDataChanged();
    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Correct a posted journal entry in ONE atomic transaction:
 * voids the original entry (voidReason: 'Corrected', correctedByEntryId: newEntryId),
 * creates the replacement entry (correctsEntryId: entryId) with a new server-safe entryNumber,
 * and applies the net integer-cent balance adjustment across all affected accounts.
 */
export async function correctJournalEntry(
  userId: string,
  entryId: string,
  newData: Omit<CreateJournalEntryInput, 'status' | 'correctsEntryId'>,
  isDemo = false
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

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const entries = loadDemoEntries(userId);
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

    const accounts = loadDemoAccounts(userId);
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

    saveDemoAccounts(userId, updatedAccounts);
    saveDemoEntries(userId, updatedEntries);
    emitSearchDataChanged();
    return replacementEntry;
  }

  const path = `users/${userId}/journalEntries/${entryId}`;
  try {
    const firestore = db;
    const totalDebit = fromCents(totalDebitCents);
    const totalCredit = fromCents(totalCreditCents);

    const replacement = await runTransaction(firestore, async (tx) => {
      const oldRef = doc(firestore, 'users', userId, 'journalEntries', entryId);
      const oldSnap = await tx.get(oldRef);
      if (!oldSnap.exists()) throw new Error('Journal entry not found.');

      const existing = mapFirestoreDocToEntry(oldSnap.id, oldSnap.data());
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

      const counterRef = doc(firestore, 'users', userId, 'meta', `journalCounter-${newYear}`);
      const counterSnap = await tx.get(counterRef);

      const oldLines = existing.lines || [];
      const impactedIds = [
        ...new Set([...oldLines, ...fullLines].map((l) => l.accountId).filter(Boolean)),
      ];

      const accSnaps = await Promise.all(
        impactedIds.map((accId) =>
          tx.get(doc(firestore, 'users', userId, 'accounts', accId))
        )
      );

      const nextSeq = counterSnap.exists()
        ? Math.max(1, Number(counterSnap.data()?.next || 1))
        : 1;
      const newEntryNumber = `JE-${newYear}-${String(nextSeq).padStart(4, '0')}`;

      const createAudit: AuditLogEntry = {
        id: `audit_${Date.now()}_cc`,
        timestamp: now,
        action: 'corrected',
        description: `Replacement entry ${newEntryNumber} corrects ${existing.entryNumber} (${formatMoney(totalDebit, currency)}).`,
        performedBy: 'Current User',
      };

      // Write phase
      tx.set(
        counterRef,
        {
          next: nextSeq + 1,
          year: newYear,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      tx.update(oldRef, {
        status: 'voided',
        voidReason: 'Corrected',
        voidedAt: now,
        correctedByEntryId: newEntryId,
        updatedAt: serverTimestamp(),
      });

      const newRef = doc(firestore, 'users', userId, 'journalEntries', newEntryId);
      const targetBookId = newData.bookId || existing.bookId || DEFAULT_BOOK_ID;
      const firestorePayload: Record<string, unknown> = {
        bookId: targetBookId,
        entityId: (newData.entityId ?? existing.entityId) || null,
        entryNature: newData.entryNature || existing.entryNature || 'operating',
        auditStatus: 'Pending',
        reversedEntryId: newData.reversedEntryId ?? existing.reversedEntryId ?? null,
        correctsEntryId: entryId,
        entryNumber: newEntryNumber,
        referenceNumber: newData.referenceNumber || '',
        entryDate: newData.entryDate,
        payeeVendor: newData.payeeVendor ?? existing.payeeVendor ?? '',
        description: safeDescription,
        notes: newData.notes || '',
        transactionType: (newData.transactionType ?? existing.transactionType) || null,
        categoryAccountId: (newData.categoryAccountId ?? existing.categoryAccountId) || null,
        receiptIds: boundedReceiptIds,
        status: 'posted',
        totalDebit,
        totalCredit,
        lineCount: fullLines.length,
        lines: fullLines,
        accountIds: [...new Set(fullLines.map((l) => l.accountId).filter(Boolean))],
        attachmentUrl: newData.attachmentUrl !== undefined ? newData.attachmentUrl : (existing.attachmentUrl ?? null),
        attachmentName: newData.attachmentName !== undefined ? newData.attachmentName : (existing.attachmentName ?? null),
        isRecurring: newData.isRecurring || false,
        recurringFrequency: newData.recurringFrequency || null,
        autoReversalDate: newData.autoReversalDate || null,
        currency,
        auditTrail: [createAudit],
        isLocked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (newData.templateId ?? existing.templateId) {
        firestorePayload.templateId = newData.templateId ?? existing.templateId;
      }

      tx.set(newRef, firestorePayload);

      accSnaps.forEach((accSnap, idx) => {
        if (!accSnap.exists()) return;
        const accId = impactedIds[idx];
        const accData = accSnap.data() as Account;
        let balanceCents = toCents(typeof accData.currentBalance === 'number' ? accData.currentBalance : 0);
        for (const l of oldLines) {
          if (l.accountId === accId) balanceCents -= computeBalanceDeltaCents(accData, l);
        }
        for (const l of fullLines) {
          if (l.accountId === accId) balanceCents += computeBalanceDeltaCents(accData, l);
        }
        tx.update(accSnap.ref, {
          currentBalance: fromCents(balanceCents),
          updatedAt: serverTimestamp(),
        });
      });

      const replacementEntry: JournalEntry = {
        id: newEntryId,
        bookId: targetBookId,
        entityId: newData.entityId ?? existing.entityId,
        entryNature: newData.entryNature || existing.entryNature || 'operating',
        auditStatus: 'Pending',
        reversedEntryId: newData.reversedEntryId ?? existing.reversedEntryId ?? null,
        correctsEntryId: entryId,
        templateId: newData.templateId ?? existing.templateId,
        entryNumber: newEntryNumber,
        referenceNumber: newData.referenceNumber || '',
        entryDate: newData.entryDate,
        payeeVendor: newData.payeeVendor ?? existing.payeeVendor ?? '',
        description: safeDescription,
        notes: newData.notes || '',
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
        isRecurring: newData.isRecurring || false,
        recurringFrequency: newData.recurringFrequency,
        autoReversalDate: newData.autoReversalDate || null,
        currency,
        auditTrail: [createAudit],
        isLocked: false,
        createdAt: now,
        updatedAt: now,
      };
      return replacementEntry;
    });

    emitSearchDataChanged();
    return replacement;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Update an unposted draft journal entry (and optionally promote it to posted).
 * Strictly rejects entries whose current status is NOT 'draft'.
 */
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

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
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
      const accounts = loadDemoAccounts(userId);
      const updatedAccounts = accounts.map((acc) => {
        let balanceCents = toCents(acc.currentBalance);
        for (const line of fullLines) {
          if (line.accountId === acc.id) {
            balanceCents += computeBalanceDeltaCents(acc, line);
          }
        }
        return { ...acc, currentBalance: fromCents(balanceCents), updatedAt: now };
      });
      saveDemoAccounts(userId, updatedAccounts);
    }

    saveDemoEntries(
      userId,
      entries.map((e) => (e.id === entryId ? updatedEntry : e))
    );
    emitSearchDataChanged();
    return updatedEntry;
  }

  // In Firebase mode, drafts are kept local until posted, or if promoted to posted create via transaction + delete draft.
  const created = await createJournalEntry(
    userId,
    {
      bookId: existing.bookId,
      entityId: existing.entityId,
      entryNature: updates.entryNature ?? existing.entryNature,
      reversedEntryId: existing.reversedEntryId,
      entryDate: checkDate,
      referenceNumber: updates.referenceNumber ?? existing.referenceNumber,
      payeeVendor: updates.payeeVendor ?? existing.payeeVendor,
      description: safeDescription,
      notes: updates.notes ?? existing.notes,
      transactionType: updates.transactionType ?? existing.transactionType,
      categoryAccountId: updates.categoryAccountId ?? existing.categoryAccountId,
      receiptIds: boundedReceiptIds,
      status: nextStatus,
      lines: fullLines,
      attachmentUrl: updates.attachmentUrl ?? existing.attachmentUrl,
      attachmentName: updates.attachmentName ?? existing.attachmentName,
      isRecurring: updates.isRecurring ?? existing.isRecurring,
      recurringFrequency: updates.recurringFrequency ?? existing.recurringFrequency,
      autoReversalDate: updates.autoReversalDate ?? existing.autoReversalDate,
      currency,
    },
    isDemo
  );
  await deleteDraftJournalEntry(userId, entryId, isDemo);
  return created;
}

/**
 * Attach supporting receipts to an existing entry (local/demo workspace helper).
 */
export async function attachReceiptsToJournalEntry(
  userId: string,
  entryId: string,
  payload: { receiptIds: string[]; attachmentUrl?: string | null; attachmentName?: string | null },
  isDemo = false
): Promise<void> {
  const now = new Date().toISOString();
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const entries = loadDemoEntries(userId);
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
    saveDemoEntries(userId, updated);
    emitSearchDataChanged();
    return;
  }

  const entryRef = doc(db, 'users', userId, 'journalEntries', entryId);
  await updateDoc(entryRef, {
    receiptIds: payload.receiptIds.slice(0, 10),
    attachmentUrl: payload.attachmentUrl ?? null,
    attachmentName: payload.attachmentName ?? null,
    updatedAt: serverTimestamp(),
  });
  emitSearchDataChanged();
}

/**
 * Delete an unposted draft journal entry.
 */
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

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    saveDemoEntries(
      userId,
      entries.filter((e) => e.id !== entryId)
    );
    emitSearchDataChanged();
    return;
  }

  const path = `users/${userId}/journalEntries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'journalEntries', entryId));
    emitSearchDataChanged();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Update formal AJE / entry audit stamp status ('Pending' | 'Verified' | 'Locked').
 */
export async function updateEntryAuditStatus(
  userId: string,
  entryId: string,
  auditStatus: AuditStampStatus,
  performedBy = 'Practitioner',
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

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    saveDemoEntries(
      userId,
      entries.map((e) => (e.id === entryId ? updatedEntry : e))
    );
    emitSearchDataChanged();
    return updatedEntry;
  }

  const batch = writeBatch(db);
  const ref = doc(db, 'users', userId, 'journalEntries', entryId);
  batch.update(ref, {
    auditStatus,
    isLocked: auditStatus === 'Locked',
    auditTrail: nextAuditTrail,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  emitSearchDataChanged();
  return updatedEntry;
}

/**
 * Lock all historical entries inside a closed journal book during the Close Book & Sign ritual.
 */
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

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    saveDemoEntries(userId, updatedEntries);
    emitSearchDataChanged();
    return lockedCount;
  }

  const batch = writeBatch(db);
  for (const entry of updatedEntries) {
    const orig = allEntries.find((e) => e.id === entry.id);
    if (orig && !orig.isLocked && entry.isLocked) {
      const ref = doc(db, 'users', userId, 'journalEntries', entry.id);
      batch.update(ref, {
        isLocked: true,
        auditStatus: 'Locked',
        auditTrail: entry.auditTrail,
        updatedAt: serverTimestamp(),
      });
    }
  }
  await batch.commit();
  emitSearchDataChanged();
  return lockedCount;
}

/**
 * Fetch journal entries that reference a specific account (for ledger and delete guard).
 * Throws on Firestore error instead of silently returning empty array.
 */
export async function getEntriesReferencingAccount(
  userId: string,
  accountId: string,
  isDemo = false
): Promise<JournalEntry[]> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const entries = loadDemoEntries(userId);
    return entries.filter(
      (e) => e.lines && e.lines.some((l) => l.accountId === accountId)
    );
  }

  const path = `users/${userId}/journalEntries`;
  try {
    const journalRef = collection(db, 'users', userId, 'journalEntries');
    const q = query(journalRef, where('accountIds', 'array-contains', accountId));
    const snapshot = await getDocs(q);
    const entries: JournalEntry[] = [];
    snapshot.forEach((docSnap) => {
      entries.push(mapFirestoreDocToEntry(docSnap.id, docSnap.data()));
    });
    return entries;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
