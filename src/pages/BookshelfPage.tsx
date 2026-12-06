import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Building2,
  FolderPlus,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Layers,
  X,
  Lock,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { EmptyState, EmptyBookshelfState } from '../components/common/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  EntityBook,
  JournalBook,
  BookType,
} from '../types/book';
import { JournalEntry } from '../types/journal';
import {
  getEntities,
  createEntity,
  getBooks,
  createJournalBook,
  getBookDeleteSummary,
  deleteJournalBook,
  deleteEntityBook,
  BookDeleteSummary,
} from '../services/bookService';
import { getJournalEntries } from '../services/journalService';
import { seedSimpleAccounts } from '../services/accountService';
import { Modal } from '../components/common/Modal';
import { formatMoney } from '../utils/formatMoney';

const BOOK_TYPE_LABELS: Record<BookType, { label: string; hint: string }> = {
  general: { label: 'General Journal', hint: 'All-purpose chronological double-entry book' },
  cash: { label: 'Cash Receipts & Disbursements', hint: 'Daily studio cash & petty cash inflows/outflows' },
  sales: { label: 'Sales Journal', hint: 'Client invoices & revenue billings' },
  purchases: { label: 'Purchases Journal', hint: 'Vendor bills, inventory & supplier payables' },
  adjusting: { label: 'Adjusting & Closing Book', hint: 'Period-end accruals, depreciation & closing entries' },
};

const SPINE_COLORS = [
  { hex: '#5c67e6', label: 'Royal Indigo' },
  { hex: '#0d9488', label: 'Ledger Teal' },
  { hex: '#d97706', label: 'Archival Amber' },
  { hex: '#334155', label: 'Slate Charcoal' },
  { hex: '#2563eb', label: 'Cobalt Blue' },
];

