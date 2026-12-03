import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Mail, RefreshCw, X } from 'lucide-react';
import { Topbar } from './Topbar';
import { MobileNav } from './MobileNav';
import { CosmicNebula } from '../common/CosmicNebula';
import { AccountingCommandPalette } from '../common/AccountingCommandPalette';
import { BooksCheckPanel } from '../common/BooksCheckPanel';
import { ParticleBurstCanvas, BurstEvent } from '../common/ParticleBurstCanvas';
import { AppearanceSettingsModal } from '../theme/AppearanceSettingsModal';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLayout } from '../../context/LayoutContext';
import { MobileBottomNav, OPEN_RECEIPT_SCANNER_EVENT } from './MobileBottomNav';
import { OfflineIndicator } from '../mobile/OfflineIndicator';
import { MobilePinLockOverlay } from '../mobile/MobilePinLockOverlay';
import { ReceiptCameraCaptureModal } from '../journal/ReceiptCameraCaptureModal';
import { getBooks, getEntities, createJournalBook } from '../../services/bookService';
import { createReceipt } from '../../services/receiptService';
import { seedSimpleAccounts } from '../../services/accountService';
import { IS_MOBILE_ONLY } from '../../config/mobileMode';
import { emitSearchDataChanged } from '../../hooks/useSearchIndex';
import { todayLocalISO } from '../../utils/dates';

const SidebarLazy = !IS_MOBILE_ONLY
  ? React.lazy(() => import('./Sidebar').then((m) => ({ default: m.Sidebar })))
  : null;

const ComplianceFooterLazy = !IS_MOBILE_ONLY
  ? React.lazy(() =>
      import('../compliance/ComplianceFooter').then((m) => ({ default: m.ComplianceFooter }))
    )
  : null;

export const RECEIPTS_UPDATED_EVENT = 'E_ACCOUNTANT_RECEIPTS_UPDATED';

