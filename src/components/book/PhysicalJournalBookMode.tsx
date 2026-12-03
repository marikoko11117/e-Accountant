import React, { useState, useMemo, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  CheckCircle2,
  Scale,
  Loader2,
  Edit3,
  AlertCircle,
  Lock,
  LayoutList,
  Table2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Account } from '../../types/account';
import { JournalEntry, AuditStampStatus } from '../../types/journal';
import { JournalBook } from '../../types/book';
import { useJournalDraft } from '../../context/JournalDraftContext';
import { CleanAccountPicker } from '../journal/CleanAccountPicker';
import { BadgeStamp } from '../common/BadgeStamp';
import { useMediaQuery } from '../layout/ResponsiveLayoutEngine';
import { formatMoney } from '../../utils/formatMoney';

interface PhysicalJournalBookModeProps {
  book: JournalBook;
  accounts: Account[];
  postedEntries: JournalEntry[];
  onPostDraft: () => Promise<void>;
  isPosting: boolean;
  postError: string | null;
  onEditExistingEntry: (entry: JournalEntry) => void;
  onSwitchToDeepDive: () => void;
  onChangeEntryAuditStatus?: (entryId: string, status: AuditStampStatus) => Promise<void>;
  readOnly?: boolean;
  hideFooterActions?: boolean;
  currency?: string;
}

const ENTRIES_PER_PAGE = 6;

function formatShortBookDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const PhysicalJournalBookMode: React.FC<PhysicalJournalBookModeProps> = ({
  book,
  accounts,
  postedEntries,
  onPostDraft,
  isPosting,
  postError,
  onEditExistingEntry,
  onSwitchToDeepDive,
  onChangeEntryAuditStatus,
  readOnly = false,
  hideFooterActions = false,
  currency = 'USD',
}) => {
  const {
    draft,
    totalDebit,
    totalCredit,
    difference,
    isBalanced,
    updateField,
    updateLine,
    addLine,
    removeLine,
    autoBalanceDraft,
  } = useJournalDraft();

  const isSmallTouch = useMediaQuery('(max-width: 767px)');
  const [viewScope, setViewScope] = useState<'chronological' | 'active-only'>('chronological');
  const [sheetLayoutOverride, setSheetLayoutOverride] = useState<'auto' | 'cards' | 'table'>('auto');
  const [bookZoom, setBookZoom] = useState<number>(1);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const paperContentRef = useRef<HTMLDivElement | null>(null);

  const clampZoom = (val: number) => Math.min(2.2, Math.max(1, Math.round(val * 100) / 100));

  const handlePaperTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = bookZoom;
    }
  };

  const handlePaperTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (dist > 0) {
        const scaleRatio = dist / pinchStartDistRef.current;
        setBookZoom(clampZoom(pinchStartZoomRef.current * scaleRatio));
      }
    }
  };

  const handlePaperTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      pinchStartDistRef.current = null;
    }
  };

  const renderTouchCards =
    sheetLayoutOverride === 'cards' || (sheetLayoutOverride === 'auto' && isSmallTouch);

  // Chronological ascending order mimics flipping through a real physical book front-to-back
  const chronologicalEntries = useMemo(() => {
    return [...postedEntries]
      .filter((e) => e.status !== 'voided' && e.status !== 'draft')
      .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.entryNumber.localeCompare(b.entryNumber));
  }, [postedEntries]);

  const totalPages = Math.max(1, Math.ceil((chronologicalEntries.length + 1) / ENTRIES_PER_PAGE));
  const [pageIndex, setPageIndex] = useState<number>(totalPages - 1);

  const clampedPageIndex = Math.min(pageIndex, totalPages - 1);
  const isLastPage = clampedPageIndex === totalPages - 1;
  const pageCode = `${book.pagePrefix || 'J'}-${String(clampedPageIndex + 1).padStart(2, '0')}`;

  const pageHistoryEntries = useMemo(() => {
    if (viewScope === 'active-only') return [];
    const start = clampedPageIndex * ENTRIES_PER_PAGE;
    return chronologicalEntries.slice(start, start + ENTRIES_PER_PAGE);
  }, [chronologicalEntries, clampedPageIndex, viewScope]);

  const pageHistoryDr = pageHistoryEntries.reduce((s, e) => s + e.totalDebit, 0);
  const pageHistoryCr = pageHistoryEntries.reduce((s, e) => s + e.totalCredit, 0);

  return (
    <div className="space-y-4">
      {/* Slim Notebook Scope & Page Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="neo-inset p-1 flex items-center space-x-1 w-fit">
            <button
              type="button"
              onClick={() => setViewScope('active-only')}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewScope === 'active-only'
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Active Entry
            </button>
            <button
              type="button"
              onClick={() => {
                setViewScope('chronological');
                setPageIndex(totalPages - 1);
              }}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewScope === 'chronological'
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Flip Pages ({chronologicalEntries.length})
            </button>
          </div>

          <div className="neo-inset p-1 flex items-center space-x-1 w-fit">
            <button
              type="button"
              onClick={() => setSheetLayoutOverride('cards')}
              className={`min-h-[38px] px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                renderTouchCards
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              title="Touch-friendly stacked notebook cards"
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setSheetLayoutOverride('table')}
              className={`min-h-[38px] px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                !renderTouchCards
                  ? 'neo-btn-primary text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              title="Full ruled ledger table"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Ruled</span>
            </button>
          </div>

          {/* Pinch-Zoom & Compact Scale Controls */}
          <div className="neo-inset p-1 flex items-center space-x-1 w-fit" aria-label="Physical book zoom controls">
            <button
              type="button"
              onClick={() => setBookZoom((z) => clampZoom(z - 0.2))}
              disabled={bookZoom <= 1}
              aria-label="Zoom out physical book"
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-40"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setBookZoom(1)}
              title="Reset zoom to 100%"
              className="min-h-[38px] px-2 text-[11px] font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200"
            >
              {Math.round(bookZoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setBookZoom((z) => clampZoom(z + 0.2))}
              disabled={bookZoom >= 2.2}
              aria-label="Zoom in physical book"
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-40"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {viewScope === 'chronological' && (
          <div className="flex items-center space-x-1.5">
            <button
              type="button"
              disabled={clampedPageIndex === 0}
              onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              className="neo-btn min-h-[40px] min-w-[40px] inline-flex items-center justify-center p-1.5 disabled:opacity-40"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono text-xs font-semibold px-2 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Page {pageCode} / {book.pagePrefix || 'J'}-{String(totalPages).padStart(2, '0')}
            </span>
            <button
              type="button"
              disabled={isLastPage}
              onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
              className="neo-btn min-h-[40px] min-w-[40px] inline-flex items-center justify-center p-1.5 disabled:opacity-40"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Physical Ruled Ledger Paper Sheet (supports 2-finger pinch zoom 1.0x-2.2x) */}
      <div className="neo-card p-3 sm:p-5 bg-[#fcfbf7] dark:bg-[#141a29]">
        <div
          onTouchStart={handlePaperTouchStart}
          onTouchMove={handlePaperTouchMove}
          onTouchEnd={handlePaperTouchEnd}
          className="rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-[#fffef9] dark:bg-[#111726] overflow-auto"
        >
          <div
            ref={paperContentRef}
            style={
              bookZoom !== 1
                ? {
                    transform: `scale(${bookZoom})`,
                    transformOrigin: 'top left',
                    width: `${Math.round(100 * bookZoom)}%`,
                    maxWidth: 'none',
                    marginBottom: paperContentRef.current
                      ? `${Math.round(paperContentRef.current.offsetHeight * (bookZoom - 1))}px`
                      : undefined,
                  }
                : undefined
            }
          >
          {/* Paper Sheet Page Header */}
          <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b-2 border-slate-400 dark:border-slate-600 bg-[#f6f4ea] dark:bg-slate-900">
            <div className="min-w-0">
              <h3 className="font-serif text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-wide truncate">
                GENERAL JOURNAL — {book.title}
              </h3>
              <p className="text-[11px] font-mono text-slate-500">
                {book.periodLabel} · Revision {book.revisionNumber} ({book.revisionStatus})
              </p>
            </div>
            <div className="text-right font-mono space-y-1 shrink-0">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Page {pageCode}
              </span>
              {book.revisionStatus === 'Closed' && (
                <BadgeStamp
                  compact
                  label="Closed & Signed"
                  status="Locked"
                  referenceCode={book.signatureStampCode || book.signedBy}
                />
              )}
            </div>
          </div>

          {renderTouchCards ? (
            <div className="divide-y divide-slate-300/80 dark:divide-slate-700 text-xs">
              {/* Mobile/Touch Chronological Entry Cards */}
              {pageHistoryEntries.map((entry) => {
                const orderedLines = [...(entry.lines || [])].sort((a, b) => {
                  if (a.debit > 0 && b.debit === 0) return -1;
                  if (b.debit > 0 && a.debit === 0) return 1;
                  return a.orderIndex - b.orderIndex;
                });

                return (
                  <div key={entry.id} className="p-3.5 space-y-2.5 bg-[#fffef9] dark:bg-[#111726]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="font-serif font-bold text-slate-800 dark:text-slate-100">
                          {formatShortBookDate(entry.entryDate)}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {entry.entryNumber}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {(entry.entryNature === 'adjusting' ||
                          entry.isLocked ||
                          (entry.auditStatus && entry.auditStatus !== 'Pending') ||
                          onChangeEntryAuditStatus) && (
                          <BadgeStamp
                            compact
                            entryNature={entry.entryNature || 'operating'}
                            status={entry.auditStatus || (entry.isLocked ? 'Locked' : 'Pending')}
                            onStatusChange={
                              onChangeEntryAuditStatus
                                ? (next) => onChangeEntryAuditStatus(entry.id, next)
                                : undefined
                            }
                          />
                        )}
                        {entry.isLocked || entry.auditStatus === 'Locked' || readOnly ? (
                          <span
                            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center text-rose-500 dark:text-rose-400"
                            title={readOnly ? 'Read-only CPA View' : 'Entry stamped LOCKED'}
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onEditExistingEntry(entry)}
                            title="Load entry into active editor"
                            className="neo-btn min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-500 hover:text-brand-600"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 pl-1 border-l-2 border-sky-200 dark:border-slate-700">
                      {orderedLines.map((line) => {
                        const isCreditLine = line.credit > 0;
                        return (
                          <div
                            key={line.id}
                            className={`flex items-baseline justify-between gap-2 pl-2.5 py-0.5 ${
                              isCreditLine ? 'pl-6' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <span
                                className={`font-serif text-slate-900 dark:text-slate-100 ${
                                  isCreditLine ? 'font-normal' : 'font-semibold'
                                }`}
                              >
                                {line.accountName}
                              </span>
                              <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                                ({line.accountCode})
                              </span>
                            </div>
                            <span
                              className={`font-mono font-bold tabular-nums shrink-0 ${
                                isCreditLine
                                  ? 'text-blue-700 dark:text-blue-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {isCreditLine
                                ? `CR ${formatMoney(line.credit, entry.currency || currency)}`
                                : `DR ${formatMoney(line.debit, entry.currency || currency)}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <p className="font-serif italic text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50 rounded-lg px-2.5 py-1.5">
                      ({entry.description}
                      {entry.referenceNumber ? ` · Ref: ${entry.referenceNumber}` : ''})
                    </p>
                  </div>
                );
              })}

              {/* Mobile/Touch Live-Synced Active Draft */}
              {(isLastPage || viewScope === 'active-only') && (
                <div className="p-3.5 space-y-3 bg-brand-500/[0.03] border-t-2 border-brand-500/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                      Active Draft · {draft.entryNumber}
                    </span>
                    <input
                      type="date"
                      value={draft.entryDate}
                      onChange={(e) => updateField('entryDate', e.target.value)}
                      aria-label="Draft transaction date"
                      className="min-h-[40px] text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5"
                    />
                  </div>

                  <div className="space-y-2.5">
                    {draft.lines.map((line, index) => (
                      <div
                        key={index}
                        className="p-3 rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase text-slate-400">
                            Line {index + 1}
                          </span>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={line.accountRef || line.accountCode || ''}
                              onChange={(e) => updateLine(index, { accountRef: e.target.value })}
                              placeholder="PR"
                              aria-label={`Row ${index + 1} PR code`}
                              className="w-16 text-center font-mono text-[11px] bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg py-1"
                            />
                            {draft.lines.length > 2 && (
                              <button
                                type="button"
                                onClick={() => removeLine(index)}
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600"
                                title="Delete line"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <CleanAccountPicker
                          value={line.accountId}
                          accounts={accounts}
                          onChange={(accId) => updateLine(index, { accountId: accId }, accounts)}
                        />

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="block text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 mb-0.5">
                              DEBIT (DR)
                            </span>
                            <input
                              type="number"
                              inputMode="decimal"
                              enterKeyHint="next"
                              step="0.01"
                              min="0"
                              aria-label={`Physical debit row ${index + 1}`}
                              placeholder="0.00"
                              value={line.debit > 0 ? line.debit : ''}
                              onChange={(e) =>
                                updateLine(index, { debit: parseFloat(e.target.value) || 0 })
                              }
                              className="w-full min-h-[42px] text-right font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-xl px-2.5 py-2"
                            />
                          </div>
                          <div>
                            <span className="block text-[10px] font-mono font-bold text-blue-700 dark:text-blue-400 mb-0.5">
                              CREDIT (CR)
                            </span>
                            <input
                              type="number"
                              inputMode="decimal"
                              enterKeyHint="next"
                              step="0.01"
                              min="0"
                              aria-label={`Physical credit row ${index + 1}`}
                              placeholder="0.00"
                              value={line.credit > 0 ? line.credit : ''}
                              onChange={(e) =>
                                updateLine(index, { credit: parseFloat(e.target.value) || 0 })
                              }
                              className="w-full min-h-[42px] text-right font-mono font-bold tabular-nums text-blue-700 dark:text-blue-400 bg-blue-50/60 dark:bg-blue-950/30 border border-blue-300 dark:border-blue-800 rounded-xl px-2.5 py-2"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={draft.description}
                    onChange={(e) => updateField('description', e.target.value)}
                    placeholder="(Write brief explanation of transaction here...)"
                    className="w-full min-h-[42px] bg-white dark:bg-slate-900 border border-dashed border-slate-400 dark:border-slate-600 rounded-xl px-3 py-2 text-xs font-serif italic text-slate-800 dark:text-slate-200 focus:outline-none"
                  />
                </div>
              )}

              {/* Mobile Paper Totals Strip */}
              <div className="px-4 py-3 bg-[#f6f4ea] dark:bg-slate-900 border-t-2 border-slate-400 dark:border-slate-600 flex items-center justify-between gap-3 font-mono font-bold text-xs">
                <span className="font-sans text-slate-700 dark:text-slate-300">
                  Page {pageCode} Totals
                </span>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    DR {formatMoney(pageHistoryDr + (isLastPage || viewScope === 'active-only' ? totalDebit : 0), draft.currency || currency)}
                  </span>
                  <span className="text-blue-700 dark:text-blue-400">
                    CR {formatMoney(pageHistoryCr + (isLastPage || viewScope === 'active-only' ? totalCredit : 0), draft.currency || currency)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <table className="w-full min-w-[780px] border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-slate-400 dark:border-slate-600 bg-[#faf7ec] dark:bg-slate-900/70 text-[11px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-3 border-r border-slate-300 dark:border-slate-700 w-28 text-left">
                  Date
                </th>
                <th className="py-2.5 px-4 border-r border-slate-300 dark:border-slate-700 text-left">
                  Account Titles and Explanation
                </th>
                <th className="py-2.5 px-2.5 border-r border-slate-300 dark:border-slate-700 w-20 text-center">
                  PR
                </th>
                <th className="py-2.5 px-3 border-r-2 border-double border-slate-400 dark:border-slate-600 w-36 text-right text-emerald-700 dark:text-emerald-400">
                  Debit
                </th>
                <th className="py-2.5 px-3 w-36 text-right text-blue-700 dark:text-blue-400">
                  Credit
                </th>
                <th className="py-2.5 px-2 w-10" />
              </tr>
            </thead>

            <tbody className="divide-y divide-sky-200/70 dark:divide-slate-800">
              {/* Historical Posted Entries on this Notebook Page */}
              {pageHistoryEntries.map((entry) => {
                const orderedLines = [...(entry.lines || [])].sort((a, b) => {
                  if (a.debit > 0 && b.debit === 0) return -1;
                  if (b.debit > 0 && a.debit === 0) return 1;
                  return a.orderIndex - b.orderIndex;
                });

                return (
                  <React.Fragment key={entry.id}>
                    {orderedLines.map((line, lIdx) => {
                      const isCreditLine = line.credit > 0;
                      return (
                        <tr
                          key={line.id}
                          className="hover:bg-amber-50/40 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-2 px-3 border-r border-slate-300 dark:border-slate-700 font-serif text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {lIdx === 0 ? formatShortBookDate(entry.entryDate) : ''}
                          </td>
                          <td
                            className={`py-2 px-4 border-r border-slate-300 dark:border-slate-700 font-serif text-slate-900 dark:text-slate-100 ${
                              isCreditLine ? 'pl-12' : 'font-semibold'
                            }`}
                          >
                            <span>{line.accountName}</span>
                            {line.lineDescription && (
                              <span className="text-[11px] font-sans text-slate-400 ml-2">
                                — {line.lineDescription}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2.5 border-r border-slate-300 dark:border-slate-700 text-center font-mono text-[11px] text-slate-500">
                            {line.accountCode}
                          </td>
                          <td className="py-2 px-3 border-r-2 border-double border-slate-400 dark:border-slate-600 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                            {line.debit > 0 ? formatMoney(line.debit, entry.currency || currency) : ''}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400 font-semibold">
                            {line.credit > 0 ? formatMoney(line.credit, entry.currency || currency) : ''}
                          </td>
                          <td className="py-2 px-1 text-center">
                            {lIdx === 0 && (
                              entry.isLocked || entry.auditStatus === 'Locked' || readOnly ? (
                                <span
                                  className="inline-flex p-1 text-rose-500 dark:text-rose-400"
                                  title={readOnly ? 'Read-only CPA View' : 'Entry stamped LOCKED — create an AJE to adjust'}
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onEditExistingEntry(entry)}
                                  title="Load entry into active editor"
                                  className="p-1 text-slate-400 hover:text-brand-600"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </td>
                        </tr>
                      );
                    })}

                    {/* Entry Narration Line + Formal AJE / Audit Stamp */}
                    <tr className="bg-slate-50/60 dark:bg-slate-900/40 border-b-2 border-slate-300 dark:border-slate-700">
                      <td className="py-2 px-3 border-r border-slate-300 dark:border-slate-700 font-mono text-[10px] text-slate-400 align-middle">
                        {entry.entryNumber}
                      </td>
                      <td
                        colSpan={4}
                        className="py-2 px-4 pl-10 font-serif italic text-slate-600 dark:text-slate-400"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <span>
                            ({entry.description}
                            {entry.entryNature && entry.entryNature !== 'operating'
                              ? ` · ${entry.entryNature.charAt(0).toUpperCase() + entry.entryNature.slice(1)}`
                              : ''}
                            {entry.referenceNumber ? ` · Ref: ${entry.referenceNumber}` : ''})
                          </span>

                          {(entry.entryNature === 'adjusting' ||
                            entry.isLocked ||
                            (entry.auditStatus && entry.auditStatus !== 'Pending') ||
                            onChangeEntryAuditStatus) && (
                            <div className="not-italic font-sans shrink-0">
                              <BadgeStamp
                                compact
                                entryNature={entry.entryNature || 'operating'}
                                status={entry.auditStatus || (entry.isLocked ? 'Locked' : 'Pending')}
                                onStatusChange={
                                  onChangeEntryAuditStatus
                                    ? (next) => onChangeEntryAuditStatus(entry.id, next)
                                    : undefined
                                }
                              />
                            </div>
                          )}
                        </div>
                      </td>
                      <td />
                    </tr>
                  </React.Fragment>
                );
              })}

              {/* ACTIVE LIVE-SYNCED DRAFT BLOCK (Rendered on Last Page or Active-Only View) */}
              {(isLastPage || viewScope === 'active-only') && (
                <>
                  <tr className="bg-brand-500/5 border-t-2 border-brand-500/40">
                    <td colSpan={6} className="py-1.5 px-4 text-[10px] font-mono font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                      Active Draft Line Item ({draft.entryNumber}) · Synced Live with Journal Entry
                    </td>
                  </tr>

                  {draft.lines.map((line, index) => {
                    const isCredit = Number(line.credit) > 0 || (index > 0 && Number(line.debit) === 0);
                    return (
                      <tr key={index} className="bg-white dark:bg-slate-950/60">
                        <td className="py-2 px-2 border-r border-slate-300 dark:border-slate-700 align-top">
                          {index === 0 ? (
                            <input
                              type="date"
                              value={draft.entryDate}
                              onChange={(e) => updateField('entryDate', e.target.value)}
                              className="w-full text-[11px] font-mono bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 py-1.5"
                            />
                          ) : (
                            <span className="text-[10px] font-mono text-slate-400 px-1">
                              {index === 1 ? formatShortBookDate(draft.entryDate) : ''}
                            </span>
                          )}
                        </td>

                        <td className="py-2 px-3 border-r border-slate-300 dark:border-slate-700 align-top">
                          <div className={isCredit ? 'pl-8' : ''}>
                            <CleanAccountPicker
                              value={line.accountId}
                              accounts={accounts}
                              onChange={(accId) => updateLine(index, { accountId: accId }, accounts)}
                            />
                          </div>
                        </td>

                        <td className="py-2 px-2 border-r border-slate-300 dark:border-slate-700 text-center align-top">
                          <input
                            type="text"
                            value={line.accountRef || line.accountCode || ''}
                            onChange={(e) => updateLine(index, { accountRef: e.target.value })}
                            placeholder="PR"
                            className="w-full text-center font-mono text-[11px] bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg py-1.5"
                          />
                        </td>

                        <td className="py-2 px-2 border-r-2 border-double border-slate-400 dark:border-slate-600 align-top">
                          <input
                            type="number"
                            inputMode="decimal"
                            enterKeyHint="next"
                            step="0.01"
                            min="0"
                            aria-label={`Physical debit row ${index + 1}`}
                            placeholder="0.00"
                            value={line.debit > 0 ? line.debit : ''}
                            onChange={(e) =>
                              updateLine(index, { debit: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full text-right font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 rounded-lg px-2 py-1.5"
                          />
                        </td>

                        <td className="py-2 px-2 align-top">
                          <input
                            type="number"
                            inputMode="decimal"
                            enterKeyHint="next"
                            step="0.01"
                            min="0"
                            aria-label={`Physical credit row ${index + 1}`}
                            placeholder="0.00"
                            value={line.credit > 0 ? line.credit : ''}
                            onChange={(e) =>
                              updateLine(index, { credit: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full text-right font-mono font-bold tabular-nums text-blue-700 dark:text-blue-400 bg-blue-50/60 dark:bg-blue-950/30 border border-blue-300 dark:border-blue-800 rounded-lg px-2 py-1.5"
                          />
                        </td>

                        <td className="py-2 px-1 text-center align-top">
                          {draft.lines.length > 2 && (
                            <button
                              type="button"
                              onClick={() => removeLine(index)}
                              className="p-1.5 text-slate-400 hover:text-rose-600"
                              title="Delete line"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Active Entry Narration Input Row */}
                  <tr className="bg-slate-50/70 dark:bg-slate-900/60">
                    <td className="py-2 px-3 border-r border-slate-300 dark:border-slate-700 font-mono text-[10px] text-slate-500">
                      Narration
                    </td>
                    <td colSpan={4} className="py-2 px-4 pl-12">
                      <input
                        type="text"
                        value={draft.description}
                        onChange={(e) => updateField('description', e.target.value)}
                        placeholder="(Write brief explanation of transaction here...)"
                        className="w-full bg-transparent border-b border-dashed border-slate-400 dark:border-slate-600 py-1 text-xs font-serif italic text-slate-800 dark:text-slate-200 focus:outline-none"
                      />
                    </td>
                    <td />
                  </tr>
                </>
              )}
            </tbody>

            {/* Page Footer Totals */}
            <tfoot>
              <tr className="border-t-2 border-slate-400 dark:border-slate-600 bg-[#f6f4ea] dark:bg-slate-900 font-mono font-bold text-xs">
                <td colSpan={3} className="py-3 px-4 text-right font-sans text-slate-700 dark:text-slate-300">
                  Page {pageCode} Totals (History + Active Draft):
                </td>
                <td className="py-3 px-3 border-r-2 border-double border-slate-400 dark:border-slate-600 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatMoney(pageHistoryDr + (isLastPage || viewScope === 'active-only' ? totalDebit : 0), draft.currency || currency)}
                </td>
                <td className="py-3 px-3 text-right tabular-nums text-blue-700 dark:text-blue-400">
                  {formatMoney(pageHistoryCr + (isLastPage || viewScope === 'active-only' ? totalCredit : 0), draft.currency || currency)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
          )}
          </div>
        </div>

        {/* Notebook Bottom Action Bar */}
        {!hideFooterActions && !readOnly && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => addLine(false)}
                className="neo-btn min-h-[40px] px-3 py-1.5 text-xs font-bold inline-flex items-center space-x-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-600" />
                <span>Debit Line</span>
              </button>
              <button
                type="button"
                onClick={() => addLine(true)}
                className="neo-btn min-h-[40px] px-3 py-1.5 text-xs font-bold inline-flex items-center space-x-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-blue-600" />
                <span>Credit Line</span>
              </button>

              <div className="flex items-center space-x-2 pl-1 text-xs font-mono tabular-nums">
                {isBalanced ? (
                  <span className="inline-flex items-center space-x-1 text-emerald-600 font-bold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Balanced ({formatMoney(totalDebit, draft.currency || currency)})</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center space-x-1 text-amber-600 font-bold">
                    <Scale className="w-4 h-4" />
                    <span>Diff {formatMoney(difference, draft.currency || currency)}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {!isBalanced && difference > 0 && (
                <button
                  type="button"
                  onClick={autoBalanceDraft}
                  className="neo-btn min-h-[44px] px-3.5 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap"
                >
                  Auto-Balance
                </button>
              )}
              <button
                type="button"
                onClick={onSwitchToDeepDive}
                className="neo-btn min-h-[44px] px-3.5 py-2 text-xs font-bold whitespace-nowrap"
              >
                Edit in Journal Entry
              </button>
              <button
                type="button"
                onClick={onPostDraft}
                disabled={isPosting || !isBalanced}
                className="neo-btn-primary min-h-[44px] inline-flex items-center space-x-2 px-5 py-2.5 text-xs font-bold disabled:opacity-50 whitespace-nowrap"
              >
                {isPosting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Post to Physical Book</span>
              </button>
            </div>
          </div>
        )}

        {postError && (
          <div className="mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 text-xs text-rose-700 flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{postError}</span>
          </div>
        )}
      </div>
    </div>
  );
};
