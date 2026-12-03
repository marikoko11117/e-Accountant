import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  type DocumentReference,
} from 'firebase/firestore';
import { db, isFirebaseConfigured, handleFirestoreError, OperationType } from '../config/firebase';
import { clearDemoMockDatabases, isLocalOnlyMode } from '../config/demoMode';
import {
  EntityBook,
  JournalBook,
  BookStage,
  BookType,
  RevisionStatus,
  COARule,
  CustomPageLayout,
  CpaReviewComment,
} from '../types/book';
import { emitSearchDataChanged } from '../hooks/useSearchIndex';

export const DEFAULT_ENTITY_ID = 'entity_demo_studio';
export const DEFAULT_BOOK_ID = 'book_default_fy2026';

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

const ENTITIES_KEY = (uid: string) => `e_accountant_entities_${uid}`;
const BOOKS_KEY = (uid: string) => `e_accountant_books_${uid}`;
const RULES_KEY = (uid: string) => `e_accountant_coa_rules_${uid}`;
const LAYOUTS_KEY = (uid: string) => `e_accountant_page_layouts_${uid}`;
const ACCOUNTS_KEY = (uid: string) => `e_accountant_accounts_${uid}`;
const JOURNAL_KEY = (uid: string) => `e_accountant_journal_${uid}`;
const RECEIPTS_KEY = (uid: string) => `e_accountant_receipts_${uid}`;

export function purgeInitialDemoSeedData(): void {
  clearDemoMockDatabases();
}

function createDefaultEntities(): EntityBook[] {
  return [];
}

function createDefaultBooks(): JournalBook[] {
  return [];
}

function createDefaultCoaRules(): COARule[] {
  return [];
}

function loadLocal<T>(key: string, fallbackFactory: () => T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    const seeded = fallbackFactory();
    if (seeded.length > 0) {
      localStorage.setItem(key, JSON.stringify(seeded));
    }
    return seeded;
  } catch {
    return fallbackFactory();
  }
}

function saveLocal<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch (err) {
    console.error('Failed saving local book store:', err);
  }
}

// ---------- Entities ----------

export async function getEntities(userId: string, isDemo = false): Promise<EntityBook[]> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    return loadLocal(ENTITIES_KEY(userId), createDefaultEntities);
  }

  const path = `users/${userId}/entities`;
  try {
    const snap = await getDocs(collection(db, 'users', userId, 'entities'));
    if (snap.empty) {
      return [];
    }
    const list: EntityBook[] = [];
    snap.forEach((d) => {
      const data = d.data();
      list.push({
        id: d.id,
        name: data.name,
        legalType: data.legalType || 'LLC',
        industry: data.industry || 'Small Business',
        fiscalYearStart: data.fiscalYearStart || '01-01',
        baseCurrency: data.baseCurrency || 'USD',
        spineColor: data.spineColor || '#5c67e6',
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      });
    });
    return list;
  } catch (err) {
    console.warn('Firestore entities read fallback:', err);
    if (!isDemo) {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Fallback smoothly if demo or offline
      }
    }
    return loadLocal(ENTITIES_KEY(userId), createDefaultEntities);
  }
}

