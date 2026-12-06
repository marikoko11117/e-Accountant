import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  History,
  ChevronRight,
  Save,
  Lock,
  Eye,
  Stamp,
  Trash2,
} from 'lucide-react';
import { EntityBook, JournalBook, BookStage, RevisionStatus } from '../../types/book';
import { Modal } from '../common/Modal';
import { useLanguage } from '../../context/LanguageContext';

interface BookWorkspaceHeaderProps {
  entity: EntityBook | null;
  book: JournalBook;
  siblingBooks: JournalBook[];
  activeStage: BookStage;
  onChangeStage: (stage: BookStage) => void;
  onUpdateRevision: (
    revisionNumber: number,
    revisionStatus: RevisionStatus,
    note: string
  ) => Promise<void>;
  onOpenDigitalSignature?: () => void;
  onOpenCpaReview?: () => void;
  onDeleteBook?: () => void;
  isCpaViewMode?: boolean;
}

const STAGES: Array<{
  id: BookStage;
  step: string;
  label: string;
}> = [
  { id: 'journal', step: '1', label: 'Journal Book' },
  { id: 'ledger', step: '2', label: 'Ledger' },
  { id: 'trial-balance', step: '3', label: 'Trial Balance' },
  { id: 'health', step: '4', label: 'Financial Health' },
];

const REVISION_STATUSES: RevisionStatus[] = ['Unadjusted', 'Adjusted', 'Closing', 'Closed'];

