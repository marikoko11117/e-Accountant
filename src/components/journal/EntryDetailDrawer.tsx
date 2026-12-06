import React, { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  FilePenLine,
  Loader2,
  Lock,
  Paperclip,
  X,
  XCircle,
} from 'lucide-react';
import { JournalEntry } from '../../types/journal';
import { Modal } from '../common/Modal';
import { formatMoney } from '../../utils/money';
import { formatDisplayDate } from '../../utils/dates';
import { usePreferredDateFormat } from '../../utils/userPreferences';
import { useLanguage } from '../../context/LanguageContext';

export interface EntryDetailDrawerProps {
  entry: JournalEntry | null;
  allEntries: JournalEntry[];
  isOpen: boolean;
  onClose: () => void;
  onUpdateMeta: (entryId: string, updates: { description: string; notes?: string }) => Promise<void>;
  onCorrectEntry: (entry: JournalEntry) => void;
  onVoidEntry: (entryId: string, reason: string) => Promise<void>;
  onDuplicateEntry: (entry: JournalEntry) => void;
}

export const EntryDetailDrawer: React.FC<EntryDetailDrawerProps> = ({
  entry,
  allEntries,
  isOpen,
  onClose,
  onUpdateMeta,
  onCorrectEntry,
  onVoidEntry,
  onDuplicateEntry,
}) => {
  const { t } = useLanguage();
  const [dateFormat] = usePreferredDateFormat();

  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [metaDesc, setMetaDesc] = useState('');
  const [metaNotes, setMetaNotes] = useState('');
  const [metaError, setMetaError] = useState<string | null>(null);
  const [isSavingMeta, setIsSavingMeta] = useState(false);

  const [showVoidDialog, setShowVoidDialog] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);
  const [isVoiding, setIsVoiding] = useState(false);

  const [showAttachment, setShowAttachment] = useState(false);

  useEffect(() => {
    if (!entry) return;
    setIsEditingMeta(false);
    setMetaDesc(entry.description || '');
    setMetaNotes(entry.notes || '');
    setMetaError(null);
    setShowVoidDialog(false);
    setVoidReason('');
    setVoidError(null);
    setShowAttachment(false);
  }, [entry?.id, isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen || !entry) return null;

  const isVoided = entry.status === 'voided';
  const isLocked = Boolean(entry.isLocked || entry.auditStatus === 'Locked');
  const canModify = !isVoided && !isLocked;

  const correctsEntry = entry.correctsEntryId
    ? allEntries.find((e) => e.id === entry.correctsEntryId)
    : undefined;
  const correctedByEntry = entry.correctedByEntryId
    ? allEntries.find((e) => e.id === entry.correctedByEntryId)
    : undefined;

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = metaDesc.trim();
    if (!trimmed) {
      setMetaError(t('journal.descriptionRequired'));
      return;
    }
    setIsSavingMeta(true);
    setMetaError(null);
    try {
      await onUpdateMeta(entry.id, { description: trimmed, notes: metaNotes.trim() });
      setIsEditingMeta(false);
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = voidReason.trim();
    if (!trimmed) {
      setVoidError(t('journal.voidReasonRequired'));
      return;
    }
    setIsVoiding(true);
    setVoidError(null);
    try {
      await onVoidEntry(entry.id, trimmed);
      setShowVoidDialog(false);
      onClose();
    } catch (err) {
      setVoidError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setIsVoiding(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        titleId="entry-detail-drawer-title"
        alignClassName="items-stretch justify-end"
        overlayClassName="!p-0"
        panelClassName="w-full max-w-xl h-full"
        closeOnBackdrop={!isSavingMeta && !isVoiding}
        closeOnEscape={!isSavingMeta && !isVoiding}
      >
        <div className="h-full w-full bg-[var(--neo-surface)] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
          {/* Drawer Header */}
          <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('journal.drawerTitle')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="entry-detail-drawer-title"
                  className="text-lg font-bold font-mono text-slate-900 dark:text-white"
                >
                  {entry.entryNumber}
                </h2>
                {isVoided ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{t('status.voided')}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t('status.posted')}</span>
                  </span>
                )}
                {isLocked && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{entry.auditStatus || 'Locked'}</span>
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                <span>{formatDisplayDate(entry.entryDate, dateFormat)}</span>
                {entry.referenceNumber && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">Ref: {entry.referenceNumber}</span>
                  </>
                )}
                {entry.entryNature && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{entry.entryNature}</span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
            {isVoided && (
              <div
                role="status"
                className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 space-y-1"
              >
                <p className="font-bold">{t('journal.drawerVoidedNotice')}</p>
                {entry.voidReason && (
                  <p>
                    <span className="font-semibold">{t('journal.voidReasonPrefix')}</span> {entry.voidReason}
                  </p>
                )}
                {entry.voidedAt && (
                  <p className="text-[11px] opacity-80">
                    {t('journal.drawerVoidedAt')}: {formatDisplayDate(entry.voidedAt, dateFormat)}
                  </p>
                )}
              </div>
            )}

            {isLocked && !isVoided && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
                {t('journal.drawerLockedNotice')}
              </div>
            )}

            {(correctsEntry || correctedByEntry || entry.correctsEntryId || entry.correctedByEntryId) && (
              <div className="p-3 rounded-2xl neo-inset text-xs text-slate-700 dark:text-slate-300 space-y-1">
                {(correctsEntry || entry.correctsEntryId) && (
                  <p>
                    <span className="font-semibold">{t('journal.drawerCorrectsPrefix')}:</span>{' '}
                    <span className="font-mono font-bold">
                      {correctsEntry?.entryNumber || entry.correctsEntryId}
                    </span>
                  </p>
                )}
                {(correctedByEntry || entry.correctedByEntryId) && (
                  <p>
                    <span className="font-semibold">{t('journal.drawerCorrectedByPrefix')}:</span>{' '}
                    <span className="font-mono font-bold">
                      {correctedByEntry?.entryNumber || entry.correctedByEntryId}
                    </span>
                  </p>
                )}
              </div>
            )}

            {/* Description & Notes (or inline editor) */}
            {isEditingMeta ? (
              <form onSubmit={handleSaveMeta} className="neo-inset p-4 space-y-3">
                {metaError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300"
                  >
                    {metaError}
                  </div>
                )}
                <div>
                  <label
                    htmlFor="drawer-meta-description"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {t('journal.descriptionLabel')}
                  </label>
                  <input
                    id="drawer-meta-description"
                    type="text"
                    value={metaDesc}
                    onChange={(e) => setMetaDesc(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="drawer-meta-notes"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {t('journal.drawerNotesLabel')}
                  </label>
                  <textarea
                    id="drawer-meta-notes"
                    rows={3}
                    value={metaNotes}
                    onChange={(e) => setMetaNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isSavingMeta}
                    onClick={() => {
                      setIsEditingMeta(false);
                      setMetaDesc(entry.description || '');
                      setMetaNotes(entry.notes || '');
                      setMetaError(null);
                    }}
                    className="neo-btn px-3.5 py-2 text-xs font-semibold"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingMeta}
                    className="neo-btn-primary px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {isSavingMeta && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{t('journal.drawerSaveMeta')}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('journal.descriptionLabel')}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {entry.description}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('journal.drawerNotesLabel')}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    {entry.notes ? entry.notes : t('journal.drawerNoNotes')}
                  </p>
                </div>
              </div>
            )}

            {/* Journal Lines Table */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/60">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3">{t('common.account')}</th>
                    <th className="py-2.5 px-3 text-right text-emerald-700 dark:text-emerald-400">
                      {t('journal.debitLabel')}
                    </th>
                    <th className="py-2.5 px-3 text-right text-blue-700 dark:text-blue-400">
                      {t('journal.creditLabel')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {(entry.lines || []).map((line, i) => (
                    <tr key={line.id || i}>
                      <td className="py-2.5 px-3">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-brand-700 dark:text-brand-400">
                            {line.accountCode}
                          </span>
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {line.accountName}
                          </span>
                        </div>
                        {line.lineDescription && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {line.lineDescription}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {line.debit > 0 ? formatMoney(line.debit, entry.currency) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-400">
                        {line.credit > 0 ? formatMoney(line.credit, entry.currency) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 font-bold text-xs">
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                      {t('common.total')}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatMoney(entry.totalDebit, entry.currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400">
                      {formatMoney(entry.totalCredit, entry.currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Attachment */}
            {entry.attachmentUrl && (
              <div className="p-3.5 rounded-2xl neo-inset flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Paperclip className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {entry.attachmentName || t('journal.drawerAttachment')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAttachment(true)}
                  className="neo-btn px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{t('journal.drawerViewAttachment')}</span>
                </button>
              </div>
            )}

            {/* Audit Trail */}
            {entry.auditTrail && entry.auditTrail.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('journal.drawerAuditTrail')}
                </p>
                <div className="space-y-2">
                  {entry.auditTrail.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold capitalize text-slate-800 dark:text-slate-200">
                          {item.action}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {formatDisplayDate(item.timestamp, dateFormat)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Drawer Footer Actions */}
          <div className="shrink-0 px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-[var(--neo-surface)] flex flex-wrap items-center gap-2">
            {canModify && !isEditingMeta && (
              <button
                type="button"
                onClick={() => setIsEditingMeta(true)}
                className="neo-btn px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{t('journal.drawerEditMeta')}</span>
              </button>
            )}

            {canModify && (
              <button
                type="button"
                onClick={() => onCorrectEntry(entry)}
                className="neo-btn-primary px-3.5 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <FilePenLine className="w-3.5 h-3.5" />
                <span>{t('journal.drawerCorrectEntry')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onDuplicateEntry(entry)}
              className="neo-btn px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 min-h-[40px]"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{t('journal.drawerDuplicate')}</span>
            </button>

            {canModify && (
              <button
                type="button"
                onClick={() => {
                  setVoidReason('');
                  setVoidError(null);
                  setShowVoidDialog(true);
                }}
                className="ml-auto px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px]"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>{t('journal.drawerVoid')}</span>
              </button>
            )}
          </div>
        </div>
      </Modal>

      {/* Void Confirmation Modal */}
      <Modal
        isOpen={showVoidDialog}
        onClose={() => {
          if (!isVoiding) {
            setShowVoidDialog(false);
            setVoidError(null);
          }
        }}
        titleId="drawer-void-confirm-title"
        zIndexClass="z-popover"
        panelClassName="w-full max-w-md"
        closeOnBackdrop={!isVoiding}
        closeOnEscape={!isVoiding}
      >
        <form
          onSubmit={handleConfirmVoid}
          className="neo-card rounded-3xl p-6 bg-[var(--neo-surface)] space-y-4"
        >
          <div>
            <h3
              id="drawer-void-confirm-title"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              {t('journal.drawerVoidConfirmTitle')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {entry.entryNumber} · {entry.description}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
              {t('journal.drawerVoidConfirmBody')}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="drawer-void-reason-input"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              {t('journal.voidReasonLabel')}
            </label>
            <textarea
              id="drawer-void-reason-input"
              rows={3}
              value={voidReason}
              onChange={(e) => {
                setVoidReason(e.target.value);
                if (voidError) setVoidError(null);
              }}
              placeholder={t('journal.voidReasonPlaceholder')}
              className="w-full neo-inset px-3 py-2 rounded-xl text-xs text-slate-900 dark:text-white bg-transparent focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              required
            />
            {voidError && (
              <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                {voidError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isVoiding}
              onClick={() => {
                setShowVoidDialog(false);
                setVoidError(null);
              }}
              className="neo-btn px-4 py-2 text-xs font-semibold"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isVoiding || !voidReason.trim()}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              {isVoiding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{t('journal.confirmVoidAction')}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Attachment Preview Modal */}
      {entry.attachmentUrl && (
        <Modal
          isOpen={showAttachment}
          onClose={() => setShowAttachment(false)}
          titleId="drawer-attachment-title"
          zIndexClass="z-popover"
          panelClassName="w-full max-w-3xl"
        >
          <div className="w-full bg-white dark:bg-slate-900 rounded-3xl p-6 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3
                id="drawer-attachment-title"
                className="text-sm font-bold text-slate-900 dark:text-white truncate"
              >
                {entry.attachmentName || t('journal.drawerAttachment')}
              </h3>
              <button
                type="button"
                onClick={() => setShowAttachment(false)}
                aria-label={t('common.close')}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto flex items-center justify-center bg-slate-50 dark:bg-slate-950 rounded-2xl p-4">
              {entry.attachmentUrl.startsWith('data:application/pdf') ? (
                <iframe
                  src={entry.attachmentUrl}
                  className="w-full h-[500px] rounded-xl"
                  title="Receipt PDF"
                />
              ) : (
                <img
                  src={entry.attachmentUrl}
                  alt={entry.attachmentName || 'Receipt'}
                  className="max-w-full max-h-[500px] object-contain rounded-xl shadow-md"
                />
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
};

export default EntryDetailDrawer;