export async function createEntity(
  userId: string,
  data: {
    name: string;
    legalType: EntityBook['legalType'];
    industry: string;
    fiscalYearStart: string;
    baseCurrency: string;
    spineColor: string;
  },
  isDemo = false
): Promise<EntityBook> {
  const now = new Date().toISOString();
  const id = `entity_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanData = {
    name: data.name,
    legalType: data.legalType,
    industry: data.industry,
    fiscalYearStart: data.fiscalYearStart,
    baseCurrency: data.baseCurrency,
    spineColor: data.spineColor,
  };
  const newEntity: EntityBook = {
    id,
    ...cleanData,
    createdAt: now,
    updatedAt: now,
  };

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const existing = loadLocal(ENTITIES_KEY(userId), createDefaultEntities);
    const updated = [...existing, newEntity];
    saveLocal(ENTITIES_KEY(userId), updated);
    emitSearchDataChanged();
    return newEntity;
  }

  const path = `users/${userId}/entities/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'entities', id), {
      ...cleanData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    emitSearchDataChanged();
    return newEntity;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---------- Journal Books (Sub-Books) ----------

export async function getBooks(userId: string, isDemo = false): Promise<JournalBook[]> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    return loadLocal(BOOKS_KEY(userId), createDefaultBooks);
  }

  try {
    const snap = await getDocs(collection(db, 'users', userId, 'books'));
    if (snap.empty) {
      return [];
    }
    const list: JournalBook[] = [];
    snap.forEach((d) => {
      const data = d.data();
      list.push({
        id: d.id,
        entityId: data.entityId,
        title: data.title,
        periodLabel: data.periodLabel || 'FY 2026',
        bookType: data.bookType || 'general',
        currentStage: data.currentStage || 'journal',
        revisionNumber: typeof data.revisionNumber === 'number' ? data.revisionNumber : 1,
        revisionStatus: data.revisionStatus || 'Unadjusted',
        revisionHistory: data.revisionHistory || [],
        pagePrefix: data.pagePrefix || 'J',
        signedBy: data.signedBy || undefined,
        signedRole: data.signedRole || undefined,
        signedAt: data.signedAt ? toIsoString(data.signedAt) : undefined,
        signatureNote: data.signatureNote || undefined,
        signatureStampCode: data.signatureStampCode || undefined,
        cpaReviewApproved: Boolean(data.cpaReviewApproved),
        cpaReviewerName: data.cpaReviewerName || undefined,
        cpaReviewedAt: data.cpaReviewedAt ? toIsoString(data.cpaReviewedAt) : undefined,
        cpaComments: Array.isArray(data.cpaComments) ? data.cpaComments : [],
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      });
    });
    return list;
  } catch (err) {
    console.warn('Firestore books read fallback:', err);
    return loadLocal(BOOKS_KEY(userId), createDefaultBooks);
  }
}

