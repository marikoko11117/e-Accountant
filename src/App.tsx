import React, { useEffect, Suspense } from 'react';
import {
  BrowserRouter,
  HashRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { LayoutProvider } from './context/LayoutContext';
import { MobilePreviewProvider, useMobilePreview } from './context/MobilePreviewContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { Shell } from './components/layout/Shell';
import { OnboardingTourProvider } from './context/OnboardingTourContext';
import { OnboardingTour } from './components/onboarding/OnboardingTour';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { BooksDataProvider } from './hooks/useBooksData';
import { IS_MOBILE_ONLY } from './config/mobileMode';

import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { AccountsPage } from './pages/AccountsPage';
import { JournalPage } from './pages/JournalPage';
import { LedgerPage } from './pages/LedgerPage';
import { ReportsPage } from './pages/ReportsPage';
import { RecurringPage } from './pages/RecurringPage';
import { SettingsPage } from './pages/SettingsPage';
import { BookshelfPage } from './pages/BookshelfPage';
import { BookWorkspacePage } from './pages/BookWorkspacePage';

const CookieConsentBannerLazy = !IS_MOBILE_ONLY
  ? React.lazy(() =>
      import('./components/compliance/CookieConsentBanner').then((m) => ({
        default: m.CookieConsentBanner,
      }))
    )
  : null;

const MobileShowcaseFrameLazy = !IS_MOBILE_ONLY
  ? React.lazy(() =>
      import('./components/mobile/MobileShowcaseFrame').then((m) => ({
        default: m.MobileShowcaseFrame,
      }))
    )
  : null;

const LandingPageLazy = !IS_MOBILE_ONLY
  ? React.lazy(() =>
      import('./pages/LandingPage').then((m) => ({
        default: m.LandingPage,
      }))
    )
  : null;

const EmbeddedMobileBridge: React.FC = () => {
  const { isEmbeddedMobile } = useMobilePreview();
  const location = useLocation();
  const navigate = useNavigate();

  // Notify parent showcase frame whenever route changes inside embedded mobile iframe
  useEffect(() => {
    if (!isEmbeddedMobile || typeof window === 'undefined' || window.parent === window) return;
    window.parent.postMessage(
      { type: 'E_ACCOUNTANT_ROUTE_CHANGE', route: `${location.pathname}${location.search}` },
      window.location.origin
    );
  }, [isEmbeddedMobile, location.pathname, location.search]);

  // Listen for quick-jump navigation commands from parent showcase bar
  useEffect(() => {
    if (!isEmbeddedMobile) return;
    const handleMsg = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; path?: string } | null;
      if (data?.type === 'E_ACCOUNTANT_NAVIGATE' && data.path) {
        navigate(data.path);
      }
    };
    window.addEventListener('message', handleMsg);
    return () => window.removeEventListener('message', handleMsg);
  }, [isEmbeddedMobile, navigate]);

  return null;
};

const AppRoutes: React.FC = () => {
  const { isMobilePreview, isEmbeddedMobile } = useMobilePreview();
  const navigate = useNavigate();

  if (!IS_MOBILE_ONLY && isMobilePreview && !isEmbeddedMobile && MobileShowcaseFrameLazy) {
    return (
      <Suspense fallback={null}>
        <MobileShowcaseFrameLazy
          onExitToPath={(path) => {
            if (path && path.startsWith('/')) {
              navigate(path);
            }
          }}
        />
      </Suspense>
    );
  }

  return (
    <>
      {!IS_MOBILE_ONLY && <EmbeddedMobileBridge />}
      <OnboardingTour />
      {!IS_MOBILE_ONLY && CookieConsentBannerLazy && (
        <Suspense fallback={null}>
          <CookieConsentBannerLazy />
        </Suspense>
      )}
      <Routes>
        {/* Public Auth Routes */}
        {!IS_MOBILE_ONLY && LandingPageLazy && (
          <Route
            path="/welcome"
            element={
              <Suspense fallback={null}>
                <LandingPageLazy />
              </Suspense>
            }
          />
        )}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Protected Accounting Workspace Routes */}
        <Route
          element={
            <ProtectedRoute>
              <BooksDataProvider>
                <Shell />
              </BooksDataProvider>
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Navigate to="/shelf" replace />} />
          <Route path="/shelf" element={<BookshelfPage />} />
          <Route path="/books/:bookId" element={<BookWorkspacePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/journal" element={<JournalPage />} />
          <Route path="/ledger" element={<LedgerPage />} />
          <Route path="/recurring" element={<RecurringPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/shelf" replace />} />
      </Routes>
    </>
  );
};

export const App: React.FC = () => {
  const Router = IS_MOBILE_ONLY ? HashRouter : BrowserRouter;

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LayoutProvider>
          <LanguageProvider>
            <AuthProvider>
              <MobilePreviewProvider>
                <Router>
                  <OnboardingTourProvider>
                    <AppRoutes />
                  </OnboardingTourProvider>
                </Router>
              </MobilePreviewProvider>
            </AuthProvider>
          </LanguageProvider>
        </LayoutProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;
