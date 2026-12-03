import React, { useState, useMemo } from 'react';
import { Lock, Stamp, ShieldCheck, CheckCircle2, X, Loader2 } from 'lucide-react';
import { JournalBook, EntityBook } from '../../types/book';
import { JournalEntry } from '../../types/journal';
import { Modal } from '../common/Modal';
import { todayLocalISO } from '../../utils/dates';

interface DigitalSignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  book: JournalBook;
  entity: EntityBook | null;
  entries: JournalEntry[];
  defaultSignerName?: string;
  isBalanced: boolean;
  onConfirmCloseAndSign: (signature: {
    signedBy: string;
    signedRole: 'Owner / Proprietor' | 'Reviewing CPA';
    signatureNote: string;
    signatureStampCode: string;
  }) => Promise<void>;
}

export const DigitalSignatureModal: React.FC<DigitalSignatureModalProps> = ({
  isOpen,
  onClose,
  book,
  entity,
  entries,
  defaultSignerName = '',
  isBalanced,
  onConfirmCloseAndSign,
}) => {
  const [signedBy, setSignedBy] = useState(defaultSignerName || 'Proprietor / CPA');
  const [signedRole, setSignedRole] = useState<'Owner / Proprietor' | 'Reviewing CPA'>(
    'Owner / Proprietor'
  );
  const [signatureNote, setSignatureNote] = useState(
    'Verified period entries, adjusting entries, and trial balance equality.'
  );
  const [confirmCheck, setConfirmCheck] = useState(true);
  const [ritualPhase, setRitualPhase] = useState<'ready' | 'stamping' | 'stamped'>('ready');
  const [error, setError] = useState<string | null>(null);

  const postedEntries = useMemo(
    () => entries.filter((e) => e.status === 'posted'),
    [entries]
  );

  const stampCode = useMemo(() => {
    const prefix = (book.pagePrefix || 'J').toUpperCase();
    const yr = new Date().getFullYear();
    return `SEAL-${prefix}-${yr}-R${(book.revisionNumber || 1) + 1}`;
  }, [book.pagePrefix, book.revisionNumber]);

  const handleStampRitual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signedBy.trim()) {
      setError('Enter the full name of the signatory before stamping.');
      return;
    }
    if (!confirmCheck) {
      setError('Please confirm that historical entries should be locked.');
      return;
    }

    setError(null);
    setRitualPhase('stamping');

    try {
      // Allow tactile stamp animation to register cleanly on screen
      await new Promise((resolve) => setTimeout(resolve, 480));
      await onConfirmCloseAndSign({
        signedBy: signedBy.trim(),
        signedRole,
        signatureNote: signatureNote.trim(),
        signatureStampCode: stampCode,
      });
      setRitualPhase('stamped');
    } catch (err: unknown) {
      setRitualPhase('ready');
      setError(err instanceof Error ? err.message : 'Unable to stamp and close this book.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      titleId="close-book-sign-title"
      closeOnBackdrop={ritualPhase !== 'stamping'}
      closeOnEscape={ritualPhase !== 'stamping'}
      backdropClassName="bg-black/65 backdrop-blur-sm"
      panelClassName="w-full max-w-xl"
    >
      <div className="neo-card w-full p-5 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
              Close Book &amp; Sign Ritual
            </span>
            <h2
              id="close-book-sign-title"
              className="text-lg font-display font-bold text-slate-900 dark:text-white mt-0.5"
            >
              Digital Signature &amp; Period Lock
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {entity?.name || 'Entity'} · {book.title} ({book.periodLabel})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={ritualPhase === 'stamping'}
            className="neo-btn p-2 text-slate-500 disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="neo-inset p-3.5 grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
          <div>
            <span className="font-sans text-[11px] text-slate-500 block">Entries to Lock</span>
            <strong className="text-slate-900 dark:text-white">
              {postedEntries.length} posted
            </strong>
          </div>
          <div>
            <span className="font-sans text-[11px] text-slate-500 block">Trial Balance</span>
            <strong className={isBalanced ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}>
              {isBalanced ? 'Balanced' : 'Unbalanced'}
            </strong>
          </div>
          <div className="text-right">
            <span className="font-sans text-[11px] text-slate-500 block">Seal Code</span>
            <strong className="text-brand-600 dark:text-brand-400">{stampCode}</strong>
          </div>
        </div>

        {/* Interactive Form vs Tactile Stamped Impression */}
        {ritualPhase === 'stamped' ? (
          <div className="space-y-5 py-2">
            <div className="neo-inset p-6 flex flex-col items-center text-center space-y-4">
              <div className="neo-stamp-animate neo-card px-6 py-4 rounded-xl border-2 border-dashed border-rose-600/60 dark:border-rose-400/60 space-y-1">
                <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-rose-700 dark:text-rose-400">
                  <Stamp className="w-4 h-4" />
                  <span>CLOSED &amp; SIGNED</span>
                </div>
                <p className="font-serif italic text-xl font-bold text-slate-900 dark:text-white pt-1">
                  {signedBy}
                </p>
                <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {signedRole} · {stampCode} · {todayLocalISO()}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {postedEntries.length} historical journal entries are now stamped Locked.
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md">
                Future corrections must be recorded as formal Adjusting Journal Entries (AJE) or after reopening this book revision.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="neo-btn-primary px-6 py-2.5 text-xs font-bold"
              >
                Return to Locked Book
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleStampRitual} className="space-y-4">
            {/* Signatory Role Selector */}
            <div className="grid grid-cols-2 gap-2.5">
              {(['Owner / Proprietor', 'Reviewing CPA'] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setSignedRole(role)}
                  className={`py-2.5 px-3 text-xs font-bold text-center transition-colors ${
                    signedRole === role
                      ? 'neo-inset text-brand-600 dark:text-brand-400'
                      : 'neo-btn text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Signatory Full Name
                </label>
                <input
                  type="text"
                  required
                  value={signedBy}
                  onChange={(e) => setSignedBy(e.target.value)}
                  placeholder="e.g., Maria Santos, CPA"
                  className="w-full neo-inset px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Live Signature Preview
                </label>
                <div className="neo-inset px-3.5 py-2 min-h-[38px] flex items-center justify-between">
                  <span className="font-serif italic text-base font-bold text-slate-900 dark:text-white truncate">
                    {signedBy || 'Signatory Name'}
                  </span>
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 ml-2" />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Closing Certification Note
              </label>
              <input
                type="text"
                value={signatureNote}
                onChange={(e) => setSignatureNote(e.target.value)}
                placeholder="Attestation or CPA PRC license reference…"
                className="w-full neo-inset px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <label className="neo-inset p-3.5 flex items-start gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={confirmCheck}
                onChange={(e) => setConfirmCheck(e.target.checked)}
                className="mt-0.5 rounded text-brand-600"
              />
              <span className="text-slate-700 dark:text-slate-300 leading-relaxed">
                Lock all historical journal entries in <strong>{book.title}</strong> and stamp this revision as{' '}
                <strong className="font-mono">Closed</strong>.
              </span>
            </label>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                disabled={ritualPhase === 'stamping'}
                className="neo-btn px-4 py-2.5 text-xs font-bold disabled:opacity-40"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={ritualPhase === 'stamping'}
                className="neo-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold disabled:opacity-60"
              >
                {ritualPhase === 'stamping' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Stamping Ledger Closed…</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Stamp &amp; Close Book</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};

export default DigitalSignatureModal;