export async function createJournalBook(
  userId: string,
  data: {
    entityId: string;
    title: string;
    periodLabel: string;
    bookType: BookType;
    pagePrefix?: string;
    authorName?: string;
  },
  isDemo = false
): Promise<JournalBook> {
  const now = new Date().toISOString();
  const id = `book_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const prefixMap: Record<BookType, string> = {
    general: 'J',
    sales: 'SJ',
    purchases: 'PJ',
    cash: 'C',
    adjusting: 'AJ',
  };

  const newBook: JournalBook = {
    id,
    entityId: data.entityId,
    title: data.title.trim(),
    periodLabel: data.periodLabel.trim() || 'FY 2026',
    bookType: data.bookType,
    currentStage: 'journal',
    revisionNumber: 1,
    revisionStatus: 'Unadjusted',
    pagePrefix: data.pagePrefix || prefixMap[data.bookType] || 'J',
    revisionHistory: [
      {
        revisionNumber: 1,
        status: 'Unadjusted',
        note: `Created ${data.title.trim()} sub-book.`,
        timestamp: now,
        author: data.authorName || 'Bookkeeper',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const existing = loadLocal(BOOKS_KEY(userId), createDefaultBooks);
    const updated = [...existing, newBook];
    saveLocal(BOOKS_KEY(userId), updated);
    emitSearchDataChanged();
    return newBook;
  }

  const path = `users/${userId}/books/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'books', id), {
      ...stripUndefined(newBook),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    emitSearchDataChanged();
    return newBook;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateBookStageAndRevision(
  userId: string,
  bookId: string,
  updates: {
    currentStage?: BookStage;
    revisionNumber?: number;
    revisionStatus?: RevisionStatus;
    revisionNote?: string;
    authorName?: string;
  },
  isDemo = false
): Promise<JournalBook | null> {
  const now = new Date().toISOString();
  const books = await getBooks(userId, isDemo);
  const existing = books.find((b) => b.id === bookId);
  if (!existing) return null;

  const nextRevisionNumber = updates.revisionNumber ?? existing.revisionNumber;
  const nextStatus = updates.revisionStatus ?? existing.revisionStatus;
  const nextHistory = [...(existing.revisionHistory || [])];

  if (updates.revisionNote || updates.revisionStatus || updates.revisionNumber) {
    nextHistory.unshift({
      revisionNumber: nextRevisionNumber,
      status: nextStatus,
      note: updates.revisionNote || `Status updated to Revision ${nextRevisionNumber} · ${nextStatus}`,
      timestamp: now,
      author: updates.authorName || 'Bookkeeper',
    });
  }

  const updatedBook: JournalBook = {
    ...existing,
    currentStage: updates.currentStage ?? existing.currentStage,
    revisionNumber: nextRevisionNumber,
    revisionStatus: nextStatus,
    revisionHistory: nextHistory.slice(0, 20),
    updatedAt: now,
  };

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const updatedList = books.map((b) => (b.id === bookId ? updatedBook : b));
    saveLocal(BOOKS_KEY(userId), updatedList);
    emitSearchDataChanged();
    return updatedBook;
  }

  const path = `users/${userId}/books/${bookId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'books', bookId), {
      currentStage: updatedBook.currentStage,
      revisionNumber: updatedBook.revisionNumber,
      revisionStatus: updatedBook.revisionStatus,
      revisionHistory: updatedBook.revisionHistory,
      updatedAt: serverTimestamp(),
    });
    emitSearchDataChanged();
    return updatedBook;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function signAndCloseBook(
  userId: string,
  bookId: string,
  signature: {
    signedBy: string;
    signedRole: 'Owner / Proprietor' | 'Reviewing CPA';
    signatureNote: string;
    signatureStampCode: string;
  },
  isDemo = false
): Promise<JournalBook | null> {
  const now = new Date().toISOString();
  const books = await getBooks(userId, isDemo);
  const existing = books.find((b) => b.id === bookId);
  if (!existing) return null;

  const nextRevisionNumber = (existing.revisionNumber || 1) + 1;
  const noteText = signature.signatureNote.trim()
    ? `Stamped CLOSED & SIGNED by ${signature.signedBy} (${signature.signedRole}) — ${signature.signatureNote.trim()}`
    : `Stamped CLOSED & SIGNED by ${signature.signedBy} (${signature.signedRole}). Seal ${signature.signatureStampCode}.`;

  const nextHistory = [
    {
      revisionNumber: nextRevisionNumber,
      status: 'Closed' as RevisionStatus,
      note: noteText,
      timestamp: now,
      author: signature.signedBy,
    },
    ...(existing.revisionHistory || []),
  ].slice(0, 20);

  const updatedBook: JournalBook = {
    ...existing,
    revisionNumber: nextRevisionNumber,
    revisionStatus: 'Closed',
    signedBy: signature.signedBy,
    signedRole: signature.signedRole,
    signedAt: now,
    signatureNote: signature.signatureNote.trim(),
    signatureStampCode: signature.signatureStampCode,
    revisionHistory: nextHistory,
    updatedAt: now,
  };

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    saveLocal(
      BOOKS_KEY(userId),
      books.map((b) => (b.id === bookId ? updatedBook : b))
    );
    emitSearchDataChanged();
    return updatedBook;
  }

  const path = `users/${userId}/books/${bookId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'books', bookId), {
      revisionNumber: updatedBook.revisionNumber,
      revisionStatus: 'Closed',
      signedBy: updatedBook.signedBy || '',
      signedRole: updatedBook.signedRole || 'Owner / Proprietor',
      signedAt: now,
      signatureNote: updatedBook.signatureNote || '',
      signatureStampCode: updatedBook.signatureStampCode || '',
      revisionHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
    emitSearchDataChanged();
    return updatedBook;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addCpaReviewComment(
  userId: string,
  bookId: string,
  comment: Omit<CpaReviewComment, 'id' | 'timestamp'>,
  isDemo = false
): Promise<JournalBook | null> {
  const now = new Date().toISOString();
  const books = await getBooks(userId, isDemo);
  const existing = books.find((b) => b.id === bookId);
  if (!existing) return null;

  const newComment: CpaReviewComment = {
    ...comment,
    id: `cpa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: now,
    resolved: false,
  };
  const nextComments = [newComment, ...(existing.cpaComments || [])].slice(0, 50);
  const updatedBook: JournalBook = {
    ...existing,
    cpaComments: nextComments,
    updatedAt: now,
  };

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    saveLocal(
      BOOKS_KEY(userId),
      books.map((b) => (b.id === bookId ? updatedBook : b))
    );
    return updatedBook;
  }

  const path = `users/${userId}/books/${bookId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'books', bookId), {
      cpaComments: nextComments,
      updatedAt: serverTimestamp(),
    });
    return updatedBook;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function approveBookCpaReview(
  userId: string,
  bookId: string,
  reviewerName: string,
  isDemo = false
): Promise<JournalBook | null> {
  const now = new Date().toISOString();
  const books = await getBooks(userId, isDemo);
  const existing = books.find((b) => b.id === bookId);
  if (!existing) return null;

  const nextHistory = [
    {
      revisionNumber: existing.revisionNumber,
      status: existing.revisionStatus,
      note: `Trial Balance reviewed & approved by ${reviewerName}.`,
      timestamp: now,
      author: reviewerName,
    },
    ...(existing.revisionHistory || []),
  ].slice(0, 20);

  const updatedBook: JournalBook = {
    ...existing,
    cpaReviewApproved: true,
    cpaReviewerName: reviewerName,
    cpaReviewedAt: now,
    revisionHistory: nextHistory,
    updatedAt: now,
  };

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    saveLocal(
      BOOKS_KEY(userId),
      books.map((b) => (b.id === bookId ? updatedBook : b))
    );
    return updatedBook;
  }

  const path = `users/${userId}/books/${bookId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'books', bookId), {
      cpaReviewApproved: true,
      cpaReviewerName: reviewerName,
      cpaReviewedAt: now,
      revisionHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
    return updatedBook;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------- COA Prediction Rules ----------

export async function getCoaRules(userId: string, entityId?: string, isDemo = false): Promise<COARule[]> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const all = loadLocal(RULES_KEY(userId), createDefaultCoaRules);
    return entityId ? all.filter((r) => r.entityId === entityId) : all;
  }

  try {
    const snap = await getDocs(collection(db, 'users', userId, 'coaRules'));
    const list: COARule[] = [];
    snap.forEach((d) => {
      const data = d.data();
      list.push({
        id: d.id,
        entityId: data.entityId,
        keyword: data.keyword,
        debitAccountId: data.debitAccountId,
        debitAccountCode: data.debitAccountCode,
        debitAccountName: data.debitAccountName,
        creditAccountId: data.creditAccountId,
        creditAccountCode: data.creditAccountCode,
        creditAccountName: data.creditAccountName,
        defaultMemo: data.defaultMemo || '',
        hitCount: typeof data.hitCount === 'number' ? data.hitCount : 0,
        createdAt: toIsoString(data.createdAt),
      });
    });
    return entityId ? list.filter((r) => r.entityId === entityId) : list;
  } catch (err) {
    console.warn('Firestore COA rules fallback:', err);
    const all = loadLocal(RULES_KEY(userId), createDefaultCoaRules);
    return entityId ? all.filter((r) => r.entityId === entityId) : all;
  }
}

export async function saveCoaRule(
  userId: string,
  ruleData: Omit<COARule, 'id' | 'hitCount' | 'createdAt'>,
  isDemo = false
): Promise<COARule> {
  const now = new Date().toISOString();
  const id = `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const newRule: COARule = {
    ...ruleData,
    keyword: ruleData.keyword.trim().toLowerCase(),
    id,
    hitCount: 1,
    createdAt: now,
  };

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const all = loadLocal(RULES_KEY(userId), createDefaultCoaRules);
    const updated = [newRule, ...all];
    saveLocal(RULES_KEY(userId), updated);
    return newRule;
  }

  const path = `users/${userId}/coaRules/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'coaRules', id), {
      ...stripUndefined(newRule),
      createdAt: serverTimestamp(),
    });
    return newRule;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCoaRule(userId: string, ruleId: string, isDemo = false): Promise<void> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const all = loadLocal(RULES_KEY(userId), createDefaultCoaRules);
    saveLocal(
      RULES_KEY(userId),
      all.filter((r) => r.id !== ruleId)
    );
    return;
  }

  const path = `users/${userId}/coaRules/${ruleId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'coaRules', ruleId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Custom Page Layouts for PDF Export Studio ----------

export async function getPageLayouts(
  userId: string,
  bookId?: string,
  isDemo = false
): Promise<CustomPageLayout[]> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const all = loadLocal<CustomPageLayout>(LAYOUTS_KEY(userId), () => []);
    return bookId ? all.filter((l) => l.bookId === bookId) : all;
  }

  try {
    const snap = await getDocs(collection(db, 'users', userId, 'pageLayouts'));
    const list: CustomPageLayout[] = [];
    snap.forEach((d) => {
      const data = d.data();
      if (!bookId || data.bookId === bookId) {
        list.push({
          id: d.id,
          bookId: data.bookId,
          title: data.title,
          paperSize: data.paperSize || 'letter',
          includeReceipts: Boolean(data.includeReceipts),
          pages: data.pages || [],
          updatedAt: toIsoString(data.updatedAt),
        });
      }
    });
    return list;
  } catch (err) {
    console.warn('Firestore pageLayouts fallback:', err);
    const all = loadLocal<CustomPageLayout>(LAYOUTS_KEY(userId), () => []);
    return bookId ? all.filter((l) => l.bookId === bookId) : all;
  }
}

export async function savePageLayout(
  userId: string,
  layout: Omit<CustomPageLayout, 'id' | 'updatedAt'> & { id?: string },
  isDemo = false
): Promise<CustomPageLayout> {
  const now = new Date().toISOString();
  const id = layout.id || `layout_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const saved: CustomPageLayout = {
    ...layout,
    id,
    updatedAt: now,
  };

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const all = loadLocal<CustomPageLayout>(LAYOUTS_KEY(userId), () => []);
    const exists = all.some((l) => l.id === id);
    const updated = exists ? all.map((l) => (l.id === id ? saved : l)) : [saved, ...all];
    saveLocal(LAYOUTS_KEY(userId), updated);
    return saved;
  }

  const path = `users/${userId}/pageLayouts/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'pageLayouts', id), {
      ...stripUndefined(saved),
      updatedAt: serverTimestamp(),
    });
    return saved;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------- Book & Entity Deletion ----------

