import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';
import { isLocalOnlyMode } from '../config/demoMode';
import { Account, inferAccountSubtype } from '../types/account';
import { COARule, CustomPageLayout, EntityBook, JournalBook } from '../types/book';
import { JournalEntry } from '../types/journal';
import { BookReceipt } from '../types/receipt';
import { RecurringSchedule } from '../types/recurring';
import { getAccounts, repairBalances } from './accountService';
import {
  DEFAULT_BOOK_ID,
  getBooks,
  getCoaRules,
  getEntities,
  getPageLayouts,
} from './bookService';
import { getPeriodLocks, PeriodLock, savePeriodLocks } from './closingService';
import { getJournalEntries } from './journalService';
import { getReceipts } from './receiptService';
import { getRecurringSchedules } from './recurringService';
import { emitSearchDataChanged } from '../hooks/useSearchIndex';
import { extractEntryYear, todayLocalISO } from '../utils/dates';
import { fromCents, toCents } from '../utils/money';
import {
  type DateFormatPreference,
  getFiscalYearStartMonth,
  getPreferredCurrency,
  getPreferredDateFormat,
  normalizeCurrencyCode,
  normalizeDateFormat,
  normalizeFiscalMonth,
  saveUserPreferencesToFirestore,
  setFiscalYearStartMonth,
  setPreferredCurrency,
  setPreferredDateFormat,
} from '../utils/userPreferences';

export type BackupRestoreMode = 'merge' | 'replace';

export interface WorkspaceBackupV2 {
  version: 2;
  exportedAt: string;
  sourceMode: 'cloud' | 'demo' | 'local';
  userId: string;
  userLabel: string;
  preferences?: {
    currency?: string;
    fiscalYearStartMonth?: number;
    dateFormat?: DateFormatPreference;
  };
  data: {
    entities: EntityBook[];
    books: JournalBook[];
    accounts: Account[];
    journalEntries: JournalEntry[];
    receipts: BookReceipt[];
    coaRules: COARule[];
    pageLayouts: CustomPageLayout[];
    recurringSchedules: RecurringSchedule[];
    periodLocks: PeriodLock[];
    metaCounters: Record<string, { next: number; year?: number }>;
  };
}

export interface ParsedBackupSummary {
  payload: WorkspaceBackupV2;
  counts: {
    entities: number;
    books: number;
    accounts: number;
    entries: number;
    receipts: number;
    coaRules: number;
    pageLayouts: number;
    recurringSchedules: number;
    periodLocks: number;
  };
}

function isCloudSession(isDemo: boolean): boolean {
  return !isDemo && !isLocalOnlyMode() && isFirebaseConfigured && Boolean(db);
}

