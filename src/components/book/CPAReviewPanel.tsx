import React, { useState } from 'react';
import {
  ShieldCheck,
  MessageSquarePlus,
  Copy,
  Check,
  X,
  Lock,
  Loader2,
} from 'lucide-react';
import { JournalBook } from '../../types/book';
import { JournalEntry } from '../../types/journal';

interface CPAReviewPanelProps {
  book: JournalBook;
  entries: JournalEntry[];
  isCpaViewMode: boolean;
  onToggleCpaViewMode: (next: boolean) => void;
  onAddComment: (payload: {
    entryId?: string;
    entryNumber?: string;
    author: string;
    text: string;
  }) => Promise<void>;
  onApproveTrialBalance: (reviewerName: string) => Promise<void>;
  onCloseDrawer: () => void;
}

export const CPAReviewPanel: React.FC<CPAReviewPanelProps> = ({
  book,
  entries,
  isCpaViewMode,
  onToggleCpaViewMode,
  onAddComment,
  onApproveTrialBalance,
  onCloseDrawer,
}) => {
  const [reviewerName, setReviewerName] = useState(
    book.cpaReviewerName || 'Maria Santos, CPA (PRC #0148291)'
  );
  const [selectedEntryId, setSelectedEntryId] = useState<string>('');
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl = `${window.location.origin}/books/${book.id}?cpaView=1`;

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setSubmitting(true);
    try {
      const targetEntry = entries.find((en) => en.id === selectedEntryId);
      await onAddComment({
        entryId: targetEntry?.id,
        entryNumber: targetEntry?.entryNumber,
        author: reviewerName.trim() || 'Reviewing CPA',
        text: commentText.trim(),
      });
      setCommentText('');
      setSelectedEntryId('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      await onApproveTrialBalance(reviewerName.trim() || 'Reviewing CPA');
    } finally {
      setApproving(false);
    }
  };

  const comments = book.cpaComments || [];

  return (
    <div className="neo-card p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
            Collaborative CPA Review Workspace
          </span>
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white mt-0.5">
            External Accountant Inspection &amp; Sign-Off
          </h3>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onToggleCpaViewMode(!isCpaViewMode)}
            className={`px-3.5 py-2 text-xs font-bold whitespace-nowrap ${
              isCpaViewMode ? 'neo-btn-primary text-white' : 'neo-btn'
            }`}
          >
            {isCpaViewMode ? 'Exit CPA Read-Only View' : 'Preview CPA View Mode'}
          </button>

          <button
            type="button"
            onClick={onCloseDrawer}
            className="neo-btn p-2 text-slate-500"
            aria-label="Close CPA Review Panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Shareable Review Link & Approval Seal */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="neo-inset p-4 space-y-2.5">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
            CPA Inspection Link (Read-Only Draft Guard)
          </span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="CPA Shareable Review Link"
              className="flex-1 neo-card px-3 py-2 text-[11px] font-mono text-slate-600 dark:text-slate-300 focus:outline-none truncate"
            />
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="neo-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-brand-600" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            CPA View restricts direct book editing while allowing stamp verification and entry comments.
          </p>
        </div>

        <div className="neo-inset p-4 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                Trial Balance Sign-Off
              </span>
              {book.cpaReviewApproved ? (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold mt-1 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    Approved by {book.cpaReviewerName} (
                    {book.cpaReviewedAt ? book.cpaReviewedAt.slice(0, 10) : 'Verified'})
                  </span>
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Awaiting external CPA approval for Revision {book.revisionNumber}.
                </p>
              )}
            </div>

            {book.revisionStatus === 'Closed' && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400 shrink-0">
                <Lock className="w-3 h-3" />
                <span>Closed</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              placeholder="CPA Name & PRC License #"
              className="flex-1 neo-card px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleApprove}
              disabled={approving}
              className="neo-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {approving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span>{book.cpaReviewApproved ? 'Re-Approve TB' : 'Approve Trial Balance'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Add Entry-Level Review Comment */}
      <form onSubmit={handlePostComment} className="neo-inset p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
            <MessageSquarePlus className="w-3.5 h-3.5 text-brand-600" />
            <span>Pin Line-Item Review Note ({comments.length})</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4">
            <select
              aria-label="Target journal entry for comment"
              value={selectedEntryId}
              onChange={(e) => setSelectedEntryId(e.target.value)}
              className="w-full neo-card px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
            >
              <option value="">General Book Comment</option>
              {entries.slice(0, 30).map((en) => (
                <option key={en.id} value={en.id}>
                  {en.entryNumber} · {en.description.slice(0, 28)}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-6">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="e.g., Request Official Receipt copy or reclassify to Equipment 1500…"
              className="w-full neo-card px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submitting || !commentText.trim()}
              className="neo-btn w-full py-2 px-3 text-xs font-bold text-brand-600 dark:text-brand-400 disabled:opacity-40"
            >
              {submitting ? 'Posting…' : 'Post Note'}
            </button>
          </div>
        </div>

        {comments.length > 0 && (
          <div className="space-y-2 max-h-40 overflow-y-auto pt-2 border-t border-slate-200/70 dark:border-slate-800">
            {comments.map((c) => (
              <div
                key={c.id}
                className="flex items-start justify-between gap-3 text-xs py-1.5 border-b border-slate-200/50 dark:border-slate-800 last:border-none"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <strong className="font-sans text-slate-900 dark:text-white">{c.author}</strong>
                    {c.entryNumber && (
                      <span className="text-brand-600 dark:text-brand-400 font-bold">
                        · {c.entryNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">{c.text}</p>
                </div>
                <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                  {c.timestamp.slice(0, 10)}
                </span>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
};

export default CPAReviewPanel;