export interface BookDeleteSummary {
  entriesCount: number;
  accountsCount: number;
  receiptsCount: number;
}

function clearLocalBookUiState(userId: string, bookId: string): void {
  try {
    localStorage.removeItem(`e_accountant_panel_${userId}_${bookId}_receipts`);
    localStorage.removeItem(`e_accountant_panel_${userId}_${bookId}_notes`);
    localStorage.removeItem(`e_accountant_notes_${userId}_${bookId}`);
  } catch {
    // ignore storage errors
  }
}

async function deleteDocRefsInBatches(refs: DocumentReference[]): Promise<void> {
  if (!db || refs.length === 0) return;
  const CHUNK_SIZE = 450;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const chunk = refs.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

export async function getBookDeleteSummary(
  userId: string,
  bookId: string,
  isDemo = false
): Promise<BookDeleteSummary> {
  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const entries = loadLocal<{ bookId?: string }>(JOURNAL_KEY(userId), () => []);
    const accounts = loadLocal<{ bookId?: string }>(ACCOUNTS_KEY(userId), () => []);
    const receipts = loadLocal<{ bookId?: string }>(RECEIPTS_KEY(userId), () => []);
    return {
      entriesCount: entries.filter((e) => (e.bookId || DEFAULT_BOOK_ID) === bookId).length,
      accountsCount: accounts.filter((a) => (a.bookId || DEFAULT_BOOK_ID) === bookId).length,
      receiptsCount: receipts.filter((r) => (r.bookId || DEFAULT_BOOK_ID) === bookId).length,
    };
  }

  try {
    const [entriesSnap, accountsSnap, receiptsSnap] = await Promise.all([
      getDocs(collection(db, 'users', userId, 'journalEntries')),
      getDocs(collection(db, 'users', userId, 'accounts')),
      getDocs(collection(db, 'users', userId, 'receipts')),
    ]);
    let entriesCount = 0;
    let accountsCount = 0;
    let receiptsCount = 0;
    entriesSnap.forEach((d) => {
      if ((d.data().bookId || DEFAULT_BOOK_ID) === bookId) entriesCount++;
    });
    accountsSnap.forEach((d) => {
      if ((d.data().bookId || DEFAULT_BOOK_ID) === bookId) accountsCount++;
    });
    receiptsSnap.forEach((d) => {
      if ((d.data().bookId || DEFAULT_BOOK_ID) === bookId) receiptsCount++;
    });
    return { entriesCount, accountsCount, receiptsCount };
  } catch {
    return { entriesCount: 0, accountsCount: 0, receiptsCount: 0 };
  }
}