function sanitizeDocId(rawId: unknown, fallbackPrefix: string, index: number): string {
  if (typeof rawId === 'string') {
    const trimmed = rawId.trim();
    if (/^[a-zA-Z0-9_-]{1,128}$/.test(trimmed)) {
      return trimmed;
    }
  }
  return `${fallbackPrefix}_${Date.now()}_${index}`;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

function buildMetaCountersFromEntries(
  entries: JournalEntry[]
): Record<string, { next: number; year: number }> {
  const counters: Record<string, { next: number; year: number }> = {};
  for (const entry of entries) {
    const year = extractEntryYear(entry.entryDate);
    const key = `journalCounter-${year}`;
    const match = /(\d+)$/.exec(entry.entryNumber || '');
    const seq = match ? parseInt(match[1], 10) : 0;
    const prev = counters[key]?.next || 1;
    counters[key] = {
      year,
      next: Math.max(prev, seq + 1),
    };
  }
  return counters;
}

export async function exportWorkspaceBackup(
  userId: string,
  userLabel: string,
  isDemo = false
): Promise<WorkspaceBackupV2> {
  const [
    entities,
    books,
    accounts,
    journalEntries,
    receipts,
    coaRules,
    pageLayouts,
  ] = await Promise.all([
    getEntities(userId, isDemo),
    getBooks(userId, isDemo),
    getAccounts(userId, isDemo),
    getJournalEntries(userId, isDemo),
    getReceipts(userId, isDemo),
    getCoaRules(userId, undefined, isDemo),
    getPageLayouts(userId, undefined, isDemo),
  ]);
  const recurringSchedules = await getRecurringSchedules(userId, accounts, isDemo);

  const periodLocks = getPeriodLocks(userId);
  let metaCounters: Record<string, { next: number; year?: number }> =
    buildMetaCountersFromEntries(journalEntries);

  if (isCloudSession(isDemo) && db) {
    try {
      const metaSnap = await getDocs(collection(db, 'users', userId, 'meta'));
      metaSnap.forEach((docSnap) => {
        const d = docSnap.data() as { next?: unknown; year?: unknown };
        if (typeof d.next === 'number' && d.next >= 1) {
          metaCounters[docSnap.id] = {
            next: d.next,
            ...(typeof d.year === 'number' ? { year: d.year } : {}),
          };
        }
      });
    } catch {
      // Keep inferred counters if meta read fails
    }
  } else if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const rawMeta = window.localStorage.getItem(`e_accountant_journal_meta_${userId}`);
      if (rawMeta) {
        const parsedMeta = JSON.parse(rawMeta) as Record<string, { next: number; year?: number }>;
        if (parsedMeta && typeof parsedMeta === 'object') {
          metaCounters = { ...metaCounters, ...parsedMeta };
        }
      }
    } catch {
      // ignore malformed local meta
    }
  }

  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    sourceMode: isDemo ? 'demo' : isLocalOnlyMode() || !isFirebaseConfigured ? 'local' : 'cloud',
    userId,
    userLabel,
    preferences: {
      currency: getPreferredCurrency(),
      fiscalYearStartMonth: getFiscalYearStartMonth(),
      dateFormat: getPreferredDateFormat(),
    },
    data: {
      entities,
      books,
      accounts,
      journalEntries,
      receipts,
      coaRules,
      pageLayouts,
      recurringSchedules,
      periodLocks,
      metaCounters,
    },
  };
}

