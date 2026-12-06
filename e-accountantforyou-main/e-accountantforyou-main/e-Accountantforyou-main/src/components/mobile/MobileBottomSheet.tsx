import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface MobileBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxHeightClass?: string;
}

/**
 * Reusable mobile-ergonomic bottom drawer sheet with centered grab handle,
 * safe-area bottom inset clearance, and optional fixed footer actions.
 */
export const MobileBottomSheet: React.FC<MobileBottomSheetProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxHeightClass = 'max-h-[86vh]',
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-popover flex flex-col justify-end bg-black/55 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-xl mx-auto ${maxHeightClass} rounded-t-3xl bg-[var(--neo-surface)] border-t border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]`}
      >
        {/* Top Grab Handle & Sheet Header */}
        <div className="pt-2.5 px-5 pb-3 border-b border-slate-200/70 dark:border-slate-800 shrink-0">
          <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {title && (
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white truncate">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close bottom sheet"
              className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {/* Optional Fixed Action Footer */}
        {footer && (
          <div className="px-5 py-3 border-t border-slate-200/70 dark:border-slate-800 bg-[var(--neo-surface)] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
