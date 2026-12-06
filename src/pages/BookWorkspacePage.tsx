import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Loader2,
  FileText,
  BookOpen,
  FileSpreadsheet,
  ListChecks,
  Columns,
  ShieldCheck,
  Receipt,
  StickyNote,
  HelpCircle,
  X,
  CheckCircle2,
  Scale,
  Save,
  Trash2,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { JournalDraftProvider, useJournalDraft } from '../context/JournalDraftContext';
import { Account, ACCOUNT_TYPE_CONFIG } from '../types/account';
import { JournalEntry, JournalLine, AuditStampStatus } from '../types/journal';
import { BookReceipt } from '../types/receipt';
import {
  EntityBook,
  JournalBook,
  BookStage,
  RevisionStatus,
  COARule,
  CustomPageLayout,
} from '../types/book';
import {
  getEntities,
  getBooks,
  createJournalBook,
  updateBookStageAndRevision,
  signAndCloseBook,
  addCpaReviewComment,
  approveBookCpaReview,
  getCoaRules,
  saveCoaRule,
  deleteCoaRule,
  getPageLayouts,
  savePageLayout,
  getBookDeleteSummary,
  deleteJournalBook,
  BookDeleteSummary,
  DEFAULT_BOOK_ID,
} from '../services/bookService';
import {
  getAccounts,
  createAccount,
  seedSimpleAccounts,
} from '../services/accountService';
import {
  getJournalEntries,
  createJournalEntry,
  updateDraftJournalEntry,
  updateJournalEntryMeta,
  correctJournalEntry,
  attachReceiptsToJournalEntry,
  deleteDraftJournalEntry,
  updateEntryAuditStatus,
  lockHistoricalBookEntries,
  generateEntryNumber,
} from '../services/journalService';
import {
  getReceipts,
  createReceipt,
  updateReceipt,
  deleteReceipt,
} from '../services/receiptService';
import {
  buildClosingEntryPlan,
  computeTrialBalance,
  isPermanentAccount,
} from '../utils/financialCalculations';
import { BookWorkspaceHeader } from '../components/book/BookWorkspaceHeader';
import { TransactionsView } from '../components/book/TransactionsView';
import { NewTransactionModal, NewTransactionFormResult } from '../components/book/NewTransactionModal';
import { ReceiptUploadModal } from '../components/book/ReceiptUploadModal';
import { ReceiptTrayPanel } from '../components/book/ReceiptTrayPanel';
import { BookNotesPanel } from '../components/book/BookNotesPanel';
import { JournalEntryWorkspace } from '../components/book/DeepDiveJournalMode';
import { PhysicalJournalBookMode } from '../components/book/PhysicalJournalBookMode';
import { ExportPageStudio } from '../components/book/ExportPageStudio';
import { LedgerBookTab } from '../components/book/LedgerBookTab';
import { TrialBalanceTab } from '../components/book/TrialBalanceTab';
import { FinancialHealthTab } from '../components/book/FinancialHealthTab';
import { DigitalSignatureModal } from '../components/book/DigitalSignatureModal';
import { CPAReviewPanel } from '../components/book/CPAReviewPanel';
import { DockablePanel, PanelLayoutState } from '../components/workspace/DockablePanel';
import { WorkspaceToastStack, ToastMessage } from '../components/workspace/WorkspaceToast';
import { ResponsiveDualPane, useMediaQuery } from '../components/layout/ResponsiveLayoutEngine';
import { formatMoney } from '../utils/formatMoney';
import { getPreferredCurrency, toCents } from '../utils/money';
import { todayLocalISO } from '../utils/dates';
import { Modal } from '../components/common/Modal';

type JournalSubView =
  | 'transactions'
  | 'journal-entry'
  | 'physical-book'
  | 'export-studio'
  | 'split-entry';

const SPLIT_TOOLTIP_SEEN_KEY = 'e_accountant_split_entry_tooltip_seen';

const DEFAULT_RECEIPT_TRAY_LAYOUT: PanelLayoutState = {
  dock: 'right',
  minimized: true,
  closed: false,
  x: 24,
  y: 24,
  width: 340,
};

const DEFAULT_NOTES_LAYOUT: PanelLayoutState = {
  dock: 'right',
  minimized: false,
  closed: true,
  x: 40,
  y: 80,
  width: 320,
};

