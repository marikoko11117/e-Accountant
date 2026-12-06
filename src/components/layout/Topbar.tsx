import React, { useState, useEffect, useRef, Suspense } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LogOut,
  Menu,
  ChevronDown,
  Search,
  Palette,
  Compass,
  Smartphone,
  Download,
  Settings,
  HardDrive,
  Home,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { useOnboardingTour } from '../../context/OnboardingTourContext';
import { useMobilePreview } from '../../context/MobilePreviewContext';
import { TranslationKey } from '../../locales/translations';
import { PhysicsToggle } from '../common/PhysicsToggle';
import { GlobalSearchBar } from '../common/GlobalSearchBar';
import { useBooksData } from '../../hooks/useBooksData';
import { IS_MOBILE_ONLY } from '../../config/mobileMode';

const PWAInstallButtonLazy = !IS_MOBILE_ONLY
  ? React.lazy(() =>
      import('../mobile/PWAInstallButton').then((m) => ({ default: m.PWAInstallButton }))
    )
  : null;

const APKExportModalLazy = React.lazy(() =>
  import('../mobile/APKExportModal').then((m) => ({ default: m.APKExportModal }))
);

interface TopbarProps {
  onToggleMobileNav?: () => void;
  onOpenCommandPalette?: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  onToggleMobileNav,
  onOpenCommandPalette,
}) => {
  const { isDark, toggleTheme, setIsAppearanceModalOpen } = useTheme();
  const { t } = useLanguage();
  const { user, signOut } = useAuth();
  const { syncMode } = useBooksData();
  const { startTour } = useOnboardingTour();
  const { isEmbeddedMobile, enterMobilePreview, exitMobilePreview } = useMobilePreview();
  const location = useLocation();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [apkModalOpen, setApkModalOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const userMenuButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!userMenuOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setUserMenuOpen(false);
        userMenuButtonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  const getPageTitleKey = (pathname: string): TranslationKey => {
    if (pathname.includes('/shelf')) return 'nav.shelf';
    if (pathname.includes('/books/')) return 'nav.bookWorkspace';
    if (pathname.includes('/journal')) return 'nav.journal';
    if (pathname.includes('/accounts')) return 'nav.accounts';
    if (pathname.includes('/ledger')) return 'nav.ledger';
    if (pathname.includes('/recurring')) return 'nav.recurring';
    if (pathname.includes('/reports')) return 'nav.reports';
    if (pathname.includes('/settings')) return 'nav.settings';
    return 'nav.dashboard';
  };

  return (
    <>
      <header className="sticky top-0 z-topbar min-h-14 md:min-h-16 pt-[env(safe-area-inset-top)] bg-[var(--neo-surface)] border-b border-slate-200/70 dark:border-slate-800/80 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
          {onToggleMobileNav && (
            <button
              type="button"
              onClick={onToggleMobileNav}
              className={`${
                IS_MOBILE_ONLY ? '' : 'md:hidden '
              }min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5`}
              aria-label={t('nav.openMenu')}
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <h2 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white tracking-tight truncate">
            {t(getPageTitleKey(location.pathname))}
          </h2>
          <span
            className={`${
              syncMode === 'demo' ? 'inline-flex' : 'hidden md:inline-flex'
            } items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap ${
              syncMode === 'demo'
                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/40'
                : syncMode === 'cloud'
                  ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-500/40'
                  : 'neo-inset text-slate-600 dark:text-slate-300'
            }`}
            title={
              syncMode === 'demo'
                ? t('sync.demoDeviceOnly')
                : syncMode === 'cloud'
                  ? t('sync.cloudSynced')
                  : t('sync.localDeviceOnly')
            }
          >
            <HardDrive className="w-3.5 h-3.5 shrink-0" />
            <span>
              {syncMode === 'demo'
                ? t('auth.demoActiveBadge')
                : syncMode === 'cloud'
                  ? t('sync.cloudSynced')
                  : t('sync.localDeviceOnly')}
            </span>
          </span>
        </div>

        {/* Live Global Search Bar for Journal Entries, Accounts, Ledger Records & Books */}
        <GlobalSearchBar onOpenCommandPalette={onOpenCommandPalette} />

        <div className="flex items-center space-x-1.5 sm:space-x-2.5 shrink-0">
          {!IS_MOBILE_ONLY && (
            <>
              {!isEmbeddedMobile ? (
                <button
                  type="button"
                  onClick={() => enterMobilePreview(`${location.pathname}${location.search}`)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl neo-btn-primary text-xs font-bold whitespace-nowrap shrink-0"
                  title="Switch to interactive Mobile UI & Systems Preview"
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Mobile Preview</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={exitMobilePreview}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl neo-btn text-xs font-bold whitespace-nowrap shrink-0"
                  title="Return to Desktop Web App"
                >
                  <span>Web UI</span>
                </button>
              )}

              {PWAInstallButtonLazy && (
                <div className="hidden xl:block">
                  <Suspense fallback={null}>
                    <PWAInstallButtonLazy compact />
                  </Suspense>
                </div>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => setApkModalOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[40px] rounded-xl neo-btn text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 whitespace-nowrap shrink-0"
            title="Download / Export Android APK"
            aria-label="Download / Export Android APK"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>APK</span>
          </button>

          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="sm:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl neo-btn text-slate-600 dark:text-slate-300"
              title={t('palette.ariaLabel')}
              aria-label={t('palette.ariaLabel')}
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            data-tour="topbar-tour-trigger"
            onClick={() => startTour(0)}
            className="hidden sm:inline-flex items-center space-x-1.5 px-2.5 py-2 rounded-xl neo-btn text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400"
            title={t('nav.tour')}
            aria-label={t('nav.tour')}
          >
            <Compass className="w-4 h-4" />
            <span className="hidden xl:inline">{t('nav.tour')}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAppearanceModalOpen(true)}
            className="hidden sm:inline-flex p-2 rounded-xl neo-btn text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400"
            title={t('settings.theme')}
            aria-label={t('settings.theme')}
          >
            <Palette className="w-4 h-4" />
          </button>

          <PhysicsToggle checked={isDark} onChange={toggleTheme} size="sm" />

          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-xl neo-btn text-xs font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('auth.signOut')}</span>
          </button>

          <div className="relative" ref={userMenuRef}>
            <button
              ref={userMenuButtonRef}
              type="button"
              onClick={() => setUserMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              aria-label={t('nav.userMenuAria')}
              className="flex items-center space-x-2 p-1.5 pr-2.5 rounded-xl neo-btn text-xs font-medium min-h-[40px]"
            >
              <div className="w-7 h-7 rounded-full bg-brand-500 text-[var(--brand-on-primary,#170933)] flex items-center justify-center text-xs font-bold shadow-sm">
                {user?.displayName ? user.displayName.charAt(0).toUpperCase() : 'U'}
              </div>
              <span className="hidden sm:inline text-slate-700 dark:text-slate-200 max-w-[110px] truncate">
                {user?.displayName || user?.email}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {userMenuOpen && (
              <div
                role="menu"
                aria-label={t('nav.userMenuAria')}
                className="absolute right-0 mt-2 w-52 neo-card py-1.5 z-dropdown"
              >
                <div className="px-3.5 py-2 border-b border-slate-200/70 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {user?.displayName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                    {user?.email}
                  </p>
                </div>

                <Link
                  to="/settings"
                  role="menuitem"
                  onClick={() => setUserMenuOpen(false)}
                  className="w-full flex items-center space-x-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>{t('nav.settings')}</span>
                </Link>

                {!IS_MOBILE_ONLY && (
                  <Link
                    to="/welcome"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className="w-full flex items-center space-x-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>{t('nav.homePage')}</span>
                  </Link>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false);
                    void signOut();
                  }}
                  className="w-full flex items-center space-x-2 px-3.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('auth.signOut')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {apkModalOpen && (
        <Suspense fallback={null}>
          <APKExportModalLazy isOpen={apkModalOpen} onClose={() => setApkModalOpen(false)} />
        </Suspense>
      )}
    </>
  );
};