export const BookWorkspaceHeader: React.FC<BookWorkspaceHeaderProps> = ({
  entity,
  book,
  siblingBooks,
  activeStage,
  onChangeStage,
  onUpdateRevision,
  onOpenDigitalSignature,
  onOpenCpaReview,
  onDeleteBook,
  isCpaViewMode = false,
}) => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [revNumber, setRevNumber] = useState<number>(book.revisionNumber || 1);
  const [revStatus, setRevStatus] = useState<RevisionStatus>(book.revisionStatus || 'Unadjusted');
  const [revNote, setRevNote] = useState('');
  const [savingRev, setSavingRev] = useState(false);

  const activeStageMeta = STAGES.find((s) => s.id === activeStage) || STAGES[0];

  const handleSaveRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRev(true);
    try {
      await onUpdateRevision(revNumber, revStatus, revNote.trim() || `Marked Revision ${revNumber} - ${revStatus}`);
      setRevNote('');
      setShowRevisionModal(false);
    } finally {
      setSavingRev(false);
    }
  };

  return (
    <div className="space-y-3 pb-4 border-b border-slate-200/70 dark:border-slate-800">
      {/* Compact Breadcrumb + Permanent Stage & Revision Tracker */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center flex-wrap gap-2 min-w-0 text-xs">
          <Link
            to="/shelf"
            className="neo-btn inline-flex items-center space-x-1.5 px-3 py-1.5 font-semibold whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Shelf</span>
          </Link>

          <span
            className="w-2.5 h-2.5 rounded-full shrink-0 ml-1"
            style={{ backgroundColor: entity?.spineColor || '#5c67e6' }}
          />
          <span className="font-medium text-slate-500 dark:text-slate-400 truncate">
            {entity?.name || 'Business Entity'}
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            aria-label="Switch Sub-Book"
            value={book.id}
            onChange={(e) => navigate(`/books/${e.target.value}`)}
            className="neo-inset px-3 py-1.5 font-display font-bold text-slate-900 dark:text-white focus:outline-none max-w-[260px]"
          >
            {siblingBooks.map((sb) => (
              <option key={sb.id} value={sb.id}>
                {sb.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <span className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400 whitespace-nowrap">
            [ {activeStageMeta.step}. {activeStageMeta.label} ]
          </span>
          <button
            type="button"
            onClick={() => {
              setRevNumber(book.revisionNumber || 1);
              setRevStatus(book.revisionStatus || 'Unadjusted');
              setShowRevisionModal(true);
            }}
            className="neo-btn px-3 py-1.5 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 hover:text-brand-600 inline-flex items-center space-x-1.5 whitespace-nowrap shrink-0"
            title="Update revision number & accounting cycle status"
          >
            <History className="w-3.5 h-3.5 text-brand-600" />
            <span>
              Revision {book.revisionNumber} - {book.revisionStatus}
            </span>
          </button>

          {onOpenCpaReview && (
            <button
              type="button"
              onClick={onOpenCpaReview}
              className={`px-3 py-1.5 text-xs font-bold inline-flex items-center space-x-1.5 whitespace-nowrap shrink-0 ${
                isCpaViewMode ? 'neo-btn-primary text-white' : 'neo-btn text-slate-700 dark:text-slate-200'
              }`}
              title="Inspect CPA View & shareable review notes"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{isCpaViewMode ? 'CPA View Active' : 'CPA View'}</span>
            </button>
          )}

          {onOpenDigitalSignature && book.revisionStatus !== 'Closed' && (
            <button
              type="button"
              onClick={onOpenDigitalSignature}
              className="neo-btn-primary px-3.5 py-1.5 text-xs font-bold inline-flex items-center space-x-1.5 whitespace-nowrap shrink-0"
              title="Trigger Close Book & Sign ritual to stamp and lock historical entries"
            >
              <Stamp className="w-3.5 h-3.5" />
              <span>Close Book &amp; Sign</span>
            </button>
          )}

          {book.revisionStatus === 'Closed' && (
            <span
              className="neo-inset px-3 py-1.5 text-[11px] font-mono font-bold text-rose-700 dark:text-rose-400 inline-flex items-center space-x-1.5 whitespace-nowrap shrink-0"
              title={book.signedBy ? `Signed by ${book.signedBy}` : 'Closed & Signed'}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {book.signedBy ? `Signed · ${book.signedBy}` : 'Closed & Locked'}
              </span>
            </span>
          )}

          {onDeleteBook && !isCpaViewMode && (
            <button
              type="button"
              onClick={onDeleteBook}
              aria-label={t('bookshelf.deleteBookAria').replace('{title}', book.title)}
              title={t('bookshelf.deleteBook')}
              className="neo-btn px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center space-x-1.5 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('bookshelf.deleteBook')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Slim Sequential 4-Tab Bar */}
      <div className="neo-inset p-1 grid grid-cols-2 md:grid-cols-4 gap-1">
        {STAGES.map((stage) => {
          const isCurrent = activeStage === stage.id;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => onChangeStage(stage.id)}
              className={`px-3 py-2 text-xs font-semibold transition-colors text-center truncate ${
                isCurrent
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {stage.step}. {stage.label}
            </button>
          );
        })}
      </div>

      {/* Revision & Status History Modal */}
      <Modal
        isOpen={showRevisionModal}
        onClose={() => setShowRevisionModal(false)}
        titleId="book-revision-modal-title"
        panelClassName="w-full max-w-md"
      >
        <div className="neo-card w-full p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto">
          <div>
            <h3 id="book-revision-modal-title" className="text-base font-display font-bold text-slate-900 dark:text-white">
              Book Revision &amp; Status Log
            </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Track adjusting stages and CPA sign-off revisions for {book.title}.
              </p>
            </div>

            <form onSubmit={handleSaveRevision} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Revision #
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={revNumber}
                    onChange={(e) => setRevNumber(Math.max(1, Number(e.target.value)))}
                    className="w-full neo-inset px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Cycle Status
                  </label>
                  <select
                    value={revStatus}
                    onChange={(e) => setRevStatus(e.target.value as RevisionStatus)}
                    className="w-full neo-inset px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                  >
                    {REVISION_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Revision Note
                </label>
                <input
                  type="text"
                  value={revNote}
                  onChange={(e) => setRevNote(e.target.value)}
                  placeholder="e.g., Added month-end depreciation & accruals"
                  className="w-full neo-inset px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              {book.revisionHistory && book.revisionHistory.length > 0 && (
                <div className="neo-inset p-3 max-h-36 overflow-y-auto space-y-2">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    Revision History
                  </p>
                  {book.revisionHistory.map((h, i) => (
                    <div key={i} className="text-[11px] border-b border-slate-200/50 dark:border-slate-800 pb-1.5 last:border-none">
                      <span className="font-mono font-bold text-brand-600 dark:text-brand-400">
                        Rev {h.revisionNumber} · {h.status}
                      </span>
                      <p className="text-slate-600 dark:text-slate-300">{h.note}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRevisionModal(false)}
                  className="neo-btn px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRev}
                  className="neo-btn-primary inline-flex items-center space-x-1.5 px-5 py-2 text-xs font-bold"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingRev ? 'Saving…' : 'Update Status'}</span>
                </button>
              </div>
          </form>
        </div>
      </Modal>
    </div>
  );
};