export const BookshelfPage: React.FC = () => {
  const { user, isDemo } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [entities, setEntities] = useState<EntityBook[]>([]);
  const [books, setBooks] = useState<JournalBook[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [shelfNotice, setShelfNotice] = useState<string | null>(null);

  // Delete Book Modal State
  const [bookToDelete, setBookToDelete] = useState<JournalBook | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<BookDeleteSummary | null>(null);
  const [loadingDeleteSummary, setLoadingDeleteSummary] = useState(false);
  const [deletingBook, setDeletingBook] = useState(false);
  const [deleteBookError, setDeleteBookError] = useState<string | null>(null);

  // Delete Empty Entity Modal State
  const [entityToDelete, setEntityToDelete] = useState<EntityBook | null>(null);
  const [deletingEntity, setDeletingEntity] = useState(false);
  const [deleteEntityError, setDeleteEntityError] = useState<string | null>(null);

  // "Open Books -> Create New Journal Book" Modal State
  const [showOpenBooksModal, setShowOpenBooksModal] = useState(false);
  const [modalStep, setModalStep] = useState<1 | 2>(1);
  const [targetEntityMode, setTargetEntityMode] = useState<'existing' | 'new'>('existing');
  const [selectedEntityId, setSelectedEntityId] = useState('');

  // New Entity form
  const [entityName, setEntityName] = useState('');
  const [legalType, setLegalType] = useState<EntityBook['legalType']>('LLC');
  const [industry, setIndustry] = useState('Microenterprise / Services');
  const [baseCurrency, setBaseCurrency] = useState('USD');
  const [spineColor, setSpineColor] = useState(SPINE_COLORS[0].hex);

  // New Book form
  const [bookTitle, setBookTitle] = useState('FY 2026 Operating Journal');
  const [periodLabel, setPeriodLabel] = useState('Jan 1 – Dec 31, 2026');
  const [bookType, setBookType] = useState<BookType>('general');
  const [creating, setCreating] = useState(false);

  const loadShelf = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!user) return;
    if (!opts?.quiet) setLoading(true);
    try {
      const [fetchedEntities, fetchedBooks, fetchedEntries] = await Promise.all([
        getEntities(user.uid, isDemo),
        getBooks(user.uid, isDemo),
        getJournalEntries(user.uid, isDemo),
      ]);
      setEntities(fetchedEntities);
      setBooks(fetchedBooks);
      setEntries(fetchedEntries);
      setSelectedEntityId((prev) => prev || fetchedEntities[0]?.id || '');
    } catch (err) {
      console.error('Error loading book shelf:', err);
    } finally {
      if (!opts?.quiet) setLoading(false);
    }
  }, [user, isDemo]);

  useEffect(() => {
    void loadShelf();
  }, [loadShelf]);

  // Live sync from other devices + tab focus refresh
  useEffect(() => {
    const onBooksChanged = () => {
      void loadShelf({ quiet: true });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadShelf({ quiet: true });
    };
    window.addEventListener('e_accountant_books_changed', onBooksChanged);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onBooksChanged);
    // Light polling while shelf is open so books appear even if a listener was delayed
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadShelf({ quiet: true });
    }, 12000);
    return () => {
      window.removeEventListener('e_accountant_books_changed', onBooksChanged);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onBooksChanged);
      window.clearInterval(poll);
    };
  }, [loadShelf]);

  const handleOpenCreateModal = useCallback(
    (preselectEntityId?: string) => {
      if (preselectEntityId) {
        setTargetEntityMode('existing');
        setSelectedEntityId(preselectEntityId);
        setModalStep(2);
      } else {
        setTargetEntityMode(entities.length > 0 ? 'existing' : 'new');
        setModalStep(1);
      }
      setShowOpenBooksModal(true);
    },
    [entities.length]
  );

  // Support deep link / tour launch (/shelf?newBook=1)
  useEffect(() => {
    if (!loading && searchParams.get('newBook') === '1') {
      handleOpenCreateModal();
      const next = new URLSearchParams(searchParams);
      next.delete('newBook');
      setSearchParams(next, { replace: true });
    }
  }, [loading, searchParams, setSearchParams, handleOpenCreateModal]);

  const handleCreateBookFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setCreating(true);
    try {
      let entityIdToUse = selectedEntityId;

      if (targetEntityMode === 'new' || !entityIdToUse) {
        const createdEntity = await createEntity(
          user.uid,
          {
            name: entityName.trim() || 'My Microenterprise',
            legalType,
            industry: industry.trim() || 'Small Business',
            fiscalYearStart: '01-01',
            baseCurrency,
            spineColor,
          },
          isDemo
        );
        entityIdToUse = createdEntity.id;
      }

      const createdBook = await createJournalBook(
        user.uid,
        {
          entityId: entityIdToUse,
          title: bookTitle.trim() || 'General Journal',
          periodLabel: periodLabel.trim() || 'FY 2026',
          bookType,
          authorName: user.displayName || 'Bookkeeper',
        },
        isDemo
      );

      await seedSimpleAccounts(user.uid, isDemo, createdBook.id, entityIdToUse);

      setShowOpenBooksModal(false);
      navigate(`/books/${createdBook.id}`);
    } catch (err) {
      console.error('Failed creating journal book:', err);
    } finally {
      setCreating(false);
    }
  };

  const getBookStats = (bookId: string) => {
    const bookEntries = entries.filter((e) => (e.bookId || 'book_default_fy2026') === bookId);
    const posted = bookEntries.filter((e) => e.status === 'posted');
    const volume = posted.reduce((sum, e) => sum + e.totalDebit, 0);
    return {
      count: posted.length,
      volume,
    };
  };

  const handleOpenDeleteBook = async (book: JournalBook) => {
    setBookToDelete(book);
    setDeleteSummary(null);
    setDeleteBookError(null);
    if (!user) return;
    setLoadingDeleteSummary(true);
    try {
      const summary = await getBookDeleteSummary(user.uid, book.id, isDemo);
      setDeleteSummary(summary);
    } finally {
      setLoadingDeleteSummary(false);
    }
  };

  const handleConfirmDeleteBook = async () => {
    if (!user || !bookToDelete) return;
    setDeletingBook(true);
    setDeleteBookError(null);
    try {
      const deletedTitle = bookToDelete.title;
      await deleteJournalBook(user.uid, bookToDelete.id, isDemo);
      setBooks((prev) => prev.filter((b) => b.id !== bookToDelete.id));
      setEntries((prev) => prev.filter((e) => (e.bookId || 'book_default_fy2026') !== bookToDelete.id));
      setBookToDelete(null);
      setShelfNotice(t('bookshelf.bookDeletedToast').replace('{title}', deletedTitle));
    } catch (err) {
      console.error('Failed deleting journal book:', err);
      setDeleteBookError(
        err instanceof Error && err.message ? err.message : t('bookshelf.deleteBookError')
      );
    } finally {
      setDeletingBook(false);
    }
  };

  const handleConfirmDeleteEntity = async () => {
    if (!user || !entityToDelete) return;
    setDeletingEntity(true);
    setDeleteEntityError(null);
    try {
      const deletedName = entityToDelete.name;
      await deleteEntityBook(user.uid, entityToDelete.id, isDemo);
      setEntities((prev) => prev.filter((ent) => ent.id !== entityToDelete.id));
      setBooks((prev) => prev.filter((b) => b.entityId !== entityToDelete.id));
      if (selectedEntityId === entityToDelete.id) {
        const remaining = entities.filter((ent) => ent.id !== entityToDelete.id);
        setSelectedEntityId(remaining[0]?.id || '');
      }
      setEntityToDelete(null);
      setShelfNotice(t('bookshelf.entityDeletedToast').replace('{name}', deletedName));
    } catch (err) {
      console.error('Failed deleting entity:', err);
      setDeleteEntityError(
        err instanceof Error && err.message ? err.message : t('bookshelf.deleteBookError')
      );
    } finally {
      setDeletingEntity(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-8 pb-8 sm:pb-16">
      {/* Clean Canvas Header */}
      <div
        data-tour="shelf-header"
        className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4 pb-4 sm:pb-6 border-b border-slate-200/70 dark:border-slate-800 sticky top-0 z-10 -mx-1 px-1 bg-[var(--neo-bg)]/95 backdrop-blur-md pt-1"
      >
        <div className="space-y-0.5 sm:space-y-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-slate-900 dark:text-white truncate">
            Your Accounting Bookshelf
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 line-clamp-2">
            Open any book to record transactions through Journal, Ledger, Trial Balance, and Financial Health.
          </p>
        </div>

        <button
          type="button"
          data-tour="open-books-cta"
          onClick={() => handleOpenCreateModal()}
          className="neo-btn-primary inline-flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
        >
          <BookOpen className="w-4 h-4" />
          <span>Open Books</span>
        </button>
      </div>

      {shelfNotice && (
        <div
          role="status"
          className="neo-inset px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{shelfNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setShelfNotice(null)}
            aria-label={t('accounts.dismissAria')}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Entity Shelves */}
      {loading ? (
        <div className="py-16 flex items-center justify-center text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin mr-2" />
          <span className="text-sm font-medium">Loading bookshelf…</span>
        </div>
      ) : entities.length === 0 ? (
        <div className="max-w-lg mx-auto mt-6">
          <EmptyBookshelfState onAction={() => handleOpenCreateModal()} />
        </div>
      ) : (
        <div className="space-y-10">
          {entities.map((entity) => {
            const entityBooks = books.filter((b) => b.entityId === entity.id);
            return (
              <section key={entity.id} className="space-y-4">
                {/* Clean Entity Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center space-x-3">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: entity.spineColor || '#5c67e6' }}
                    />
                    <div>
                      <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                        {entity.name}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {entity.legalType} · {entity.baseCurrency} · {entityBooks.length}{' '}
                        {entityBooks.length === 1 ? 'Sub-Book' : 'Sub-Books'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {entityBooks.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteEntityError(null);
                          setEntityToDelete(entity);
                        }}
                        aria-label={t('bookshelf.deleteEntityAria').replace('{name}', entity.name)}
                        className="neo-btn inline-flex items-center space-x-1.5 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('bookshelf.deleteEntity')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenCreateModal(entity.id)}
                      className="neo-btn inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <FolderPlus className="w-3.5 h-3.5 text-brand-600" />
                      <span>New Sub-Book</span>
                    </button>
                  </div>
                </div>

                {/* Single-Level Sub-Books Grid */}
                {entityBooks.length === 0 ? (
                  <EmptyState
                    compact
                    illustrationVariant="bookshelf"
                    title="Your Bookshelf is Waiting"
                    description={`Create your first Journal Book under ${entity.name} to begin recording transactions.`}
                    actionLabel="Add a new book"
                    onAction={() => handleOpenCreateModal(entity.id)}
                  />
                ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {entityBooks.map((book) => {
                    const stats = getBookStats(book.id);
                    const stageLabelMap = {
                      journal: '1. Journal Book',
                      ledger: '2. Ledger',
                      'trial-balance': '3. Trial Balance',
                      health: '4. Financial Health',
                    };

                    return (
                      <div
                        key={book.id}
                        onClick={() => navigate(`/books/${book.id}`)}
                        className="group relative text-left neo-card p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-all cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/books/${book.id}`);
                            }}
                            aria-label={t('bookshelf.openBookAria').replace('{title}', book.title)}
                            className="flex-1 min-w-0 flex items-start space-x-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-lg"
                          >
                            <div
                              className="w-1.5 self-stretch rounded-full shrink-0"
                              style={{ backgroundColor: entity.spineColor || '#5c67e6' }}
                            />
                            <div className="min-w-0">
                              <p className="text-[11px] font-mono text-slate-400">
                                {BOOK_TYPE_LABELS[book.bookType]?.label || 'Journal Book'}
                              </p>
                              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white mt-0.5 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                                {book.title}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {book.periodLabel}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleOpenDeleteBook(book);
                              }}
                              aria-label={t('bookshelf.deleteBookAria').replace('{title}', book.title)}
                              title={t('bookshelf.deleteBook')}
                              className="min-w-[36px] min-h-[36px] p-2 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors flex items-center justify-center"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-brand-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs">
                          <span className="font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                            {stats.count} entries · {formatMoney(stats.volume, entity.baseCurrency)}
                          </span>
                          <span className="font-mono text-[11px] text-brand-600 dark:text-brand-400 font-semibold">
                            {stageLabelMap[book.currentStage]}
                          </span>
                        </div>

                        <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {book.revisionStatus === 'Closed' ? (
                            <Lock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          )}
                          <span className="truncate">
                            Revision {book.revisionNumber} · {book.revisionStatus}
                            {book.signedBy ? ` · Signed by ${book.signedBy}` : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* "Open Books -> Create New Journal Book" 2-Step Modal */}
      <Modal
        isOpen={showOpenBooksModal}
        onClose={() => setShowOpenBooksModal(false)}
        titleId="bookshelf-open-books-title"
        backdropClassName="bg-black/60 backdrop-blur-sm"
        panelClassName="w-full max-w-xl"
        closeOnBackdrop={!creating}
        closeOnEscape={!creating}
      >
        <div className="neo-card w-full p-5 sm:p-7 space-y-6 max-h-[90vh] overflow-y-auto">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-brand-600 dark:text-brand-400 font-bold">
                Open Books · Step {modalStep} of 2
              </p>
              <h2 id="bookshelf-open-books-title" className="text-lg font-display font-bold text-slate-900 dark:text-white mt-0.5">
                {modalStep === 1 ? 'Choose or Create Business Entity' : 'Create New Journal Book'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowOpenBooksModal(false)}
              className="neo-btn p-2 text-slate-500"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

            <form onSubmit={handleCreateBookFlow} className="space-y-5">
              {modalStep === 1 ? (
                <div className="space-y-4">
                  {entities.length > 0 && (
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setTargetEntityMode('existing')}
                        className={`p-3.5 text-left text-xs font-bold transition-all ${
                          targetEntityMode === 'existing'
                            ? 'neo-inset text-brand-600 dark:text-brand-400'
                            : 'neo-btn text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Layers className="w-4 h-4 mb-1.5" />
                        Existing Entity Shelf
                      </button>
                      <button
                        type="button"
                        onClick={() => setTargetEntityMode('new')}
                        className={`p-3.5 text-left text-xs font-bold transition-all ${
                          targetEntityMode === 'new'
                            ? 'neo-inset text-brand-600 dark:text-brand-400'
                            : 'neo-btn text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Building2 className="w-4 h-4 mb-1.5" />
                        New Business Entity
                      </button>
                    </div>
                  )}

                  {targetEntityMode === 'existing' && entities.length > 0 ? (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Select Business Entity
                      </label>
                      <select
                        value={selectedEntityId}
                        onChange={(e) => setSelectedEntityId(e.target.value)}
                        className="w-full neo-inset px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                      >
                        {entities.map((ent) => (
                          <option key={ent.id} value={ent.id}>
                            {ent.name} ({ent.legalType} · {ent.baseCurrency})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Business Entity Name
                        </label>
                        <input
                          type="text"
                          required
                          value={entityName}
                          onChange={(e) => setEntityName(e.target.value)}
                          placeholder="e.g., Harbor Coffee Roasters LLC"
                          className="w-full neo-inset px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Structure
                          </label>
                          <select
                            value={legalType}
                            onChange={(e) => setLegalType(e.target.value as EntityBook['legalType'])}
                            className="w-full neo-inset px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                          >
                            <option value="Sole Proprietorship">Sole Proprietorship</option>
                            <option value="LLC">LLC</option>
                            <option value="Freelance Studio">Freelance Studio</option>
                            <option value="Partnership">Partnership</option>
                            <option value="Corporation">Corporation</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Base Currency
                          </label>
                          <select
                            value={baseCurrency}
                            onChange={(e) => setBaseCurrency(e.target.value)}
                            className="w-full neo-inset px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                          >
                            <option value="USD">USD ($)</option>
                            <option value="EUR">EUR (€)</option>
                            <option value="GBP">GBP (£)</option>
                            <option value="CAD">CAD ($)</option>
                            <option value="PHP">PHP (₱)</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Industry / Focus
                        </label>
                        <input
                          type="text"
                          value={industry}
                          onChange={(e) => setIndustry(e.target.value)}
                          placeholder="e.g., Retail Bakery, Design Consulting"
                          className="w-full neo-inset px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                          Ledger Binder Color
                        </label>
                        <div className="flex items-center space-x-2.5">
                          {SPINE_COLORS.map((c) => (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => setSpineColor(c.hex)}
                              title={c.label}
                              className={`w-7 h-7 rounded-full transition-transform ${
                                spineColor === c.hex ? 'scale-110 ring-2 ring-slate-900 dark:ring-white ring-offset-2' : ''
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end pt-3">
                    <button
                      type="button"
                      onClick={() => setModalStep(2)}
                      className="neo-btn-primary inline-flex items-center space-x-2 px-5 py-2.5 text-xs font-bold"
                    >
                      <span>Continue to Journal Book</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Journal Book Title
                    </label>
                    <input
                      type="text"
                      required
                      value={bookTitle}
                      onChange={(e) => setBookTitle(e.target.value)}
                      placeholder="e.g., FY 2026 General Journal"
                      className="w-full neo-inset px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Fiscal Period Label
                      </label>
                      <input
                        type="text"
                        value={periodLabel}
                        onChange={(e) => setPeriodLabel(e.target.value)}
                        placeholder="Jan 1 – Dec 31, 2026"
                        className="w-full neo-inset px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Book Classification
                      </label>
                      <select
                        value={bookType}
                        onChange={(e) => setBookType(e.target.value as BookType)}
                        className="w-full neo-inset px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                      >
                        {(Object.keys(BOOK_TYPE_LABELS) as BookType[]).map((bt) => (
                          <option key={bt} value={bt}>
                            {BOOK_TYPE_LABELS[bt].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {BOOK_TYPE_LABELS[bookType].hint}
                  </p>

                  <div className="p-3 rounded-2xl neo-inset flex items-center gap-2.5 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Includes 13 Starter Accounts automatically (Checking, Cash, Receivables, Payables, Equity, Income &amp; Expenses).
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-3">
                    <button
                      type="button"
                      onClick={() => setModalStep(1)}
                      className="neo-btn px-4 py-2 text-xs font-bold"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={creating}
                      className="neo-btn-primary inline-flex items-center space-x-2 px-6 py-2.5 text-xs font-bold"
                    >
                      {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Open New Journal Book</span>
                    </button>
                  </div>
                </div>
              )}
            </form>
        </div>
      </Modal>

      {/* Delete Journal Book Confirmation Modal */}
      <Modal
        isOpen={Boolean(bookToDelete)}
        onClose={() => {
          if (!deletingBook) setBookToDelete(null);
        }}
        titleId="bookshelf-delete-book-title"
        backdropClassName="bg-black/60 backdrop-blur-sm"
        panelClassName="w-full max-w-md"
        closeOnBackdrop={!deletingBook}
        closeOnEscape={!deletingBook}
      >
        {bookToDelete && (
          <div className="neo-card w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="bookshelf-delete-book-title"
                  className="text-base font-display font-bold text-slate-900 dark:text-white"
                >
                  {t('bookshelf.deleteBookTitle')}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {t('bookshelf.deleteBookConfirmBody').replace('{title}', bookToDelete.title)}
                </p>
              </div>
            </div>

            {bookToDelete.revisionStatus === 'Closed' && (
              <div className="neo-inset p-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {t('bookshelf.deleteBookClosedWarning').replace(
                    '{rev}',
                    String(bookToDelete.revisionNumber || 1)
                  )}
                </span>
              </div>
            )}

            <div className="neo-inset p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              {loadingDeleteSummary ? (
                <div className="flex items-center gap-2 text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t('common.loading')}</span>
                </div>
              ) : (
                deleteSummary && (
                  <p>
                    {t('bookshelf.deleteBookCounts')
                      .replace('{entries}', String(deleteSummary.entriesCount))
                      .replace('{accounts}', String(deleteSummary.accountsCount))
                      .replace('{receipts}', String(deleteSummary.receiptsCount))}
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
                onClick={() => setBookToDelete(null)}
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
        )}
      </Modal>

      {/* Delete Business Entity Confirmation Modal */}
      <Modal
        isOpen={Boolean(entityToDelete)}
        onClose={() => {
          if (!deletingEntity) setEntityToDelete(null);
        }}
        titleId="bookshelf-delete-entity-title"
        backdropClassName="bg-black/60 backdrop-blur-sm"
        panelClassName="w-full max-w-md"
        closeOnBackdrop={!deletingEntity}
        closeOnEscape={!deletingEntity}
      >
        {entityToDelete && (
          <div className="neo-card w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="bookshelf-delete-entity-title"
                  className="text-base font-display font-bold text-slate-900 dark:text-white"
                >
                  {t('bookshelf.deleteEntityTitle')}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {t('bookshelf.deleteEntityConfirmBody').replace('{name}', entityToDelete.name)}
                </p>
              </div>
            </div>

            {deleteEntityError && (
              <div role="alert" className="neo-inset p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
                {deleteEntityError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingEntity}
                onClick={() => setEntityToDelete(null)}
                className="neo-btn px-4 py-2 text-xs font-bold min-h-[40px]"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={deletingEntity}
                onClick={() => void handleConfirmDeleteEntity()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
              >
                {deletingEntity ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('bookshelf.deletingBook')}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('bookshelf.confirmDeleteEntity')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default BookshelfPage;
