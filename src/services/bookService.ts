import { clearDemoMockDatabases } from '../config/demoMode';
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

export async function getEntities(userId: string, _isDemo = false): Promise<EntityBook[]> {
  return loadLocal(ENTITIES_KEY(userId), createDefaultEntities);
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
  _isDemo = false
): Promise<EntityBook> {
  const now = new Date().toISOString();
  const id = `entity_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const newEntity: EntityBook = {
    id,
    name: data.name,
    legalType: data.legalType,
    industry: data.industry,
    fiscalYearStart: data.fiscalYearStart,
    baseCurrency: data.baseCurrency,
    spineColor: data.spineColor,
    createdAt: now,
    updatedAt: now,
  };

  const existing = loadLocal(ENTITIES_KEY(userId), createDefaultEntities);
  saveLocal(ENTITIES_KEY(userId), [...existing, newEntity]);
  emitSearchDataChanged();
  return newEntity;
}

// ---------- Journal Books (Sub-Books) ----------

export async function getBooks(userId: string, _isDemo = false): Promise<JournalBook[]> {
  return loadLocal(BOOKS_KEY(userId), createDefaultBooks);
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
  _isDemo = false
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

  const existing = loadLocal(BOOKS_KEY(userId), createDefaultBooks);
  saveLocal(BOOKS_KEY(userId), [...existing, newBook]);
  emitSearchDataChanged();
  return newBook;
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

  saveLocal(
    BOOKS_KEY(userId),
    books.map((b) => (b.id === bookId ? updatedBook : b))
  );
  emitSearchDataChanged();
  return updatedBook;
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

  saveLocal(
    BOOKS_KEY(userId),
    books.map((b) => (b.id === bookId ? updatedBook : b))
  );
  emitSearchDataChanged();
  return updatedBook;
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

  saveLocal(
    BOOKS_KEY(userId),
    books.map((b) => (b.id === bookId ? updatedBook : b))
  );
  return updatedBook;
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

  saveLocal(
    BOOKS_KEY(userId),
    books.map((b) => (b.id === bookId ? updatedBook : b))
  );
  return updatedBook;
}

// ---------- COA Prediction Rules ----------

export async function getCoaRules(userId: string, entityId?: string, _isDemo = false): Promise<COARule[]> {
  const all = loadLocal(RULES_KEY(userId), createDefaultCoaRules);
  return entityId ? all.filter((r) => r.entityId === entityId) : all;
}

export async function saveCoaRule(
  userId: string,
  ruleData: Omit<COARule, 'id' | 'hitCount' | 'createdAt'>,
  _isDemo = false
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

  const all = loadLocal(RULES_KEY(userId), createDefaultCoaRules);
  saveLocal(RULES_KEY(userId), [newRule, ...all]);
  return newRule;
}

export async function deleteCoaRule(userId: string, ruleId: string, _isDemo = false): Promise<void> {
  const all = loadLocal(RULES_KEY(userId), createDefaultCoaRules);
  saveLocal(
    RULES_KEY(userId),
    all.filter((r) => r.id !== ruleId)
  );
}

// ---------- Custom Page Layouts for PDF Export Studio ----------

export async function getPageLayouts(
  userId: string,
  bookId?: string,
  _isDemo = false
): Promise<CustomPageLayout[]> {
  const all = loadLocal<CustomPageLayout>(LAYOUTS_KEY(userId), () => []);
  return bookId ? all.filter((l) => l.bookId === bookId) : all;
}

export async function savePageLayout(
  userId: string,
  layout: Omit<CustomPageLayout, 'id' | 'updatedAt'> & { id?: string },
  _isDemo = false
): Promise<CustomPageLayout> {
  const now = new Date().toISOString();
  const id = layout.id || `layout_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const saved: CustomPageLayout = {
    ...layout,
    id,
    updatedAt: now,
  };

  const all = loadLocal<CustomPageLayout>(LAYOUTS_KEY(userId), () => []);
  const exists = all.some((l) => l.id === id);
  const updated = exists ? all.map((l) => (l.id === id ? saved : l)) : [saved, ...all];
  saveLocal(LAYOUTS_KEY(userId), updated);
  return saved;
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

export async function getBookDeleteSummary(
  userId: string,
  bookId: string,
  _isDemo = false
): Promise<BookDeleteSummary> {
  const entries = loadLocal<{ bookId?: string }>(JOURNAL_KEY(userId), () => []);
  const accounts = loadLocal<{ bookId?: string }>(ACCOUNTS_KEY(userId), () => []);
  const receipts = loadLocal<{ bookId?: string }>(RECEIPTS_KEY(userId), () => []);
  return {
    entriesCount: entries.filter((e) => (e.bookId || DEFAULT_BOOK_ID) === bookId).length,
    accountsCount: accounts.filter((a) => (a.bookId || DEFAULT_BOOK_ID) === bookId).length,
    receiptsCount: receipts.filter((r) => (r.bookId || DEFAULT_BOOK_ID) === bookId).length,
  };
}

export async function deleteJournalBook(
  userId: string,
  bookId: string,
  isDemo = false
): Promise<void> {
  clearLocalBookUiState(userId, bookId);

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
  await repairBalances(userId, isDemo);
  emitSearchDataChanged();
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
}