const BookWorkspaceInner: React.FC<{ bookId: string }> = ({ bookId }) => {
  const { user, isDemo } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    draft,
    replaceDraft,
    resetDraft,
    populateFromTransaction,
    isBalanced,
    totalDebit,
    difference,
  } = useJournalDraft();

  const workspaceContainerRef = useRef<HTMLDivElement | null>(null);
  const promptedUploadForBookRef = useRef<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [entity, setEntity] = useState<EntityBook | null>(null);
  const [book, setBook] = useState<JournalBook | null>(null);
  const [siblingBooks, setSiblingBooks] = useState<JournalBook[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [receipts, setReceipts] = useState<BookReceipt[]>([]);
  const [coaRules, setCoaRules] = useState<COARule[]>([]);
  const [savedLayouts, setSavedLayouts] = useState<CustomPageLayout[]>([]);

  const isWideDualViewport = useMediaQuery('(min-width: 1280px)');
  const [activeStage, setActiveStage] = useState<BookStage>('journal');
  const [journalSubView, setJournalSubView] = useState<JournalSubView>('transactions');
  const [mobileSplitTab, setMobileSplitTab] = useState<'left' | 'right'>('left');

  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const [showReceiptUploadModal, setShowReceiptUploadModal] = useState(false);
  const [showNewTransactionModal, setShowNewTransactionModal] = useState(false);
  const [prefillReceiptsForModal, setPrefillReceiptsForModal] = useState<BookReceipt[]>([]);
  const [showSplitTooltip, setShowSplitTooltip] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SPLIT_TOOLTIP_SEEN_KEY) !== 'true';
    } catch {
      return true;
    }
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (tone: ToastMessage['tone'], title: string, detail?: string) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, tone, title, detail }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  // Persisted dockable panel states
  const layoutStoragePrefix = `e_accountant_panel_${user?.uid || 'guest'}_${bookId}`;
  const [receiptTrayLayout, setReceiptTrayLayout] = useState<PanelLayoutState>(() => {
    try {
      const raw = localStorage.getItem(`${layoutStoragePrefix}_receipts`);
      if (raw) return { ...DEFAULT_RECEIPT_TRAY_LAYOUT, ...JSON.parse(raw) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_RECEIPT_TRAY_LAYOUT;
  });

  const [notesLayout, setNotesLayout] = useState<PanelLayoutState>(() => {
    try {
      const raw = localStorage.getItem(`${layoutStoragePrefix}_notes`);
      if (raw) return { ...DEFAULT_NOTES_LAYOUT, ...JSON.parse(raw) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_NOTES_LAYOUT;
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${layoutStoragePrefix}_receipts`, JSON.stringify(receiptTrayLayout));
    } catch {
      // ignore storage errors
    }
  }, [layoutStoragePrefix, receiptTrayLayout]);

  useEffect(() => {
    try {
      localStorage.setItem(`${layoutStoragePrefix}_notes`, JSON.stringify(notesLayout));
    } catch {
      // ignore storage errors
    }
  }, [layoutStoragePrefix, notesLayout]);

  const [isCpaViewMode, setIsCpaViewMode] = useState(() => searchParams.get('cpaView') === '1');
  const [showCpaDrawer, setShowCpaDrawer] = useState(() => searchParams.get('cpaView') === '1');
  const [showSignatureModal, setShowSignatureModal] = useState(false);

  const [showDeleteBookModal, setShowDeleteBookModal] = useState(false);
  const [deleteBookSummary, setDeleteBookSummary] = useState<BookDeleteSummary | null>(null);
  const [loadingDeleteBookSummary, setLoadingDeleteBookSummary] = useState(false);
  const [deletingBook, setDeletingBook] = useState(false);
  const [deleteBookError, setDeleteBookError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [
        allEntities,
        allBooks,
        fetchedAccounts,
        fetchedEntries,
        fetchedLayouts,
        fetchedReceipts,
      ] = await Promise.all([
        getEntities(user.uid, isDemo),
        getBooks(user.uid, isDemo),
        getAccounts(user.uid, isDemo, bookId),
        getJournalEntries(user.uid, isDemo, bookId),
        getPageLayouts(user.uid, bookId, isDemo),
        getReceipts(user.uid, isDemo, bookId),
      ]);

      const currentBook = allBooks.find((b) => b.id === bookId) || allBooks[0] || null;
      if (!currentBook) {
        navigate('/shelf', { replace: true });
        return;
      }

      const currentEntity =
        allEntities.find((e) => e.id === currentBook.entityId) || allEntities[0] || null;
      const resolvedAccounts =
        fetchedAccounts.length === 0
          ? await seedSimpleAccounts(user.uid, isDemo, currentBook.id, currentEntity?.id)
          : fetchedAccounts;
      const entityBooks = allBooks.filter((b) => b.entityId === currentBook.entityId);
      const rules = await getCoaRules(user.uid, currentEntity?.id, isDemo);

      setBook(currentBook);
      setEntity(currentEntity);
      setSiblingBooks(entityBooks);
      setAccounts(resolvedAccounts);
      setEntries(fetchedEntries);
      setReceipts(fetchedReceipts);
      setCoaRules(rules);
      setSavedLayouts(fetchedLayouts);
      setActiveStage(currentBook.currentStage || 'journal');

      const nextNo = generateEntryNumber(fetchedEntries);
      if (!draft.bookId || draft.bookId !== currentBook.id) {
        resetDraft(currentBook.id, nextNo, currentEntity?.baseCurrency || getPreferredCurrency());
      }

      // Open Add Receipts modal automatically ONLY when the book has 0 receipts yet
      if (
        fetchedReceipts.length === 0 &&
        promptedUploadForBookRef.current !== currentBook.id &&
        searchParams.get('cpaView') !== '1'
      ) {
        promptedUploadForBookRef.current = currentBook.id;
        setShowReceiptUploadModal(true);
      }
    } catch (err) {
      console.error('Error loading book workspace:', err);
    } finally {
      setLoading(false);
    }
  }, [user, isDemo, bookId, navigate, draft.bookId, resetDraft, searchParams]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const onBooksChanged = () => {
      void loadWorkspace();
    };
    window.addEventListener('e_accountant_books_changed', onBooksChanged);
    return () => window.removeEventListener('e_accountant_books_changed', onBooksChanged);
  }, [loadWorkspace]);

  useEffect(() => {
    const onReceipts = () => {
      void loadWorkspace();
    };
    window.addEventListener('e_accountant_receipts_changed', onReceipts);
    return () => window.removeEventListener('e_accountant_receipts_changed', onReceipts);
  }, [loadWorkspace]);

  useEffect(() => {
    if (searchParams.get('cpaView') === '1') {
      setIsCpaViewMode(true);
      setShowCpaDrawer(true);
    }
  }, [searchParams]);

  // Refresh receipts immediately if the bottom-bar mobile Camera Scanner saves a receipt
  useEffect(() => {
    const onReceiptsUpdated = async (ev: Event) => {
      const detail = (ev as CustomEvent<{ bookId?: string; receipt?: BookReceipt }>).detail;
      if (!user || !book) return;
      if (detail?.bookId && detail.bookId !== book.id) return;
      const fresh = await getReceipts(user.uid, isDemo, book.id);
      setReceipts(fresh);
      setReceiptTrayLayout((prev) => ({
        ...prev,
        closed: false,
        minimized: false,
      }));
      pushToast('success', 'Scanned receipt added to tray');
    };
    window.addEventListener('E_ACCOUNTANT_RECEIPTS_UPDATED', onReceiptsUpdated);
    return () => window.removeEventListener('E_ACCOUNTANT_RECEIPTS_UPDATED', onReceiptsUpdated);
  }, [user, book, isDemo, pushToast]);

  const trialBalanceSummary = useMemo(
    () => computeTrialBalance(accounts, entries, 'adjusted'),
    [accounts, entries]
  );

  const handleToggleCpaView = (next: boolean) => {
    setIsCpaViewMode(next);
    const updatedParams = new URLSearchParams(searchParams);
    if (next) {
      updatedParams.set('cpaView', '1');
    } else {
      updatedParams.delete('cpaView');
    }
    setSearchParams(updatedParams, { replace: true });
  };

  const handleStageChange = async (stage: BookStage) => {
    setActiveStage(stage);
    if (user && book) {
      const updated = await updateBookStageAndRevision(
        user.uid,
        book.id,
        { currentStage: stage },
        isDemo
      );
      if (updated) setBook(updated);
    }
  };

  const handleUpdateRevision = async (
    revisionNumber: number,
    revisionStatus: RevisionStatus,
    note: string
  ) => {
    if (!user || !book) return;
    const updated = await updateBookStageAndRevision(
      user.uid,
      book.id,
      {
        revisionNumber,
        revisionStatus,
        revisionNote: note,
        authorName: user.displayName || 'Bookkeeper',
      },
      isDemo
    );
    if (updated) setBook(updated);
  };

  const handleChangeEntryAuditStatus = async (entryId: string, status: AuditStampStatus) => {
    if (!user || !book) return;
    const updated = await updateEntryAuditStatus(
      user.uid,
      entryId,
      status,
      isCpaViewMode ? book.cpaReviewerName || 'Reviewing CPA' : user.displayName || 'Bookkeeper',
      isDemo
    );
    if (updated) {
      setEntries((prev) => prev.map((e) => (e.id === entryId ? updated : e)));
    }
  };

  const handleConfirmCloseAndSign = async (signature: {
    signedBy: string;
    signedRole: 'Owner / Proprietor' | 'Reviewing CPA';
    signatureNote: string;
    signatureStampCode: string;
  }) => {
    if (!user || !book) return;
    const updatedBook = await signAndCloseBook(user.uid, book.id, signature, isDemo);
    await lockHistoricalBookEntries(user.uid, book.id, signature.signedBy, isDemo);
    const freshEntries = await getJournalEntries(user.uid, isDemo, book.id);
    setEntries(freshEntries);
    if (updatedBook) setBook(updatedBook);
  };

  const handleOpenDeleteBookModal = async () => {
    if (!user || !book) return;
    setShowDeleteBookModal(true);
    setDeleteBookSummary(null);
    setDeleteBookError(null);
    setLoadingDeleteBookSummary(true);
    try {
      const summary = await getBookDeleteSummary(user.uid, book.id, isDemo);
      setDeleteBookSummary(summary);
    } finally {
      setLoadingDeleteBookSummary(false);
    }
  };

  const handleConfirmDeleteBook = async () => {
    if (!user || !book) return;
    setDeletingBook(true);
    setDeleteBookError(null);
    try {
      await deleteJournalBook(user.uid, book.id, isDemo);
      setShowDeleteBookModal(false);
      navigate('/shelf', { replace: true });
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : t('bookshelf.deleteBookError');
      setDeleteBookError(msg);
      pushToast('error', t('bookshelf.deleteBookError'), msg);
    } finally {
      setDeletingBook(false);
    }
  };

  // Upload receipts & update Receipt Tray
  const handleUploadReceipts = async (
    preparedFiles: Array<{
      fileName: string;
      mimeType: string;
      previewDataUrl: string;
      merchant: string;
      description: string;
      receiptDate: string;
      amount: number;
    }>
  ): Promise<BookReceipt[]> => {
    if (!user || !book) return [];
    const created: BookReceipt[] = [];
    for (const item of preparedFiles) {
      const saved = await createReceipt(
        user.uid,
        {
          bookId: book.id,
          entityId: entity?.id,
          ...item,
          status: 'unmatched',
        },
        isDemo
      );
      created.push(saved);
    }
    if (created.length > 0) {
      setReceipts((prev) => [...created, ...prev]);
      setReceiptTrayLayout((prev) => ({
        ...prev,
        closed: false,
        minimized: false,
      }));
      pushToast(
        'success',
        created.length === 1 ? 'Receipt added to tray' : `${created.length} receipts added to tray`
      );
    }
    return created;
  };

  const handleUploadSingleReceipt = async (prepared: {
    fileName: string;
    mimeType: string;
    previewDataUrl: string;
    merchant: string;
    description: string;
    receiptDate: string;
    amount: number;
  }): Promise<BookReceipt> => {
    const res = await handleUploadReceipts([prepared]);
    return res[0];
  };

  const handleAttachReceiptsToEntry = async (receiptIds: string[], entryId: string) => {
    if (!user || !book) return;
    const targetEntry = entries.find((e) => e.id === entryId);
    if (!targetEntry) return;

    const mergedIds = [...new Set([...(targetEntry.receiptIds || []), ...receiptIds])].slice(0, 10);
    const primaryReceipt = receipts.find((r) => r.id === receiptIds[0]);

    await attachReceiptsToJournalEntry(
      user.uid,
      entryId,
      {
        receiptIds: mergedIds,
        attachmentUrl: targetEntry.attachmentUrl || primaryReceipt?.previewDataUrl || null,
        attachmentName: targetEntry.attachmentName || primaryReceipt?.fileName || null,
      },
      isDemo
    );

    const nextReceiptStatus = targetEntry.status === 'posted' ? 'recorded' : 'draft';
    for (const rId of receiptIds) {
      await updateReceipt(
        user.uid,
        rId,
        { linkedEntryId: entryId, status: nextReceiptStatus },
        isDemo
      );
    }

    const [freshEntries, freshReceipts] = await Promise.all([
      getJournalEntries(user.uid, isDemo, book.id),
      getReceipts(user.uid, isDemo, book.id),
    ]);
    setEntries(freshEntries);
    setReceipts(freshReceipts);
    pushToast('success', 'Receipt attached to transaction');
  };

  const handleDeleteReceipts = async (receiptIds: string[]) => {
    if (!user || !book) return;
    for (const id of receiptIds) {
      await deleteReceipt(user.uid, id, isDemo);
    }
    setReceipts((prev) => prev.filter((r) => !receiptIds.includes(r.id)));
    pushToast('info', 'Receipt removed');
  };

  // Build starter balanced or partial lines from a plain-language transaction form
  const buildLinesFromTransactionForm = (data: NewTransactionFormResult): Omit<JournalLine, 'id'>[] => {
    const cleanAmount = Math.max(0, Math.round((Number(data.amount) || 0) * 100) / 100);
    const catAcc = accounts.find((a) => a.id === data.categoryAccountId);
    const payAcc =
      accounts.find((a) => a.id === data.paymentAccountId) ||
      accounts.find((a) => a.code === '1010') ||
      accounts.find((a) => a.type === 'asset' && a.id !== data.categoryAccountId) ||
      accounts[0];

    const drAcc = data.transactionType === 'money_in' ? payAcc : catAcc;
    const crAcc = data.transactionType === 'money_in' ? catAcc : payAcc;

    return [
      {
        accountId: drAcc?.id || '',
        accountCode: drAcc?.code || '',
        accountName: drAcc?.name || '',
        accountType: drAcc?.type || 'expense',
        accountRef: drAcc ? `J${drAcc.code.slice(-3)}` : 'J100',
        lineDescription: data.description,
        debit: cleanAmount,
        credit: 0,
        orderIndex: 0,
      },
      {
        accountId: crAcc?.id || '',
        accountCode: crAcc?.code || '',
        accountName: crAcc?.name || '',
        accountType: crAcc?.type || 'asset',
        accountRef: crAcc ? `J${crAcc.code.slice(-3)}` : 'J101',
        lineDescription: data.description,
        debit: 0,
        credit: cleanAmount,
        orderIndex: 1,
      },
    ];
  };

  const handleSaveTransactionModalDraft = async (data: NewTransactionFormResult) => {
    if (!user || !book) return;
    const primaryReceipt = receipts.find((r) => r.id === data.receiptIds[0]);
    const saved = await createJournalEntry(
      user.uid,
      {
        bookId: book.id,
        entityId: entity?.id,
        entryDate: data.entryDate,
        payeeVendor: data.payeeVendor || '',
        description: data.description,
        transactionType: data.transactionType,
        categoryAccountId: data.categoryAccountId,
        receiptIds: data.receiptIds,
        status: 'draft',
        lines: buildLinesFromTransactionForm(data),
        attachmentUrl: primaryReceipt?.previewDataUrl || null,
        attachmentName: primaryReceipt?.fileName || null,
        currency: entity?.baseCurrency || getPreferredCurrency(),
      },
      isDemo
    );

    for (const rId of data.receiptIds) {
      await updateReceipt(
        user.uid,
        rId,
        { linkedEntryId: saved.id, status: 'draft' },
        isDemo
      );
    }

    const [freshEntries, freshReceipts] = await Promise.all([
      getJournalEntries(user.uid, isDemo, book.id),
      getReceipts(user.uid, isDemo, book.id),
    ]);
    setEntries(freshEntries);
    setReceipts(freshReceipts);
    pushToast('success', 'Saved as draft.', `${saved.description}`);
  };

  const handleContinueTransactionModalToEntry = (data: NewTransactionFormResult) => {
    if (!book) return;
    const primaryReceipt = receipts.find((r) => r.id === data.receiptIds[0]);
    const nextNo = generateEntryNumber(entries);
    const activeCurr = entity?.baseCurrency || getPreferredCurrency();
    resetDraft(book.id, nextNo, activeCurr);
    populateFromTransaction({
      bookId: book.id,
      entryNumber: nextNo,
      entryDate: data.entryDate,
      description: data.description,
      amount: data.amount,
      transactionType: data.transactionType,
      categoryAccountId: data.categoryAccountId,
      paymentAccountId: data.paymentAccountId,
      payeeVendor: data.payeeVendor,
      receiptIds: data.receiptIds,
      attachmentUrl: primaryReceipt?.previewDataUrl || null,
      attachmentName: primaryReceipt?.fileName || null,
      currency: activeCurr,
      accounts,
    });
    setPostError(null);
    setJournalSubView('journal-entry');
  };

  const mapDraftLinesForPersistence = (allowIncomplete: boolean): Omit<JournalLine, 'id'>[] | null => {
    const mappedLines: Omit<JournalLine, 'id'>[] = [];
    let order = 0;

    for (const l of draft.lines) {
      const dr = Number(l.debit) || 0;
      const cr = Number(l.credit) || 0;
      if (!allowIncomplete && dr <= 0 && cr <= 0) continue;
      if (!allowIncomplete && !l.accountId) {
        setPostError('Choose an account for every line before posting.');
        return null;
      }
      const acc = accounts.find((a) => a.id === l.accountId);
      mappedLines.push({
        accountId: l.accountId || '',
        accountCode: acc?.code || l.accountCode || '',
        accountName: acc?.name || l.accountName || '',
        accountType: acc?.type || l.accountType || 'asset',
        accountRef: l.accountRef || '',
        lineDescription: l.lineDescription || draft.description,
        debit: dr,
        credit: cr,
        orderIndex: order++,
      });
    }
    return mappedLines;
  };

  const handleSaveDraft = async () => {
    if (!user || !book) return;
    if (isCpaViewMode) {
      setPostError('CPA Read-Only View is active. Exit CPA View Mode to save changes.');
      return;
    }

    const mappedLines = mapDraftLinesForPersistence(true) || [];
    setIsSavingDraft(true);
    setPostError(null);

    try {
      const payload = {
        bookId: book.id,
        entityId: entity?.id,
        entryNature: draft.entryNature || 'operating',
        reversedEntryId: draft.reversedEntryId || null,
        entryDate: draft.entryDate,
        referenceNumber: draft.referenceNumber,
        payeeVendor: draft.payeeVendor,
        description: draft.description.trim() || draft.payeeVendor?.trim() || 'Draft Transaction',
        notes: draft.notes,
        transactionType: draft.transactionType,
        categoryAccountId: draft.categoryAccountId,
        receiptIds: draft.receiptIds || [],
        status: 'draft' as const,
        lines: mappedLines,
        attachmentUrl: draft.attachmentUrl,
        attachmentName: draft.attachmentName,
        isRecurring: draft.isRecurring,
        recurringFrequency: draft.recurringFrequency,
        autoReversalDate: draft.autoReversalDate,
        currency: draft.currency || entity?.baseCurrency || getPreferredCurrency(),
      };

      const saved =
        draft.id && draft.status !== 'posted'
          ? await updateDraftJournalEntry(user.uid, draft.id, payload, isDemo)
          : await createJournalEntry(user.uid, payload, isDemo);

      for (const rId of draft.receiptIds || []) {
        await updateReceipt(
          user.uid,
          rId,
          { linkedEntryId: saved.id, status: 'draft' },
          isDemo
        );
      }

      const [freshEntries, freshReceipts] = await Promise.all([
        getJournalEntries(user.uid, isDemo, book.id),
        getReceipts(user.uid, isDemo, book.id),
      ]);
      setEntries(freshEntries);
      setReceipts(freshReceipts);
      replaceDraft({
        ...draft,
        id: saved.id,
        status: 'draft',
        entryNumber: saved.entryNumber,
      });
      pushToast('success', 'Saved as draft.', saved.description);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save draft.';
      setPostError(msg);
      pushToast('error', 'Could not save draft', msg);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handlePostDraft = async () => {
    if (!user || !book) return;
    if (isCpaViewMode) {
      setPostError('CPA Read-Only View is active. Exit CPA View Mode to post or edit transactions.');
      return;
    }
    if (book.revisionStatus === 'Closed' && (draft.entryNature || 'operating') === 'operating') {
      setPostError(
        'This book is marked Closed. Reopen the book revision in the header or select Adjusting / Reversing nature.'
      );
      return;
    }
    if (!isBalanced) {
      setPostError('Total Debits must equal Total Credits before posting.');
      return;
    }

    const mappedLines = mapDraftLinesForPersistence(false);
    if (!mappedLines) return;
    if (mappedLines.length < 2) {
      setPostError('A balanced double-entry requires at least 2 lines.');
      return;
    }

    setIsPosting(true);
    setPostError(null);
    try {
      const payload = {
        bookId: book.id,
        entityId: entity?.id,
        entryNature: draft.entryNature || 'operating',
        reversedEntryId: draft.reversedEntryId || null,
        entryDate: draft.entryDate,
        referenceNumber: draft.referenceNumber,
        payeeVendor: draft.payeeVendor,
        description: draft.description.trim() || 'Journal Book Transaction',
        notes: draft.notes,
        transactionType: draft.transactionType,
        categoryAccountId: draft.categoryAccountId,
        receiptIds: draft.receiptIds || [],
        status: 'posted' as const,
        lines: mappedLines,
        attachmentUrl: draft.attachmentUrl,
        attachmentName: draft.attachmentName,
        isRecurring: draft.isRecurring,
        recurringFrequency: draft.recurringFrequency,
        autoReversalDate: draft.autoReversalDate,
        currency: draft.currency || entity?.baseCurrency || getPreferredCurrency(),
      };

      const existingEntry = draft.id ? entries.find((e) => e.id === draft.id) : undefined;
      let saved: JournalEntry;

      if (draft.id && existingEntry?.status === 'posted') {
        const prevLines = existingEntry.lines || [];
        const sameLines =
          prevLines.length === mappedLines.length &&
          prevLines.every((l, idx) => {
            const nextL = mappedLines[idx];
            return (
              l.accountId === nextL.accountId &&
              (l.lineDescription || '') === (nextL.lineDescription || '') &&
              toCents(l.debit) === toCents(nextL.debit) &&
              toCents(l.credit) === toCents(nextL.credit)
            );
          });
        const isMetaOnly =
          sameLines &&
          existingEntry.entryDate === payload.entryDate &&
          (existingEntry.referenceNumber || '') === (payload.referenceNumber || '') &&
          (existingEntry.payeeVendor || '') === (payload.payeeVendor || '') &&
          (existingEntry.entryNature || 'operating') === (payload.entryNature || 'operating');

        saved = isMetaOnly
          ? await updateJournalEntryMeta(
              user.uid,
              draft.id,
              { description: payload.description, notes: payload.notes },
              isDemo
            )
          : await correctJournalEntry(user.uid, draft.id, payload, isDemo);
      } else if (draft.id) {
        saved = await updateDraftJournalEntry(user.uid, draft.id, payload, isDemo);
      } else {
        saved = await createJournalEntry(user.uid, payload, isDemo);
      }

      for (const rId of draft.receiptIds || []) {
        await updateReceipt(
          user.uid,
          rId,
          { linkedEntryId: saved.id, status: 'recorded' },
          isDemo
        );
      }

      const [freshEntries, freshAccounts, freshReceipts] = await Promise.all([
        getJournalEntries(user.uid, isDemo, book.id),
        getAccounts(user.uid, isDemo, book.id),
        getReceipts(user.uid, isDemo, book.id),
      ]);
      setEntries(freshEntries);
      setAccounts(freshAccounts);
      setReceipts(freshReceipts);
      resetDraft(
        book.id,
        generateEntryNumber(freshEntries),
        entity?.baseCurrency || getPreferredCurrency()
      );
      setJournalSubView('transactions');
      pushToast('success', 'Entry posted to Journal Book.', `${saved.entryNumber} · ${saved.description}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to post entry.';
      setPostError(msg);
      pushToast('error', 'Could not post entry', msg);
    } finally {
      setIsPosting(false);
    }
  };

  const handleEditExistingEntry = (entry: JournalEntry) => {
    if (isCpaViewMode || entry.isLocked || entry.auditStatus === 'Locked') return;
    setPostError(null);
    replaceDraft({
      id: entry.id,
      status: entry.status,
      bookId: book?.id || DEFAULT_BOOK_ID,
      entryNature: entry.entryNature || 'operating',
      reversedEntryId: entry.reversedEntryId || null,
      entryNumber: entry.entryNumber,
      referenceNumber: entry.referenceNumber || '',
      entryDate: entry.entryDate,
      payeeVendor: entry.payeeVendor || '',
      description: entry.description,
      notes: entry.notes || '',
      transactionType: entry.transactionType || 'money_out',
      categoryAccountId: entry.categoryAccountId || '',
      receiptIds: entry.receiptIds || [],
      amountHint: Math.max(entry.totalDebit || 0, entry.totalCredit || 0),
      lines:
        entry.lines && entry.lines.length >= 2
          ? entry.lines.map((l) => ({
              id: l.id,
              accountId: l.accountId,
              accountCode: l.accountCode,
              accountName: l.accountName,
              accountType: l.accountType,
              accountRef: l.accountRef,
              lineDescription: l.lineDescription || '',
              debit: l.debit,
              credit: l.credit,
            }))
          : [
              { accountId: '', accountRef: 'J100', lineDescription: entry.description, debit: 0, credit: 0 },
              { accountId: '', accountRef: 'J101', lineDescription: entry.description, debit: 0, credit: 0 },
            ],
      attachmentUrl: entry.attachmentUrl,
      attachmentName: entry.attachmentName,
      isRecurring: entry.isRecurring,
      recurringFrequency: entry.recurringFrequency,
      autoReversalDate: entry.autoReversalDate,
      currency: entry.currency || getPreferredCurrency(),
    });
    setJournalSubView('journal-entry');
  };

  const handleDeleteDraft = async (entryId: string) => {
    if (!user || !book) return;
    await deleteDraftJournalEntry(user.uid, entryId, isDemo);

    for (const r of receipts) {
      if (r.linkedEntryId === entryId) {
        await updateReceipt(
          user.uid,
          r.id,
          { linkedEntryId: null, status: 'unmatched' },
          isDemo
        );
      }
    }

    const [freshEntries, freshReceipts] = await Promise.all([
      getJournalEntries(user.uid, isDemo, book.id),
      getReceipts(user.uid, isDemo, book.id),
    ]);
    setEntries(freshEntries);
    setReceipts(freshReceipts);
    if (draft.id === entryId) {
      resetDraft(book.id, generateEntryNumber(freshEntries), entity?.baseCurrency || getPreferredCurrency());
    }
    pushToast('info', 'Draft deleted');
  };

  const handlePostClosingEntry = async (closingDate: string) => {
    if (!user || !book) return;
    const plan = buildClosingEntryPlan(accounts, entries, book.periodLabel);
    if (!plan.canClose) {
      throw new Error(plan.reason || 'Cannot close period.');
    }

    await createJournalEntry(
      user.uid,
      {
        bookId: book.id,
        entityId: entity?.id,
        entryNature: 'closing',
        entryDate: closingDate,
        referenceNumber: `CLS-${book.periodLabel.replace(/\s+/g, '')}`,
        description: plan.description,
        notes: `Closed ${plan.temporaryAccountCount} temporary accounts into ${plan.targetEquityAccount?.code} ${plan.targetEquityAccount?.name}.`,
        lines: plan.lines,
        currency: entity?.baseCurrency || getPreferredCurrency(),
      },
      isDemo
    );

    const [freshEntries, freshAccounts] = await Promise.all([
      getJournalEntries(user.uid, isDemo, book.id),
      getAccounts(user.uid, isDemo, book.id),
    ]);
    setEntries(freshEntries);
    setAccounts(freshAccounts);

    await handleUpdateRevision(
      (book.revisionNumber || 1) + 1,
      'Closed',
      `Posted closing entry and transferred Net Income (${formatMoney(plan.netIncomeTransferred, entity?.baseCurrency)}) to Retained Earnings.`
    );
  };

  const handleCarryForwardNextPeriod = async (nextPeriodLabel: string, nextTitle: string) => {
    if (!user || !book || !entity) return;
    const newBook = await createJournalBook(
      user.uid,
      {
        entityId: entity.id,
        title: nextTitle || `${book.title} (${nextPeriodLabel})`,
        periodLabel: nextPeriodLabel || 'Next Period',
        bookType: book.bookType,
        pagePrefix: book.pagePrefix,
        authorName: user.displayName || 'Bookkeeper',
      },
      isDemo
    );

    const idMap = new Map<string, Account>();
    for (const acc of accounts) {
      const cloned = await createAccount(
        user.uid,
        {
          bookId: newBook.id,
          entityId: entity.id,
          code: acc.code,
          name: acc.name,
          type: acc.type,
          normalBalance: acc.normalBalance,
          status: acc.status,
          description: acc.description,
        },
        isDemo
      );
      idMap.set(acc.id, cloned);
    }

    const postCloseTb = computeTrialBalance(accounts, entries, 'post-closing');
    const openingLines: Omit<JournalLine, 'id'>[] = [];
    let order = 0;

    for (const row of postCloseTb.items) {
      if (!isPermanentAccount(row.account)) continue;
      if (row.debit < 0.01 && row.credit < 0.01) continue;
      const targetAcc = idMap.get(row.account.id);
      if (!targetAcc) continue;
      openingLines.push({
        accountId: targetAcc.id,
        accountCode: targetAcc.code,
        accountName: targetAcc.name,
        accountType: targetAcc.type,
        accountRef: `OB-${targetAcc.code}`,
        lineDescription: `Opening balance carried forward from ${book.periodLabel}`,
        debit: row.debit,
        credit: row.credit,
        orderIndex: order++,
      });
    }

    if (openingLines.length >= 2) {
      await createJournalEntry(
        user.uid,
        {
          bookId: newBook.id,
          entityId: entity.id,
          entryNature: 'operating',
          entryDate: todayLocalISO(),
          referenceNumber: `CF-${book.pagePrefix}`,
          description: `Opening Balances Carried Forward (${book.periodLabel})`,
          notes: `Permanent Asset, Liability, and Equity balances carried from ${book.title}.`,
          lines: openingLines,
          currency: entity.baseCurrency || getPreferredCurrency(),
        },
        isDemo
      );
    }

    navigate(`/books/${newBook.id}`);
  };

  if (loading || !book) {
    return (
      <div className="neo-card p-12 flex items-center justify-center text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin mr-2" />
        <span className="text-sm font-medium">Opening journal book…</span>
      </div>
    );
  }

  const dismissSplitTooltip = () => {
    setShowSplitTooltip(false);
    try {
      localStorage.setItem(SPLIT_TOOLTIP_SEEN_KEY, 'true');
    } catch {
      // ignore storage errors
    }
  };

  const renderDockableCardsAtPosition = (targetDock: 'left' | 'right' | 'top' | 'bottom') => {
    const panels = [];
    if (!receiptTrayLayout.closed && !receiptTrayLayout.minimized && receiptTrayLayout.dock === targetDock) {
      panels.push('receipts');
    }
    if (!notesLayout.closed && !notesLayout.minimized && notesLayout.dock === targetDock) {
      panels.push('notes');
    }
    return panels.length > 0;
  };

  const mainStage1Content = (
    <div className="flex-1 min-w-0">
      {journalSubView === 'transactions' && (
        <TransactionsView
          entries={entries}
          receipts={receipts}
          accounts={accounts}
          currency={entity?.baseCurrency}
          readOnly={isCpaViewMode}
          onOpenNewTransaction={() => {
            setPrefillReceiptsForModal([]);
            setShowNewTransactionModal(true);
          }}
          onOpenAddReceipts={() => setShowReceiptUploadModal(true)}
          onOpenInJournalEntry={handleEditExistingEntry}
          onAttachReceiptToEntry={(receiptId, entryId) =>
            handleAttachReceiptsToEntry([receiptId], entryId)
          }
          onDeleteDraft={handleDeleteDraft}
        />
      )}

      {journalSubView === 'journal-entry' && (
        <JournalEntryWorkspace
          accounts={accounts}
          coaRules={coaRules}
          receipts={receipts}
          currency={entity?.baseCurrency}
          onSaveCoaRule={async (rule) => {
            if (!user || !entity) return;
            const saved = await saveCoaRule(user.uid, { ...rule, entityId: entity.id }, isDemo);
            setCoaRules((prev) => [saved, ...prev]);
          }}
          onDeleteCoaRule={async (ruleId) => {
            if (!user) return;
            await deleteCoaRule(user.uid, ruleId, isDemo);
            setCoaRules((prev) => prev.filter((r) => r.id !== ruleId));
          }}
          onSaveDraft={handleSaveDraft}
          onPostDraft={handlePostDraft}
          onAttachReceiptId={(id) => {
            if (draft.id) {
              void handleAttachReceiptsToEntry([id], draft.id);
            }
          }}
          onUploadInlineReceipt={handleUploadSingleReceipt}
          isSavingDraft={isSavingDraft}
          isPosting={isPosting}
          postError={postError}
          onSwitchToPhysical={() => setJournalSubView('physical-book')}
        />
      )}

      {journalSubView === 'physical-book' && (
        <PhysicalJournalBookMode
          readOnly={isCpaViewMode}
          book={book}
          accounts={accounts}
          postedEntries={entries}
          currency={entity?.baseCurrency}
          onPostDraft={handlePostDraft}
          isPosting={isPosting}
          postError={postError}
          onEditExistingEntry={handleEditExistingEntry}
          onSwitchToDeepDive={() => setJournalSubView('journal-entry')}
          onChangeEntryAuditStatus={handleChangeEntryAuditStatus}
        />
      )}

      {journalSubView === 'split-entry' && (
        <ResponsiveDualPane
          breakpoint="xl"
          desktopMode="split"
          activeMobileTab={mobileSplitTab}
          onMobileTabChange={setMobileSplitTab}
          allowStackToggle
          leftPane={{
            label: 'Journal Entry',
            shortLabel: 'Entry',
            icon: <FileText className="w-3.5 h-3.5" />,
            spanClass: 'xl:col-span-6',
            content: (
              <JournalEntryWorkspace
                compactSplit
                accounts={accounts}
                coaRules={coaRules}
                receipts={receipts}
                currency={entity?.baseCurrency}
                onSaveCoaRule={async (rule) => {
                  if (!user || !entity) return;
                  const saved = await saveCoaRule(
                    user.uid,
                    { ...rule, entityId: entity.id },
                    isDemo
                  );
                  setCoaRules((prev) => [saved, ...prev]);
                }}
                onDeleteCoaRule={async (ruleId) => {
                  if (!user) return;
                  await deleteCoaRule(user.uid, ruleId, isDemo);
                  setCoaRules((prev) => prev.filter((r) => r.id !== ruleId));
                }}
                onSaveDraft={handleSaveDraft}
                onPostDraft={handlePostDraft}
                onUploadInlineReceipt={handleUploadSingleReceipt}
                isSavingDraft={isSavingDraft}
                isPosting={isPosting}
                postError={postError}
                onSwitchToPhysical={() => {
                  if (!isWideDualViewport) setMobileSplitTab('right');
                  else setJournalSubView('physical-book');
                }}
              />
            ),
          }}
          rightPane={{
            label: 'Physical Book',
            shortLabel: 'Physical Book',
            badge: entries.filter((e) => e.status === 'posted').length,
            icon: <BookOpen className="w-3.5 h-3.5" />,
            spanClass: 'xl:col-span-6',
            content: (
              <PhysicalJournalBookMode
                hideFooterActions={isWideDualViewport}
                readOnly={isCpaViewMode}
                book={book}
                accounts={accounts}
                postedEntries={entries}
                currency={entity?.baseCurrency}
                onPostDraft={handlePostDraft}
                isPosting={isPosting}
                postError={postError}
                onEditExistingEntry={handleEditExistingEntry}
                onSwitchToDeepDive={() => {
                  if (!isWideDualViewport) setMobileSplitTab('left');
                  else setJournalSubView('journal-entry');
                }}
                onChangeEntryAuditStatus={handleChangeEntryAuditStatus}
              />
            ),
          }}
        />
      )}

      {journalSubView === 'export-studio' && (
        <ExportPageStudio
          entity={entity}
          book={book}
          entries={entries}
          accounts={accounts}
          receipts={receipts}
          savedLayouts={savedLayouts}
          onSaveLayout={async (layoutData) => {
            if (!user) return;
            const saved = await savePageLayout(user.uid, layoutData, isDemo);
            setSavedLayouts([saved]);
          }}
          onCreateTransaction={() => setJournalSubView('transactions')}
          onExportToast={(tone, title, detail) => pushToast(tone, title, detail)}
        />
      )}
    </div>
  );

  const receiptTrayElement = (
    <DockablePanel
      id="receipt-tray"
      title={`Receipts (${receipts.length})`}
      pillLabel={`Receipts · ${receipts.length}`}
      icon={<Receipt className="w-3.5 h-3.5" />}
      state={receiptTrayLayout}
      onChangeState={setReceiptTrayLayout}
      containerRef={workspaceContainerRef}
    >
      <ReceiptTrayPanel
        receipts={receipts}
        entries={entries}
        currency={entity?.baseCurrency}
        readOnly={isCpaViewMode}
        onOpenUploadModal={() => setShowReceiptUploadModal(true)}
        onCreateTransactionFromReceipts={(selected) => {
          setPrefillReceiptsForModal(selected);
          setShowNewTransactionModal(true);
        }}
        onAttachReceiptsToEntry={handleAttachReceiptsToEntry}
        onUpdateReceiptMeta={async (receiptId, patch) => {
          if (!user) return;
          await updateReceipt(user.uid, receiptId, patch, isDemo);
          setReceipts((prev) =>
            prev.map((r) => (r.id === receiptId ? { ...r, ...patch } : r))
          );
        }}
        onDeleteReceipts={handleDeleteReceipts}
      />
    </DockablePanel>
  );

  const notesPanelElement = (
    <DockablePanel
      id="quick-notes"
      title="Quick Notes"
      pillLabel="Notes"
      icon={<StickyNote className="w-3.5 h-3.5" />}
      state={notesLayout}
      onChangeState={setNotesLayout}
      containerRef={workspaceContainerRef}
    >
      <BookNotesPanel storageKey={`e_accountant_notes_${user?.uid || 'guest'}_${book.id}`} />
    </DockablePanel>
  );

  const showMobileStickyActionBar =
    !isCpaViewMode &&
    activeStage === 'journal' &&
    (journalSubView === 'journal-entry' ||
      journalSubView === 'physical-book' ||
      journalSubView === 'split-entry');

  return (
    <div className={showMobileStickyActionBar ? 'space-y-6 pb-36 md:pb-20' : 'space-y-6 pb-20'}>
      <BookWorkspaceHeader
        entity={entity}
        book={book}
        siblingBooks={siblingBooks}
        activeStage={activeStage}
        onChangeStage={handleStageChange}
        onUpdateRevision={handleUpdateRevision}
        onOpenDigitalSignature={() => setShowSignatureModal(true)}
        onOpenCpaReview={() => setShowCpaDrawer((v) => !v)}
        onDeleteBook={handleOpenDeleteBookModal}
        isCpaViewMode={isCpaViewMode}
      />

      {isCpaViewMode && (
        <div className="neo-inset px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold text-brand-700 dark:text-brand-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              CPA Review Mode Active — Direct posting &amp; edits are disabled while audit stamps and review comments remain active.
            </span>
          </span>
          <button
            type="button"
            onClick={() => handleToggleCpaView(false)}
            className="neo-btn px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0"
          >
            Exit CPA View
          </button>
        </div>
      )}

      {showCpaDrawer && (
        <CPAReviewPanel
          book={book}
          entries={entries}
          isCpaViewMode={isCpaViewMode}
          onToggleCpaViewMode={handleToggleCpaView}
          onAddComment={async (payload) => {
            if (!user) return;
            const updated = await addCpaReviewComment(user.uid, book.id, payload, isDemo);
            if (updated) setBook(updated);
          }}
          onApproveTrialBalance={async (reviewerName) => {
            if (!user) return;
            const updated = await approveBookCpaReview(user.uid, book.id, reviewerName, isDemo);
            if (updated) setBook(updated);
          }}
          onCloseDrawer={() => setShowCpaDrawer(false)}
        />
      )}

      {book.revisionStatus === 'Closed' && activeStage === 'journal' && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 rounded-xl neo-inset text-xs">
          <span className="text-slate-700 dark:text-slate-200 font-medium">
            This book is stamped Closed (Revision {book.revisionNumber}
            {book.signedBy ? ` · Signed by ${book.signedBy}` : ''}). Historical entries are locked; post Adjusting entries or reopen revision to modify.
          </span>
          {!isCpaViewMode && (
            <button
              type="button"
              onClick={() =>
                handleUpdateRevision(
                  (book.revisionNumber || 1) + 1,
                  'Adjusted',
                  'Reopened book for revisions.'
                )
              }
              className="neo-btn px-3.5 py-1.5 text-xs font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0"
            >
              Reopen Book
            </button>
          )}
        </div>
      )}

      {accounts.length === 0 && activeStage === 'journal' && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 rounded-xl neo-inset text-xs">
          <span className="text-slate-600 dark:text-slate-300">
            No accounts in this book yet. Seed simple starter accounts or create one under Stage 2 (Ledger).
          </span>
          <button
            type="button"
            onClick={async () => {
              if (!user) return;
              const seeded = await seedSimpleAccounts(user.uid, isDemo, book.id, entity?.id);
              setAccounts(seeded);
              pushToast('success', 'Starter accounts ready');
            }}
            className="neo-btn px-3.5 py-1.5 text-xs font-bold text-brand-600 dark:text-brand-400 whitespace-nowrap shrink-0"
          >
            Seed simple starter accounts
          </button>
        </div>
      )}

      {/* STAGE 1: SIMPLIFIED JOURNAL BOOK WORKSPACE */}
      {activeStage === 'journal' && (
        <div className="space-y-4">
          {/* Top Action Bar: Main 4-Button Switcher + Separate Advanced "Split entry" Control */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* Primary 4-button switcher */}
              <div className="neo-inset p-1 inline-flex flex-wrap gap-1 w-fit">
                <button
                  type="button"
                  onClick={() => setJournalSubView('transactions')}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    journalSubView === 'transactions'
                      ? 'neo-btn-primary text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>Transactions</span>
                </button>

                <button
                  type="button"
                  data-tour="voucher-mode-tab"
                  onClick={() => setJournalSubView('journal-entry')}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    journalSubView === 'journal-entry'
                      ? 'neo-btn-primary text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Journal Entry</span>
                </button>

                <button
                  type="button"
                  data-tour="physical-book-tab"
                  onClick={() => setJournalSubView('physical-book')}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    journalSubView === 'physical-book'
                      ? 'neo-btn-primary text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Physical Book</span>
                </button>

                <button
                  type="button"
                  onClick={() => setJournalSubView('export-studio')}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    journalSubView === 'export-studio'
                      ? 'neo-btn-primary text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export Studio</span>
                </button>
              </div>

              {/* Separate Advanced Action: Split entry + first-use tooltip */}
              <div className="relative inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    dismissSplitTooltip();
                    setJournalSubView((prev) =>
                      prev === 'split-entry' ? 'journal-entry' : 'split-entry'
                    );
                  }}
                  title="Advanced: View Journal Entry and Physical Book side by side"
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap border ${
                    journalSubView === 'split-entry'
                      ? 'neo-btn-primary text-white border-brand-600'
                      : 'neo-btn text-slate-700 dark:text-slate-200 border-slate-300/70 dark:border-slate-700'
                  }`}
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span>Split entry</span>
                  <span className="text-[10px] opacity-75 font-medium">· Advanced</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSplitTooltip((v) => !v)}
                  aria-label="What is Split entry?"
                  className="p-1.5 text-slate-400 hover:text-brand-600"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>

                {showSplitTooltip && (
                  <div className="absolute left-0 top-full mt-2 z-dropdown w-72 neo-card p-3 text-xs border border-brand-200 dark:border-brand-800 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        About Split entry
                      </span>
                      <button
                        type="button"
                        onClick={dismissSplitTooltip}
                        aria-label="Dismiss Split entry tip"
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      View the Journal Entry form and the ruled Physical Book side by side while posting complex adjustments.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Compact Tray / Panel Launcher Pills (keeps minimized/closed work accessible without clutter) */}
            <div className="flex items-center flex-wrap gap-2">
              {receiptTrayLayout.closed ? (
                <button
                  type="button"
                  onClick={() =>
                    setReceiptTrayLayout((prev) => ({
                      ...prev,
                      closed: false,
                      minimized: false,
                    }))
                  }
                  className="neo-btn px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Receipt className="w-3.5 h-3.5 text-brand-600" />
                  <span>Receipts · {receipts.length}</span>
                </button>
              ) : (
                receiptTrayLayout.minimized && (
                  <button
                    type="button"
                    onClick={() =>
                      setReceiptTrayLayout((prev) => ({ ...prev, minimized: false }))
                    }
                    className="neo-btn px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Receipt className="w-3.5 h-3.5 text-brand-600" />
                    <span>Receipts · {receipts.length}</span>
                  </button>
                )
              )}

              {(notesLayout.closed || notesLayout.minimized) && (
                <button
                  type="button"
                  onClick={() =>
                    setNotesLayout((prev) => ({
                      ...prev,
                      closed: false,
                      minimized: false,
                    }))
                  }
                  className="neo-btn px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap text-slate-600 dark:text-slate-300"
                >
                  <StickyNote className="w-3.5 h-3.5 text-brand-600" />
                  <span>Notes</span>
                </button>
              )}
            </div>
          </div>

          {/* Dockable Workspace Canvas */}
          <div ref={workspaceContainerRef} className="relative space-y-4 min-h-[420px]">
            {/* Top-docked cards */}
            {renderDockableCardsAtPosition('top') && (
              <div className="space-y-4">
                {!receiptTrayLayout.closed &&
                  !receiptTrayLayout.minimized &&
                  receiptTrayLayout.dock === 'top' &&
                  receiptTrayElement}
                {!notesLayout.closed &&
                  !notesLayout.minimized &&
                  notesLayout.dock === 'top' &&
                  notesPanelElement}
              </div>
            )}

            {/* Middle row: Left Dock + Main View + Right Dock */}
            <div className="flex flex-col xl:flex-row gap-4 items-start">
              {renderDockableCardsAtPosition('left') && (
                <div className="w-full xl:w-[340px] shrink-0 space-y-4">
                  {!receiptTrayLayout.closed &&
                    !receiptTrayLayout.minimized &&
                    receiptTrayLayout.dock === 'left' &&
                    receiptTrayElement}
                  {!notesLayout.closed &&
                    !notesLayout.minimized &&
                    notesLayout.dock === 'left' &&
                    notesPanelElement}
                </div>
              )}

              {mainStage1Content}

              {renderDockableCardsAtPosition('right') && (
                <div className="w-full xl:w-[340px] shrink-0 space-y-4">
                  {!receiptTrayLayout.closed &&
                    !receiptTrayLayout.minimized &&
                    receiptTrayLayout.dock === 'right' &&
                    receiptTrayElement}
                  {!notesLayout.closed &&
                    !notesLayout.minimized &&
                    notesLayout.dock === 'right' &&
                    notesPanelElement}
                </div>
              )}
            </div>

            {/* Bottom-docked cards */}
            {renderDockableCardsAtPosition('bottom') && (
              <div className="space-y-4">
                {!receiptTrayLayout.closed &&
                  !receiptTrayLayout.minimized &&
                  receiptTrayLayout.dock === 'bottom' &&
                  receiptTrayElement}
                {!notesLayout.closed &&
                  !notesLayout.minimized &&
                  notesLayout.dock === 'bottom' &&
                  notesPanelElement}
              </div>
            )}

            {/* Floating panels (render inside relative container; preserve hidden panels too so state never unmounts!) */}
            {!receiptTrayLayout.closed &&
              !receiptTrayLayout.minimized &&
              receiptTrayLayout.dock === 'floating' &&
              receiptTrayElement}
            {!notesLayout.closed &&
              !notesLayout.minimized &&
              notesLayout.dock === 'floating' &&
              notesPanelElement}
            {(receiptTrayLayout.closed || receiptTrayLayout.minimized) && receiptTrayElement}
            {(notesLayout.closed || notesLayout.minimized) && notesPanelElement}
          </div>
        </div>
      )}

      {/* STAGE 2: LEDGER */}
      {activeStage === 'ledger' && (
        <LedgerBookTab
          accounts={accounts}
          entries={entries}
          currency={entity?.baseCurrency}
          onCreateAccount={async ({ code, name, type, description }) => {
            if (!user) return;
            await createAccount(
              user.uid,
              {
                bookId: book.id,
                entityId: entity?.id,
                code,
                name,
                type,
                normalBalance: ACCOUNT_TYPE_CONFIG[type].normalBalance,
                status: 'active',
                description,
              },
              isDemo
            );
            setAccounts(await getAccounts(user.uid, isDemo, book.id));
          }}
          onSeedStandardAccounts={async () => {
            if (!user) return;
            const seeded = await seedSimpleAccounts(user.uid, isDemo, book.id, entity?.id);
            setAccounts(seeded);
          }}
          onGoToJournal={() => handleStageChange('journal')}
        />
      )}

      {/* STAGE 3: TRIAL BALANCE */}
      {activeStage === 'trial-balance' && (
        <TrialBalanceTab
          book={book}
          accounts={accounts}
          entries={entries}
          currency={entity?.baseCurrency}
          onAdvanceRevision={(status, note) =>
            handleUpdateRevision((book.revisionNumber || 1) + 1, status, note)
          }
          onPostClosingEntry={handlePostClosingEntry}
          onCarryForwardNextPeriod={handleCarryForwardNextPeriod}
          onGoToFinancialHealth={() => handleStageChange('health')}
          onGoToJournal={() => handleStageChange('journal')}
          onOpenDigitalSignature={() => setShowSignatureModal(true)}
        />
      )}

      {/* STAGE 4: FINANCIAL HEALTH */}
      {activeStage === 'health' && (
        <FinancialHealthTab
          entity={entity}
          book={book}
          accounts={accounts}
          entries={entries}
          onGoToJournal={() => handleStageChange('journal')}
        />
      )}

      {/* Modals & Toasts */}
      <ReceiptUploadModal
        isOpen={showReceiptUploadModal}
        bookTitle={book.title}
        onClose={() => setShowReceiptUploadModal(false)}
        onUploadReceipts={handleUploadReceipts}
      />

      <NewTransactionModal
        isOpen={showNewTransactionModal}
        accounts={accounts}
        receipts={receipts}
        initialReceipts={prefillReceiptsForModal}
        onClose={() => setShowNewTransactionModal(false)}
        onUploadInlineReceipt={handleUploadSingleReceipt}
        onSaveDraft={handleSaveTransactionModalDraft}
        onContinueToJournalEntry={handleContinueTransactionModalToEntry}
      />

      <DigitalSignatureModal
        isOpen={showSignatureModal}
        onClose={() => setShowSignatureModal(false)}
        book={book}
        entity={entity}
        entries={entries}
        defaultSignerName={user?.displayName || ''}
        isBalanced={trialBalanceSummary.isBalanced}
        onConfirmCloseAndSign={handleConfirmCloseAndSign}
      />

      <Modal
        isOpen={showDeleteBookModal}
        onClose={() => {
          if (!deletingBook) setShowDeleteBookModal(false);
        }}
        titleId="workspace-delete-book-title"
        backdropClassName="bg-black/60 backdrop-blur-sm"
        panelClassName="w-full max-w-md"
        closeOnBackdrop={!deletingBook}
        closeOnEscape={!deletingBook}
      >
        <div className="neo-card w-full p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2
                id="workspace-delete-book-title"
                className="text-base font-display font-bold text-slate-900 dark:text-white"
              >
                {t('bookshelf.deleteBookTitle')}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {t('bookshelf.deleteBookConfirmBody').replace('{title}', book.title)}
              </p>
            </div>
          </div>

          {book.revisionStatus === 'Closed' && (
            <div className="neo-inset p-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {t('bookshelf.deleteBookClosedWarning').replace(
                  '{rev}',
                  String(book.revisionNumber || 1)
                )}
              </span>
            </div>
          )}

          <div className="neo-inset p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            {loadingDeleteBookSummary ? (
              <div className="flex items-center gap-2 text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t('common.loading')}</span>
              </div>
            ) : (
              deleteBookSummary && (
                <p>
                  {t('bookshelf.deleteBookCounts')
                    .replace('{entries}', String(deleteBookSummary.entriesCount))
                    .replace('{accounts}', String(deleteBookSummary.accountsCount))
                    .replace('{receipts}', String(deleteBookSummary.receiptsCount))}
                </p>
              )
            )}
            <p className="font-semibold text-rose-600 dark:text-rose-400">
              {t('bookshelf.deleteBookWarning')}
            </p>
          </div>

          {deleteBookError && (
            <div role="alert" className="neo-inset p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
              {deleteBookError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={deletingBook}
              onClick={() => setShowDeleteBookModal(false)}
              className="neo-btn px-4 py-2 text-xs font-bold min-h-[40px]"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={deletingBook}
              onClick={() => void handleConfirmDeleteBook()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              {deletingBook ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t('bookshelf.deletingBook')}</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('bookshelf.confirmDeleteBook')}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>

      {/* Mobile Sticky Balance & Save / Post Action Bar (positioned above MobileBottomNav) */}
      {showMobileStickyActionBar && (
        <div className="md:hidden fixed bottom-[calc(4.4rem+env(safe-area-inset-bottom))] inset-x-3 z-nav neo-card px-3.5 py-2.5 flex items-center justify-between gap-2 border border-slate-200/80 dark:border-slate-700/80 shadow-xl">
          <div className="min-w-0 flex items-center gap-1.5 text-xs font-mono tabular-nums">
            {isBalanced ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="font-bold text-emerald-700 dark:text-emerald-400 truncate">
                  Balanced · {formatMoney(totalDebit, draft.currency || entity?.baseCurrency)}
                </span>
              </>
            ) : (
              <>
                <Scale className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="font-bold text-amber-700 dark:text-amber-400 truncate">
                  {difference > 0 ? `Diff ${formatMoney(difference, draft.currency || entity?.baseCurrency)}` : 'Enter lines'}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleSaveDraft()}
              disabled={isSavingDraft || isPosting}
              className="neo-btn min-h-[44px] px-3 py-2 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
            >
              {isSavingDraft ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Draft</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePostDraft()}
              disabled={!isBalanced || isPosting || isSavingDraft}
              className="neo-btn-primary min-h-[44px] px-4 py-2 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
            >
              {isPosting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{draft.id && draft.status === 'posted' ? 'Update' : 'Post'}</span>
            </button>
          </div>
        </div>
      )}

      <WorkspaceToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
};

export const BookWorkspacePage: React.FC = () => {
  const { bookId } = useParams<{ bookId: string }>();
  const resolvedId = bookId || DEFAULT_BOOK_ID;
  return (
    <JournalDraftProvider>
      <BookWorkspaceInner bookId={resolvedId} />
    </JournalDraftProvider>
  );
};

export default BookWorkspacePage;