export const Shell: React.FC = () => {
  const { isAppearanceModalOpen, setIsAppearanceModalOpen, effectsActive } = useTheme();
  const { user, isDemo, isLocalOnly, resendVerificationEmail, reloadAuthUser } = useAuth();
  const { t } = useLanguage();
  const { sidebarCollapsed } = useLayout();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [booksCheckOpen, setBooksCheckOpen] = useState(false);
  const [receiptScannerOpen, setReceiptScannerOpen] = useState(false);
  const [burstEvents, setBurstEvents] = useState<BurstEvent[]>([]);
  const [verifyBannerDismissed, setVerifyBannerDismissed] = useState(false);
  const [verifySentNotice, setVerifySentNotice] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [refreshingVerification, setRefreshingVerification] = useState(false);

  // Global ⌘K / Ctrl+K keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Global receipt scanner shortcut
  useEffect(() => {
    const handleOpenScanner = () => setReceiptScannerOpen(true);
    window.addEventListener(OPEN_RECEIPT_SCANNER_EVENT, handleOpenScanner);
    return () => window.removeEventListener(OPEN_RECEIPT_SCANNER_EVENT, handleOpenScanner);
  }, []);

  const handleGlobalCameraCapture = useCallback(
    async (dataUrl: string, fileName: string) => {
      if (!user) return;
      try {
        const match = location.pathname.match(/^\/books\/([^/]+)/);
        const routeBookId = match?.[1] ? decodeURIComponent(match[1]) : null;
        const [allBooks, allEntities] = await Promise.all([
          getBooks(user.uid, isDemo),
          getEntities(user.uid, isDemo),
        ]);

        let targetBook = routeBookId
          ? allBooks.find((b) => b.id === routeBookId) || allBooks[0]
          : allBooks[0];
        const targetEntity = targetBook
          ? allEntities.find((e) => e.id === targetBook!.entityId) || allEntities[0]
          : allEntities[0];

        if (!targetBook) {
          targetBook = await createJournalBook(
            user.uid,
            {
              entityId: targetEntity?.id || 'default-entity',
              title: 'General Book',
              periodLabel: new Date().toLocaleDateString('en-US', {
                month: 'long',
                year: 'numeric',
              }),
              bookType: 'general',
              pagePrefix: 'J',
              authorName: user.displayName || 'Bookkeeper',
            },
            isDemo
          );
          await seedSimpleAccounts(user.uid, isDemo, targetBook.id, targetEntity?.id);
        }

        const baseTitle = fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
        const saved = await createReceipt(
          user.uid,
          {
            bookId: targetBook.id,
            entityId: targetEntity?.id,
            fileName,
            mimeType: 'image/jpeg',
            previewDataUrl: dataUrl,
            merchant: baseTitle || 'Scanned Receipt',
            description: 'Mobile camera receipt scan',
            receiptDate: todayLocalISO(),
            amount: 0,
            status: 'unmatched',
          },
          isDemo
        );

        window.dispatchEvent(
          new CustomEvent(RECEIPTS_UPDATED_EVENT, {
            detail: { bookId: targetBook.id, receipt: saved },
          })
        );
        emitSearchDataChanged();

        if (!routeBookId || routeBookId !== targetBook.id) {
          navigate(`/books/${targetBook.id}`);
        }
      } catch (err) {
        console.error('Failed to save scanned receipt:', err);
      }
    },
    [user, isDemo, location.pathname, navigate]
  );

  const handleClearBurst = useCallback((id: number) => {
    setBurstEvents((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const showVerifyBanner =
    Boolean(user) &&
    !isDemo &&
    !isLocalOnly &&
    user?.emailVerified === false &&
    !verifyBannerDismissed;

  const handleResendVerification = async () => {
    try {
      setResendingVerification(true);
      await resendVerificationEmail();
      setVerifySentNotice(true);
    } catch {
      // ignore throttling errors
    } finally {
      setResendingVerification(false);
    }
  };

  const handleRefreshVerification = async () => {
    try {
      setRefreshingVerification(true);
      await reloadAuthUser();
    } finally {
      setRefreshingVerification(false);
    }
  };

  return (
    <div className="min-h-screen text-slate-900 dark:text-slate-100 flex flex-col relative selection:bg-brand-500 selection:text-white">
      {/* Liquid Glass Cosmic Backdrop */}
      <CosmicNebula />

      {/* Particle Burst Celebration Canvas */}
      <ParticleBurstCanvas
        bursts={effectsActive ? burstEvents : []}
        onClearBurst={handleClearBurst}
        performanceMode={!effectsActive}
      />

      {/* Desktop Sidebar (Web Build Only) */}
      {!IS_MOBILE_ONLY && SidebarLazy && (
        <div className="hidden md:block">
          <Suspense fallback={null}>
            <SidebarLazy />
          </Suspense>
        </div>
      )}

      {/* Mobile Drawer */}
      <MobileNav isOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />

      {/* Global ⌘K Accounting Command Palette */}
      <AccountingCommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onRunBooksCheck={() => setBooksCheckOpen(true)}
      />

      {/* Live Books Integrity Check Modal */}
      <BooksCheckPanel
        asModal
        isOpen={booksCheckOpen}
        onClose={() => setBooksCheckOpen(false)}
      />

      {/* Global Mobile Camera Receipt Scanner Modal */}
      <ReceiptCameraCaptureModal
        isOpen={receiptScannerOpen}
        onClose={() => setReceiptScannerOpen(false)}
        onCapture={(dataUrl, fileName) => {
          void handleGlobalCameraCapture(dataUrl, fileName);
        }}
      />

      {/* Global Neomorphic Theme & Appearance Modal */}
      <AppearanceSettingsModal
        isOpen={isAppearanceModalOpen}
        onClose={() => setIsAppearanceModalOpen(false)}
      />

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 ${
          IS_MOBILE_ONLY ? 'ml-0' : sidebarCollapsed ? 'md:ml-20' : 'md:ml-60'
        }`}
      >
        <Topbar
          onToggleMobileNav={() => setMobileNavOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        />

        <main
          className={`flex-1 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] ${
            IS_MOBILE_ONLY ? '' : 'md:pb-8'
          } sm:p-6 lg:p-8 max-w-6xl w-full mx-auto flex flex-col`}
        >
          {showVerifyBanner && (
            <div className="mb-5 neo-inset p-3.5 rounded-2xl border border-amber-400/50 dark:border-amber-700/50 bg-amber-50/70 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs">
              <div className="flex items-start sm:items-center gap-2 text-amber-900 dark:text-amber-100">
                <Mail className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <span>
                    {t('auth.verifyEmailBanner').replace('{email}', user?.email || '')}
                  </span>
                  {verifySentNotice && (
                    <span className="ml-2 font-semibold text-emerald-700 dark:text-emerald-300">
                      {t('auth.verifyEmailSentNotice')}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={resendingVerification}
                  onClick={() => void handleResendVerification()}
                  className="neo-btn px-2.5 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 disabled:opacity-50"
                >
                  {t('auth.verifyEmailActionResend')}
                </button>
                <button
                  type="button"
                  disabled={refreshingVerification}
                  onClick={() => void handleRefreshVerification()}
                  className="neo-btn px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${refreshingVerification ? 'animate-spin' : ''}`} />
                  <span>{t('auth.verifyEmailActionRefresh')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyBannerDismissed(true)}
                  aria-label={t('auth.verifyEmailDismiss')}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="flex-1">
            <Outlet />
          </div>
          {!IS_MOBILE_ONLY && ComplianceFooterLazy && (
            <Suspense fallback={null}>
              <ComplianceFooterLazy />
            </Suspense>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation, Offline Banner & Mobile Lock */}
      <MobileBottomNav onOpenMore={() => setMobileNavOpen(true)} />
      <OfflineIndicator />
      <MobilePinLockOverlay />
    </div>
  );
};