export async function downloadWorkspaceBackup(
  userId: string,
  userLabel: string,
  isDemo = false
): Promise<WorkspaceBackupV2> {
  const backup = await exportWorkspaceBackup(userId, userLabel, isDemo);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `e-accountant-backup-${todayLocalISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  return backup;
}

function asArray<T>(val: unknown, fieldName: string): T[] {
  if (val === undefined || val === null) return [];
  if (!Array.isArray(val)) {
    throw new Error(`Invalid backup format: "${fieldName}" must be an array.`);
  }
  return val as T[];
}

export function parseWorkspaceBackup(jsonText: string): ParsedBackupSummary {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid backup file format.');
  }

  const obj = raw as Record<string, unknown>;
  let payload: WorkspaceBackupV2;

  if (obj.version === 2 && obj.data && typeof obj.data === 'object') {
    const data = obj.data as Record<string, unknown>;
    const entities = asArray<EntityBook>(data.entities, 'entities');
    const books = asArray<JournalBook>(data.books, 'books');
    const accounts = asArray<Account>(data.accounts, 'accounts');
    const journalEntries = asArray<JournalEntry>(data.journalEntries, 'journalEntries');
    const receipts = asArray<BookReceipt>(data.receipts, 'receipts');
    const coaRules = asArray<COARule>(data.coaRules, 'coaRules');
    const pageLayouts = asArray<CustomPageLayout>(data.pageLayouts, 'pageLayouts');
    const recurringSchedules = asArray<RecurringSchedule>(
      data.recurringSchedules,
      'recurringSchedules'
    );
    const periodLocks = asArray<PeriodLock>(data.periodLocks, 'periodLocks');
    const metaCounters =
      data.metaCounters && typeof data.metaCounters === 'object'
        ? (data.metaCounters as Record<string, { next: number; year?: number }>)
        : buildMetaCountersFromEntries(journalEntries);

    payload = {
      version: 2,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      sourceMode:
        obj.sourceMode === 'cloud' || obj.sourceMode === 'demo' || obj.sourceMode === 'local'
          ? obj.sourceMode
          : 'cloud',
      userId: typeof obj.userId === 'string' ? obj.userId : '',
      userLabel: typeof obj.userLabel === 'string' ? obj.userLabel : '',
      preferences:
        obj.preferences && typeof obj.preferences === 'object'
          ? (obj.preferences as WorkspaceBackupV2['preferences'])
          : undefined,
      data: {
        entities,
        books,
        accounts,
        journalEntries,
        receipts,
        coaRules,
        pageLayouts,
        recurringSchedules,
        periodLocks,
        metaCounters,
      },
    };
  } else if (obj.stores && typeof obj.stores === 'object') {
    // Support legacy v1 local backup format
    const stores = obj.stores as Record<string, unknown>;
    const entities = asArray<EntityBook>(stores['e_accountant_entities_'], 'entities');
    const books = asArray<JournalBook>(stores['e_accountant_books_'], 'books');
    const accounts = asArray<Account>(stores['e_accountant_accounts_'], 'accounts');
    const journalEntries = asArray<JournalEntry>(stores['e_accountant_journal_'], 'journalEntries');
    const receipts = asArray<BookReceipt>(stores['e_accountant_receipts_'], 'receipts');
    const coaRules = asArray<COARule>(stores['e_accountant_coa_rules_'], 'coaRules');
    const pageLayouts = asArray<CustomPageLayout>(
      stores['e_accountant_page_layouts_'],
      'pageLayouts'
    );
    const recurringSchedules = asArray<RecurringSchedule>(
      stores['e_accountant_recurring_'],
      'recurringSchedules'
    );
    const periodLocks = asArray<PeriodLock>(stores['e_accountant_period_locks_'], 'periodLocks');

    payload = {
      version: 2,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      sourceMode: 'local',
      userId: typeof obj.userId === 'string' ? obj.userId : '',
      userLabel: typeof obj.userLabel === 'string' ? obj.userLabel : '',
      data: {
        entities,
        books,
        accounts,
        journalEntries,
        receipts,
        coaRules,
        pageLayouts,
        recurringSchedules,
        periodLocks,
        metaCounters: buildMetaCountersFromEntries(journalEntries),
      },
    };
  } else {
    throw new Error('Unrecognized backup format. Expected an e-Accountant JSON backup.');
  }

  for (const acc of payload.data.accounts) {
    if (!acc || typeof acc.name !== 'string' || typeof acc.type !== 'string') {
      throw new Error('Invalid account record found in backup.');
    }
  }
  for (const entry of payload.data.journalEntries) {
    if (!entry || typeof entry.description !== 'string' || !Array.isArray(entry.lines)) {
      throw new Error('Invalid journal entry record found in backup.');
    }
  }

  return {
    payload,
    counts: {
      entities: payload.data.entities.length,
      books: payload.data.books.length,
      accounts: payload.data.accounts.length,
      entries: payload.data.journalEntries.length,
      receipts: payload.data.receipts.length,
      coaRules: payload.data.coaRules.length,
      pageLayouts: payload.data.pageLayouts.length,
      recurringSchedules: payload.data.recurringSchedules.length,
      periodLocks: payload.data.periodLocks.length,
    },
  };
}

async function deleteDocRefsInBatches(refs: DocumentReference[]): Promise<void> {
  if (!db || refs.length === 0) return;
  const CHUNK = 400;
  for (let i = 0; i < refs.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + CHUNK)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

export async function importWorkspaceBackup(
  userId: string,
  parsed: ParsedBackupSummary,
  mode: BackupRestoreMode,
  isDemo = false
): Promise<{ importedCounts: ParsedBackupSummary['counts'] }> {
  const { data, preferences } = parsed.payload;

  // Normalize IDs & subtypes consistently
  const normalizedAccounts: Account[] = data.accounts.map((acc, idx) => ({
    ...acc,
    id: sanitizeDocId(acc.id, 'acc', idx),
    bookId: acc.bookId || DEFAULT_BOOK_ID,
    subtype: acc.subtype || inferAccountSubtype(acc.code || '', acc.name, acc.type),
    currentBalance: fromCents(toCents(acc.currentBalance)),
    status: acc.status === 'archived' ? 'archived' : 'active',
  }));

  const normalizedEntities: EntityBook[] = data.entities.map((ent, idx) => ({
    ...ent,
    id: sanitizeDocId(ent.id, 'ent', idx),
    baseCurrency: ent.baseCurrency || 'USD',
  }));

  const normalizedBooks: JournalBook[] = data.books.map((book, idx) => ({
    ...book,
    id: sanitizeDocId(book.id, 'book', idx),
    entityId: sanitizeDocId(book.entityId, 'ent', idx),
  }));

  const normalizedEntries: JournalEntry[] = data.journalEntries.map((entry, idx) => ({
    ...entry,
    id: sanitizeDocId(entry.id, 'je', idx),
    bookId: entry.bookId || DEFAULT_BOOK_ID,
    totalDebit: fromCents(toCents(entry.totalDebit)),
    totalCredit: fromCents(toCents(entry.totalCredit)),
  }));

  const normalizedReceipts: BookReceipt[] = data.receipts.map((rec, idx) => ({
    ...rec,
    id: sanitizeDocId(rec.id, 'rcpt', idx),
    bookId: sanitizeDocId(rec.bookId || DEFAULT_BOOK_ID, 'book', idx),
  }));

  const normalizedRules: COARule[] = data.coaRules.map((rule, idx) => ({
    ...rule,
    id: sanitizeDocId(rule.id, 'rule', idx),
    entityId: sanitizeDocId(rule.entityId, 'ent', idx),
  }));

  const normalizedLayouts: CustomPageLayout[] = data.pageLayouts.map((layout, idx) => ({
    ...layout,
    id: sanitizeDocId(layout.id, 'layout', idx),
    bookId: sanitizeDocId(layout.bookId || DEFAULT_BOOK_ID, 'book', idx),
  }));

  const normalizedSchedules: RecurringSchedule[] = data.recurringSchedules.map((sch, idx) => ({
    ...sch,
    id: sanitizeDocId(sch.id, 'rec', idx),
  }));

  if (!isCloudSession(isDemo)) {
    const readArr = <T>(prefix: string): T[] => {
      try {
        const raw = localStorage.getItem(`${prefix}${userId}`);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) return arr as T[];
        }
      } catch {
        // ignore malformed cache
      }
      return [];
    };

    const writeArr = <T>(prefix: string, items: T[]) => {
      localStorage.setItem(`${prefix}${userId}`, JSON.stringify(items));
    };

    if (mode === 'replace') {
      writeArr('e_accountant_entities_', normalizedEntities);
      writeArr('e_accountant_books_', normalizedBooks);
      writeArr('e_accountant_accounts_', normalizedAccounts);
      writeArr('e_accountant_journal_', normalizedEntries);
      writeArr('e_accountant_receipts_', normalizedReceipts);
      writeArr('e_accountant_coa_rules_', normalizedRules);
      writeArr('e_accountant_page_layouts_', normalizedLayouts);
      writeArr('e_accountant_recurring_', normalizedSchedules);
      savePeriodLocks(userId, data.periodLocks);
      localStorage.setItem(
        `e_accountant_journal_meta_${userId}`,
        JSON.stringify(data.metaCounters || buildMetaCountersFromEntries(normalizedEntries))
      );
    } else {
      const mergedEntries = mergeById(readArr<JournalEntry>('e_accountant_journal_'), normalizedEntries);
      writeArr('e_accountant_entities_', mergeById(readArr<EntityBook>('e_accountant_entities_'), normalizedEntities));
      writeArr('e_accountant_books_', mergeById(readArr<JournalBook>('e_accountant_books_'), normalizedBooks));
      writeArr('e_accountant_accounts_', mergeById(readArr<Account>('e_accountant_accounts_'), normalizedAccounts));
      writeArr('e_accountant_journal_', mergedEntries);
      writeArr('e_accountant_receipts_', mergeById(readArr<BookReceipt>('e_accountant_receipts_'), normalizedReceipts));
      writeArr('e_accountant_coa_rules_', mergeById(readArr<COARule>('e_accountant_coa_rules_'), normalizedRules));
      writeArr('e_accountant_page_layouts_', mergeById(readArr<CustomPageLayout>('e_accountant_page_layouts_'), normalizedLayouts));
      writeArr('e_accountant_recurring_', mergeById(readArr<RecurringSchedule>('e_accountant_recurring_'), normalizedSchedules));
      savePeriodLocks(userId, mergeById(getPeriodLocks(userId), data.periodLocks));
      localStorage.setItem(
        `e_accountant_journal_meta_${userId}`,
        JSON.stringify(buildMetaCountersFromEntries(mergedEntries))
      );
    }

    if (preferences?.currency) {
      setPreferredCurrency(normalizeCurrencyCode(preferences.currency), false);
    }
    if (preferences?.fiscalYearStartMonth) {
      setFiscalYearStartMonth(normalizeFiscalMonth(preferences.fiscalYearStartMonth), false);
    }
    if (preferences?.dateFormat) {
      setPreferredDateFormat(normalizeDateFormat(preferences.dateFormat), false);
    }

    await repairBalances(userId, isDemo);
    emitSearchDataChanged();
    return { importedCounts: parsed.counts };
  }

  // Firebase Cloud Restore
  if (!db) {
    throw new Error('Firebase Firestore is not initialized.');
  }

  if (mode === 'replace') {
    // 1. Delete books FIRST because Firestore rules permit posted/voided entry deletion only when its parent book does not exist
    const [
      booksSnap,
      entriesSnap,
      accountsSnap,
      receiptsSnap,
      entitiesSnap,
      rulesSnap,
      layoutsSnap,
      recurringSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'users', userId, 'books')),
      getDocs(collection(db, 'users', userId, 'journalEntries')),
      getDocs(collection(db, 'users', userId, 'accounts')),
      getDocs(collection(db, 'users', userId, 'receipts')),
      getDocs(collection(db, 'users', userId, 'entities')),
      getDocs(collection(db, 'users', userId, 'coaRules')),
      getDocs(collection(db, 'users', userId, 'pageLayouts')),
      getDocs(collection(db, 'users', userId, 'recurringSchedules')),
    ]);

    await deleteDocRefsInBatches(booksSnap.docs.map((d) => d.ref));
    await deleteDocRefsInBatches([
      ...entriesSnap.docs.map((d) => d.ref),
      ...accountsSnap.docs.map((d) => d.ref),
      ...receiptsSnap.docs.map((d) => d.ref),
      ...entitiesSnap.docs.map((d) => d.ref),
      ...rulesSnap.docs.map((d) => d.ref),
      ...layoutsSnap.docs.map((d) => d.ref),
      ...recurringSnap.docs.map((d) => d.ref),
    ]);
  }

  // 2. Write non-entry collections cleanly in batches
  const writeItems = async (colName: string, items: Array<{ id: string }>, sanitize: (item: any) => Record<string, unknown>) => {
    if (!db || items.length === 0) return;
    const CHUNK = 350;
    for (let i = 0; i < items.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const item of items.slice(i, i + CHUNK)) {
        const ref = doc(db, 'users', userId, colName, item.id);
        batch.set(ref, stripUndefined(sanitize(item)));
      }
      await batch.commit();
    }
  };

  await writeItems('entities', normalizedEntities, (e: EntityBook) => ({
    ...e,
    updatedAt: serverTimestamp(),
    createdAt: e.createdAt || serverTimestamp(),
  }));

  await writeItems('books', normalizedBooks, (b: JournalBook) => ({
    ...b,
    bookType: b.bookType || 'general',
    revisionStatus: b.revisionStatus || 'Unadjusted',
    updatedAt: serverTimestamp(),
    createdAt: b.createdAt || serverTimestamp(),
  }));

  await writeItems('accounts', normalizedAccounts, (a: Account) => ({
    bookId: a.bookId || DEFAULT_BOOK_ID,
    entityId: a.entityId || null,
    code: a.code || '',
    name: a.name,
    type: a.type,
    subtype: a.subtype || inferAccountSubtype(a.code || '', a.name, a.type),
    normalBalance: a.normalBalance,
    parentAccountId: a.parentAccountId || null,
    status: a.status || 'active',
    currentBalance: fromCents(toCents(a.currentBalance)),
    description: a.description || '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await writeItems('receipts', normalizedReceipts, (r: BookReceipt) => ({
    ...r,
    bookId: r.bookId || DEFAULT_BOOK_ID,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await writeItems('coaRules', normalizedRules, (rule: COARule) => ({
    ...rule,
  }));

  await writeItems('pageLayouts', normalizedLayouts, (layout: CustomPageLayout) => ({
    ...layout,
    paperSize: layout.paperSize === 'a4' ? 'a4' : 'letter',
  }));

  await writeItems('recurringSchedules', normalizedSchedules, (sch: RecurringSchedule) => ({
    ...sch,
  }));

  // 3. Write journal entries respecting Firestore immutability rules:
  // Rules require create status == 'posted'; voided entries must be created as 'posted' then transitioned to 'voided'.
  for (const entry of normalizedEntries) {
    if (entry.status === 'draft') continue;
    if (!Array.isArray(entry.lines) || entry.lines.length < 2) continue;
    if (toCents(entry.totalDebit) <= 0 || toCents(entry.totalDebit) !== toCents(entry.totalCredit)) {
      continue;
    }

    const entryRef = doc(db, 'users', userId, 'journalEntries', entry.id);
    const accountIds = Array.from(new Set(entry.lines.map((l) => l.accountId).filter(Boolean)));

    const postedDoc = stripUndefined({
      bookId: entry.bookId || DEFAULT_BOOK_ID,
      entityId: entry.entityId || null,
      entryNumber: entry.entryNumber || `JE-${extractEntryYear(entry.entryDate)}-0001`,
      entryNature: entry.entryNature || 'operating',
      reversedEntryId: entry.reversedEntryId || null,
      correctsEntryId: entry.correctsEntryId || null,
      templateId: entry.templateId || null,
      entryDate: entry.entryDate || todayLocalISO(),
      referenceNumber: entry.referenceNumber || '',
      payeeVendor: entry.payeeVendor || '',
      description: entry.description.slice(0, 300),
      notes: (entry.notes || '').slice(0, 2000),
      transactionType: entry.transactionType || null,
      categoryAccountId: entry.categoryAccountId || null,
      receiptIds: Array.isArray(entry.receiptIds) ? entry.receiptIds.slice(0, 10) : [],
      status: 'posted',
      lines: entry.lines,
      accountIds,
      totalDebit: fromCents(toCents(entry.totalDebit)),
      totalCredit: fromCents(toCents(entry.totalCredit)),
      attachmentUrl: entry.attachmentUrl || null,
      attachmentName: entry.attachmentName || null,
      currency: entry.currency || 'USD',
      auditStatus: entry.auditStatus || 'Pending',
      isLocked: Boolean(entry.isLocked),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(entryRef, postedDoc);

    if (entry.status === 'voided') {
      await updateDoc(entryRef, {
        status: 'voided',
        voidReason: (entry.voidReason || 'Restored voided entry').slice(0, 500),
        voidedAt: entry.voidedAt || new Date().toISOString(),
        updatedAt: serverTimestamp(),
        ...(entry.correctedByEntryId ? { correctedByEntryId: entry.correctedByEntryId } : {}),
      });
    }
  }

  // 4. Update meta counters
  const countersToSave =
    mode === 'replace'
      ? data.metaCounters && Object.keys(data.metaCounters).length > 0
        ? data.metaCounters
        : buildMetaCountersFromEntries(normalizedEntries)
      : buildMetaCountersFromEntries(await getJournalEntries(userId, false));

  for (const [metaId, counter] of Object.entries(countersToSave)) {
    const safeId = sanitizeDocId(metaId, 'journalCounter', 0);
    await setDoc(doc(db, 'users', userId, 'meta', safeId), {
      next: Math.max(1, Math.trunc(counter.next || 1)),
      ...(counter.year ? { year: counter.year } : {}),
    });
  }

  savePeriodLocks(
    userId,
    mode === 'replace' ? data.periodLocks : mergeById(getPeriodLocks(userId), data.periodLocks)
  );

  // 5. Apply preferences & recompute account balances strictly from posted entries
  const prefPatch: {
    baseCurrency?: string;
    fiscalYearStartMonth?: number;
    dateFormat?: DateFormatPreference;
  } = {};
  if (preferences?.currency) {
    prefPatch.baseCurrency = setPreferredCurrency(preferences.currency, false);
  }
  if (preferences?.fiscalYearStartMonth) {
    prefPatch.fiscalYearStartMonth = setFiscalYearStartMonth(
      preferences.fiscalYearStartMonth,
      false
    );
  }
  if (preferences?.dateFormat) {
    prefPatch.dateFormat = setPreferredDateFormat(preferences.dateFormat, false);
  }
  if (Object.keys(prefPatch).length > 0) {
    await saveUserPreferencesToFirestore(userId, prefPatch);
  }

  await repairBalances(userId, false);
  emitSearchDataChanged();
  return { importedCounts: parsed.counts };
}