export async function deleteJournalBook(
  userId: string,
  bookId: string,
  isDemo = false
): Promise<void> {
  clearLocalBookUiState(userId, bookId);

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const books = loadLocal<JournalBook>(BOOKS_KEY(userId), createDefaultBooks);
    saveLocal(
      BOOKS_KEY(userId),
      books.filter((b) => b.id !== bookId)
    );

    const entries = loadLocal<{ bookId?: string }>(JOURNAL_KEY(userId), () => []);
    saveLocal(
      JOURNAL_KEY(userId),
      entries.filter((e) => (e.bookId || DEFAULT_BOOK_ID) !== bookId)
    );

    const accounts = loadLocal<{ bookId?: string }>(ACCOUNTS_KEY(userId), () => []);
    saveLocal(
      ACCOUNTS_KEY(userId),
      accounts.filter((a) => (a.bookId || DEFAULT_BOOK_ID) !== bookId)
    );

    const receipts = loadLocal<{ bookId?: string }>(RECEIPTS_KEY(userId), () => []);
    saveLocal(
      RECEIPTS_KEY(userId),
      receipts.filter((r) => (r.bookId || DEFAULT_BOOK_ID) !== bookId)
    );

    const layouts = loadLocal<CustomPageLayout>(LAYOUTS_KEY(userId), () => []);
    saveLocal(
      LAYOUTS_KEY(userId),
      layouts.filter((l) => l.bookId !== bookId)
    );

    const { repairBalances } = await import('./accountService');
    await repairBalances(userId, true);
    emitSearchDataChanged();
    return;
  }

  const path = `users/${userId}/books/${bookId}`;
  try {
    // Delete the book document first so Firestore rules permit cleaning up posted/voided entries in this book.
    await deleteDoc(doc(db, 'users', userId, 'books', bookId));

    const [entriesSnap, accountsSnap, receiptsSnap, layoutsSnap] = await Promise.all([
      getDocs(collection(db, 'users', userId, 'journalEntries')),
      getDocs(collection(db, 'users', userId, 'accounts')),
      getDocs(collection(db, 'users', userId, 'receipts')),
      getDocs(collection(db, 'users', userId, 'pageLayouts')),
    ]);

    const refsToDelete: DocumentReference[] = [];
    entriesSnap.forEach((d) => {
      if ((d.data().bookId || DEFAULT_BOOK_ID) === bookId) refsToDelete.push(d.ref);
    });
    accountsSnap.forEach((d) => {
      if ((d.data().bookId || DEFAULT_BOOK_ID) === bookId) refsToDelete.push(d.ref);
    });
    receiptsSnap.forEach((d) => {
      if ((d.data().bookId || DEFAULT_BOOK_ID) === bookId) refsToDelete.push(d.ref);
    });
    layoutsSnap.forEach((d) => {
      if (d.data().bookId === bookId) refsToDelete.push(d.ref);
    });

    await deleteDocRefsInBatches(refsToDelete);

    const { repairBalances } = await import('./accountService');
    await repairBalances(userId, false);
    emitSearchDataChanged();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteEntityBook(
  userId: string,
  entityId: string,
  isDemo = false
): Promise<void> {
  const books = await getBooks(userId, isDemo);
  const childBooks = books.filter((b) => b.entityId === entityId);
  for (const b of childBooks) {
    await deleteJournalBook(userId, b.id, isDemo);
  }

  if (isDemo || isLocalOnlyMode() || !isFirebaseConfigured || !db) {
    const entities = loadLocal<EntityBook>(ENTITIES_KEY(userId), createDefaultEntities);
    saveLocal(
      ENTITIES_KEY(userId),
      entities.filter((e) => e.id !== entityId)
    );
    const rules = loadLocal<COARule>(RULES_KEY(userId), createDefaultCoaRules);
    saveLocal(
      RULES_KEY(userId),
      rules.filter((r) => r.entityId !== entityId)
    );
    emitSearchDataChanged();
    return;
  }

  const path = `users/${userId}/entities/${entityId}`;
  try {
    const rulesSnap = await getDocs(collection(db, 'users', userId, 'coaRules'));
    const refsToDelete: DocumentReference[] = [doc(db, 'users', userId, 'entities', entityId)];
    rulesSnap.forEach((d) => {
      if (d.data().entityId === entityId) refsToDelete.push(d.ref);
    });
    await deleteDocRefsInBatches(refsToDelete);
    emitSearchDataChanged();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
