import React, { useState } from 'react';
import { Clock, ShieldCheck, Lock, Stamp } from 'lucide-react';
import { AuditStampStatus, EntryNature } from '../../types/journal';

export interface BadgeStampProps {
  /** Primary stamp label, e.g. 'AJE · Adjusting Journal Entry' or 'Closed & Signed' */
  label?: string;
  /** Optional entry nature shortcut if label is not explicitly passed */
  entryNature?: EntryNature;
  /** Current audit status */
  status: AuditStampStatus;
  /** Optional secondary stamp reference such as entry number or seal code */
  referenceCode?: string;
  /** Optional callback; when provided, renders tactile status selector buttons for Pending / Verified / Locked */
  onStatusChange?: (nextStatus: AuditStampStatus) => void | Promise<void>;
  /** Compact inline layout for dense physical ledger rows */
  compact?: boolean;
  /** Disable interactive changes (e.g. read-only mode) */
  disabled?: boolean;
}

const NATURE_LABELS: Record<EntryNature, string> = {
  operating: 'Operating Entry',
  adjusting: 'AJE · Adjusting Journal Entry',
  closing: 'CLS · Closing Entry',
  reversing: 'REV · Reversing Entry',
};

const STATUS_META: Record<
  AuditStampStatus,
  {
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    textClass: string;
    borderClass: string;
  }
> = {
  Pending: {
    shortLabel: 'Pending',
    icon: Clock,
    textClass: 'text-amber-700 dark:text-amber-400',
    borderClass: 'border-amber-600/40 dark:border-amber-500/40',
  },
  Verified: {
    shortLabel: 'Verified',
    icon: ShieldCheck,
    textClass: 'text-emerald-700 dark:text-emerald-400',
    borderClass: 'border-emerald-600/40 dark:border-emerald-500/40',
  },
  Locked: {
    shortLabel: 'Locked',
    icon: Lock,
    textClass: 'text-rose-700 dark:text-rose-400',
    borderClass: 'border-rose-600/45 dark:border-rose-500/45',
  },
};

const STATUSES: AuditStampStatus[] = ['Pending', 'Verified', 'Locked'];

export const BadgeStamp: React.FC<BadgeStampProps> = ({
  label,
  entryNature,
  status,
  referenceCode,
  onStatusChange,
  compact = false,
  disabled = false,
}) => {
  const [animatingStatus, setAnimatingStatus] = useState(false);

  const resolvedLabel =
    label || (entryNature ? NATURE_LABELS[entryNature] : 'AJE · Adjusting Journal Entry');
  const meta = STATUS_META[status] || STATUS_META.Pending;
  const ActiveIcon = meta.icon;

  const handleSelectStatus = async (next: AuditStampStatus) => {
    if (disabled || !onStatusChange || next === status) return;
    setAnimatingStatus(true);
    try {
      await onStatusChange(next);
    } finally {
      setTimeout(() => setAnimatingStatus(false), 320);
    }
  };

  if (compact) {
    return (
      <div
        className={`neo-card inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border ${meta.borderClass} ${
          animatingStatus ? 'neo-stamp-animate' : ''
        }`}
      >
        <div
          className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider ${meta.textClass}`}
        >
          <Stamp className="w-3 h-3 shrink-0" />
          <span>{resolvedLabel}</span>
          {referenceCode && (
            <span className="text-slate-400 dark:text-slate-500">· {referenceCode}</span>
          )}
        </div>

        {onStatusChange && !disabled ? (
          <div
            role="group"
            aria-label="Audit stamp status"
            className="neo-inset p-0.5 inline-flex items-center gap-0.5 rounded-lg"
            onClick={(e) => e.stopPropagation()}
          >
            {STATUSES.map((st) => {
              const stMeta = STATUS_META[st];
              const StIcon = stMeta.icon;
              const active = status === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => void handleSelectStatus(st)}
                  title={`Mark stamp as ${st}`}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold transition-transform whitespace-nowrap ${
                    active
                      ? `neo-btn ${stMeta.textClass}`
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <StIcon className="w-2.5 h-2.5 shrink-0" />
                  <span>{stMeta.shortLabel}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <span
            className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase pl-1.5 border-l border-slate-300 dark:border-slate-700 ${meta.textClass}`}
          >
            <ActiveIcon className="w-3 h-3 shrink-0" />
            <span>{meta.shortLabel}</span>
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`neo-card p-3.5 rounded-xl border-2 border-dashed ${meta.borderClass} ${
        animatingStatus ? 'neo-stamp-animate' : ''
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg neo-inset flex items-center justify-center shrink-0 ${meta.textClass}`}
          >
            <ActiveIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`font-mono text-[11px] font-bold uppercase tracking-wider ${meta.textClass}`}
              >
                {resolvedLabel}
              </span>
              {referenceCode && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  · {referenceCode}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Audit Status:{' '}
              <strong className={`font-mono uppercase ${meta.textClass}`}>{status}</strong>
            </p>
          </div>
        </div>

        {onStatusChange && (
          <div
            role="group"
            aria-label="Select audit stamp status"
            className="neo-inset p-1 inline-flex items-center gap-1 rounded-xl shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {STATUSES.map((st) => {
              const stMeta = STATUS_META[st];
              const StIcon = stMeta.icon;
              const isSelected = status === st;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={disabled}
                  onClick={() => void handleSelectStatus(st)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold transition-transform whitespace-nowrap disabled:opacity-50 ${
                    isSelected
                      ? `neo-btn ${stMeta.textClass}`
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <StIcon className="w-3 h-3 shrink-0" />
                  <span>{stMeta.shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default BadgeStamp;
