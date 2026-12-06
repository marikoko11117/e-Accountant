import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

interface WorkspaceToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const WorkspaceToastStack: React.FC<WorkspaceToastStackProps> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-toast flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((t) => {
        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'error'
            ? AlertCircle
            : Info;
        const iconColor =
          t.tone === 'success'
            ? 'text-emerald-600 dark:text-emerald-400'
            : t.tone === 'error'
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-brand-600 dark:text-brand-400';
        const borderAccent =
          t.tone === 'success'
            ? 'border-emerald-300/80 dark:border-emerald-700/60'
            : t.tone === 'error'
            ? 'border-rose-300/80 dark:border-rose-700/60'
            : 'border-brand-300/80 dark:border-brand-700/60';

        return (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto neo-card px-4 py-3 flex items-start justify-between gap-3 border ${borderAccent}`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
              <div className="min-w-0 text-xs">
                <p className="font-semibold text-slate-900 dark:text-white leading-snug">
                  {t.title}
                </p>
                {t.detail && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 break-words">
                    {t.detail}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
