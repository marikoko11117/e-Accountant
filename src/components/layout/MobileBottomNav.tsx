import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { BookMarked, BookOpen, FileSpreadsheet, Menu } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { IS_MOBILE_ONLY } from '../../config/mobileMode';
import { BOTTOM_BAR_ACTION } from '../../config/navConfig';

export const OPEN_RECEIPT_SCANNER_EVENT = 'E_ACCOUNTANT_OPEN_RECEIPT_SCANNER';

interface MobileBottomNavProps {
  onOpenMore?: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenMore }) => {
  const { t } = useLanguage();
  const location = useLocation();
  const ActionIcon = BOTTOM_BAR_ACTION.icon;

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `relative min-h-[48px] flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-xs tracking-tight font-semibold transition-colors whitespace-nowrap ${
      isActive
        ? 'neo-inset text-brand-600 dark:text-brand-400 font-bold'
        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
    }`;

  return (
    <nav
      aria-label={t('nav.mobileBottomAria')}
      className={`${
        IS_MOBILE_ONLY ? '' : 'md:hidden '
      }fixed bottom-0 inset-x-0 z-nav bg-[var(--neo-surface)] border-t border-slate-200/80 dark:border-slate-800 shadow-[0_-6px_20px_rgba(15,23,42,0.08)] dark:shadow-[0_-6px_24px_rgba(0,0,0,0.45)] px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))]`}
    >
      <div className="grid grid-cols-5 items-center gap-1 max-w-md mx-auto">
        <NavLink
          to="/shelf"
          className={({ isActive }) =>
            linkClass({ isActive: isActive || location.pathname.startsWith('/books/') })
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 w-6 h-0.5 rounded-full bg-brand-600 dark:bg-brand-400"
                />
              )}
              <BookMarked className="w-4 h-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{t('nav.bottom.shelf')}</span>
            </>
          )}
        </NavLink>

        <NavLink to="/journal" className={linkClass}>
          {({ isActive }) => (
            <>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 w-6 h-0.5 rounded-full bg-brand-600 dark:bg-brand-400"
                />
              )}
              <BookOpen className="w-4 h-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{t('nav.bottom.journal')}</span>
            </>
          )}
        </NavLink>

        {/* Central New Entry Guided Shortcut */}
        <Link
          to={BOTTOM_BAR_ACTION.path}
          aria-label={t(BOTTOM_BAR_ACTION.ariaLabelKey)}
          className="neo-btn-primary min-h-[48px] flex flex-col items-center justify-center py-1.5 px-1.5 rounded-2xl text-xs tracking-tight font-bold shadow-md active:scale-95 transition-transform whitespace-nowrap"
        >
          <ActionIcon className="w-4 h-4 mb-0.5 shrink-0" />
          <span className="truncate max-w-full">{t(BOTTOM_BAR_ACTION.labelKey)}</span>
        </Link>

        <NavLink to="/reports" className={linkClass}>
          {({ isActive }) => (
            <>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 w-6 h-0.5 rounded-full bg-brand-600 dark:bg-brand-400"
                />
              )}
              <FileSpreadsheet className="w-4 h-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{t('nav.bottom.reports')}</span>
            </>
          )}
        </NavLink>

        <button
          type="button"
          onClick={onOpenMore}
          aria-label={t('nav.moreAria')}
          className="min-h-[48px] flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-xs tracking-tight font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
        >
          <Menu className="w-4 h-4 mb-0.5 shrink-0" />
          <span className="truncate max-w-full">{t('nav.more')}</span>
        </button>
      </div>
    </nav>
  );
};
